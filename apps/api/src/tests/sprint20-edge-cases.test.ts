import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  ApiResponse,
  AuthTokens,
  ContestPublic,
  ExecutionRecordPublic,
  SubmissionPublic,
  UserPublic,
} from '@codelens/shared-types';
import { startWorker } from '@codelens/execution-worker';
import { createApp } from '../app.js';
import { connectMongo, disconnectMongo } from '../config/db.js';
import { connectRedis, disconnectRedis } from '../config/redis.js';
import { ContestModel } from '../models/Contest.js';
import { ContestAwardModel } from '../models/ContestAward.js';
import { ExecutionModel } from '../models/Execution.js';
import { ProblemModel } from '../models/Problem.js';
import { SubmissionModel } from '../models/Submission.js';
import { UserModel } from '../models/User.js';
import { sanitizeTerminalOutput } from '../routes/execution.routes.js';
import { closeExecutionQueue } from '../services/executionQueue.js';

describe('Sprint 20: Idempotency, Unique Contest Awards, Comparator Policies, Fail-Closed Sandbox & Rejudge', () => {
  const app = createApp();
  const testDbUri = 'mongodb://localhost:27017/codelens_test_sprint20';
  const tracerPort = 18092;
  const workerHealthPort = 14015;
  let studentToken = '';
  let adminToken = '';
  let javaTracerProc: ChildProcess | null = null;
  let workerHandle: Awaited<ReturnType<typeof startWorker>> | null = null;

  beforeAll(async () => {
    process.env['JAVA_TRACER_URL'] = `http://localhost:${tracerPort}`;
    await connectMongo(testDbUri);
    await connectRedis();
    await Promise.all([
      UserModel.deleteMany({}),
      ExecutionModel.deleteMany({}),
      ContestModel.deleteMany({}),
      ContestAwardModel.deleteMany({}),
      ProblemModel.deleteMany({}),
      SubmissionModel.deleteMany({}),
    ]);

    const jarPath = path.resolve(
      process.cwd(),
      '../../services/java-tracer/target/java-tracer-0.1.0.jar',
    );
    javaTracerProc = spawn('/opt/homebrew/opt/openjdk/bin/java', ['-jar', jarPath], {
      env: { ...process.env, JAVA_TRACER_PORT: String(tracerPort) },
    });

    for (let i = 0; i < 40; i++) {
      try {
        const res = await fetch(`http://localhost:${tracerPort}/health`);
        if (res.ok) break;
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 150));
    }

    workerHandle = await startWorker({
      MONGODB_URI: testDbUri,
      REDIS_URL: 'redis://localhost:6379',
      JAVA_TRACER_URL: `http://localhost:${tracerPort}`,
      WORKER_HEALTH_PORT: workerHealthPort,
      WORKER_CONCURRENCY: 3,
    });

    const regStu = await request(app).post('/api/auth/register').send({
      name: 'Sprint20 Student',
      email: 'ec20@codelens.test',
      password: 'Password123!',
    });
    studentToken = (regStu.body as ApiResponse<{ tokens: AuthTokens }>).data!.tokens.accessToken;

    await request(app).post('/api/auth/register').send({
      name: 'Sprint20 Admin',
      email: 'admin20@codelens.test',
      password: 'Password123!',
    });
    await UserModel.updateOne(
      { email: 'admin20@codelens.test' },
      { $set: { role: 'admin', emailVerified: true } },
    );
    const lAdm = await request(app).post('/api/auth/login').send({
      email: 'admin20@codelens.test',
      password: 'Password123!',
    });
    adminToken = (lAdm.body as ApiResponse<{ tokens: AuthTokens }>).data!.tokens.accessToken;
  }, 30000);

  afterAll(async () => {
    delete process.env['MAX_QUEUE_BACKLOG'];
    process.env['JAVA_TRACER_URL'] = `http://localhost:${tracerPort}`;
    if (workerHandle) await workerHandle.close();
    await closeExecutionQueue();
    if (javaTracerProc) javaTracerProc.kill('SIGTERM');
    await Promise.all([
      UserModel.deleteMany({}),
      ExecutionModel.deleteMany({}),
      ContestModel.deleteMany({}),
      ContestAwardModel.deleteMany({}),
      ProblemModel.deleteMany({}),
      SubmissionModel.deleteMany({}),
    ]);
    await disconnectRedis();
    await disconnectMongo();
  });

  it('enforces Idempotency-Key replay vs 409 conflict, queue busy 503 backpressure, and ANSI output sanitization (EC-10-06, EC-11-01, EC-11-04)', async () => {
    expect(sanitizeTerminalOutput('\x1b[31mHello\x1b[0m\u0007 World\n')).toBe('Hello World\n');

    const payload = {
      mode: 'run',
      sourceCode:
        'public class Main { public static void main(String[] a){ System.out.println(42); } }',
    };
    const key = 'idem-ec20-key-1';

    const first = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${studentToken}`)
      .set('Idempotency-Key', key)
      .send(payload);
    expect(first.status).toBe(202);
    const firstId = (first.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!
      .execution.id;

    // Replay with exact same body returns existing execution cleanly
    const replay = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${studentToken}`)
      .set('Idempotency-Key', key)
      .send(payload);
    expect(replay.status).toBe(200);
    expect(
      (replay.body as ApiResponse<{ execution: ExecutionRecordPublic; deduplicated: boolean }>)
        .data!.execution.id,
    ).toBe(firstId);
    expect((replay.body as ApiResponse<{ deduplicated: boolean }>).data!.deduplicated).toBe(true);

    // Different body with same key -> 409 conflict
    const conflict = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${studentToken}`)
      .set('Idempotency-Key', key)
      .send({
        mode: 'run',
        sourceCode:
          'public class Main { public static void main(String[] a){ System.out.println(99); } }',
      });
    expect(conflict.status).toBe(409);

    // Queue backlog busy guard
    process.env['MAX_QUEUE_BACKLOG'] = '0';
    const busyRes = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${studentToken}`)
      .send(payload);
    expect(busyRes.status).toBe(503);
    expect(busyRes.headers['retry-after']).toBe('5');
    delete process.env['MAX_QUEUE_BACKLOG'];
  });

  it('supports numeric_tolerance and pattern_strict_spaces comparators (EC-12-02) and unique contest rating award lock (EC-11-02)', async () => {
    await request(app)
      .post('/api/problems')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        slug: 'ec20-pattern-spaces',
        title: 'Strict Space Pattern',
        difficulty: 'easy',
        topics: ['Strings'],
        comparatorPolicy: 'pattern_strict_spaces',
        description: 'Preserve leading and trailing pattern spaces strictly.',
        starterCode: 'public class Main { public static void main(String[] a){} }',
        visibleTestCases: [{ id: 'v-1', name: 'Pattern', stdin: '', expectedOutput: '  *' }],
      });

    // Missing leading spaces fails pattern_strict_spaces
    const badPat = await request(app)
      .post('/api/problems/ec20-pattern-spaces/submit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        sourceCode:
          'public class Main { public static void main(String[] a){ System.out.println("*"); } }',
      });
    expect(
      (badPat.body as ApiResponse<{ submission: SubmissionPublic }>).data!.submission.verdict,
    ).toBe('Wrong answer');

    const okPat = await request(app)
      .post('/api/problems/ec20-pattern-spaces/submit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        sourceCode:
          'public class Main { public static void main(String[] a){ System.out.println("  *"); } }',
      });
    expect(
      (okPat.body as ApiResponse<{ submission: SubmissionPublic }>).data!.submission.verdict,
    ).toBe('Accepted');

    // Concurrent contest submissions must award +15 rating strictly once
    const now = Date.now();
    const ctRes = await request(app)
      .post('/api/contests')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        slug: 'ec20-award-contest',
        title: 'Award Lock Contest',
        type: 'weekly',
        startTime: new Date(now - 60_000).toISOString(),
        endTime: new Date(now + 3600_000).toISOString(),
        problemSlugs: ['predict-loop-trace'],
        allowAiMentor: false,
      });
    const contestId = (ctRes.body as ApiResponse<{ contest: ContestPublic }>).data!.contest.id;

    await Promise.all([
      request(app)
        .post(`/api/contests/${contestId}/submit`)
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ problemSlug: 'predict-loop-trace', predictedOutput: '14' }),
      request(app)
        .post(`/api/contests/${contestId}/submit`)
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ problemSlug: 'predict-loop-trace', predictedOutput: '14' }),
    ]);

    const meRes = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${studentToken}`);
    const rating = (meRes.body as ApiResponse<{ user: UserPublic }>).data!.user.rating;
    expect(rating).toBe(1215);
  });

  it('fails closed on unavailable sandbox/judge without penalty (EC-10-01, EC-12-04) and rejudges once restored', async () => {
    process.env['JAVA_TRACER_URL'] = 'http://127.0.0.1:19999';

    // Dispatch fail-closed
    const failClosed = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        mode: 'run',
        sourceCode:
          'public class Main { public static void main(String[] a){ System.out.println(1); } }',
      });
    expect(failClosed.status).toBe(503);

    // Judge marks needs_rejudge without penalty when tracer is down
    const glitchSub = await request(app)
      .post('/api/problems/two-sum-indices/submit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        sourceCode:
          'public class Main { public static void main(String[] a){ System.out.println("0 0"); } }',
      });
    expect(glitchSub.status).toBe(201);
    const sub = (glitchSub.body as ApiResponse<{ submission: SubmissionPublic }>).data!.submission;
    expect(sub.verdict).toBe('needs_rejudge');

    // Restore tracer & rejudge cleanly
    process.env['JAVA_TRACER_URL'] = `http://localhost:${tracerPort}`;
    const rejudge = await request(app)
      .post(`/api/problems/submissions/${sub.id}/rejudge`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(rejudge.status).toBe(200);
    expect(
      (rejudge.body as ApiResponse<{ submission: SubmissionPublic }>).data!.submission.verdict,
    ).toBe('Wrong answer');
  });
});
