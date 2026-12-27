import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  ApiResponse,
  AuthTokens,
  ExecutionRecordPublic,
  SubmissionPublic,
} from '@codelens/shared-types';
import { ExecutionTraceDocumentSchema } from '@codelens/trace-schema';
import { startWorker } from '@codelens/execution-worker';
import { createApp } from '../app.js';
import { connectMongo, disconnectMongo } from '../config/db.js';
import { connectRedis, disconnectRedis } from '../config/redis.js';
import { ExecutionModel } from '../models/Execution.js';
import { ProblemModel } from '../models/Problem.js';
import { SubmissionModel } from '../models/Submission.js';
import { UserModel } from '../models/User.js';
import { closeExecutionQueue } from '../services/executionQueue.js';

async function pollUntilFinished(
  app: ReturnType<typeof createApp>,
  executionId: string,
  token: string,
): Promise<ExecutionRecordPublic> {
  const start = Date.now();
  while (Date.now() - start < 15000) {
    const res = await request(app)
      .get(`/api/executions/${executionId}`)
      .set('Authorization', `Bearer ${token}`);
    const exec = (res.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!.execution;
    if (exec.jobPhase === 'finished' || !['queued', 'compiling', 'running'].includes(exec.status)) {
      return exec;
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error(`Timed out waiting for ${executionId}`);
}

describe('Sprint 18: Compilation Guards, Interactive Input Deduplication & Resource Limits', () => {
  const app = createApp();
  const testDbUri = 'mongodb://localhost:27017/codelens_test_sprint18';
  const tracerPort = 18091;
  const workerHealthPort = 14014;
  let studentToken = '';
  let otherToken = '';
  let setterToken = '';
  let javaTracerProc: ChildProcess | null = null;
  let workerHandle: Awaited<ReturnType<typeof startWorker>> | null = null;

  beforeAll(async () => {
    process.env['JAVA_TRACER_URL'] = `http://localhost:${tracerPort}`;
    await connectMongo(testDbUri);
    await connectRedis();
    await Promise.all([
      UserModel.deleteMany({}),
      ExecutionModel.deleteMany({}),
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
      name: 'Sprint18 Student',
      email: 'ec18@codelens.test',
      password: 'Password123!',
    });
    studentToken = (regStu.body as ApiResponse<{ tokens: AuthTokens }>).data!.tokens.accessToken;

    const regOther = await request(app).post('/api/auth/register').send({
      name: 'Other User',
      email: 'other18@codelens.test',
      password: 'Password123!',
    });
    otherToken = (regOther.body as ApiResponse<{ tokens: AuthTokens }>).data!.tokens.accessToken;

    await request(app).post('/api/auth/register').send({
      name: 'Wrapper Setter',
      email: 'setter18@codelens.test',
      password: 'Password123!',
    });
    await UserModel.updateOne(
      { email: 'setter18@codelens.test' },
      { $set: { role: 'problem_setter', emailVerified: true } },
    );
    const lSet = await request(app).post('/api/auth/login').send({
      email: 'setter18@codelens.test',
      password: 'Password123!',
    });
    setterToken = (lSet.body as ApiResponse<{ tokens: AuthTokens }>).data!.tokens.accessToken;
  }, 30000);

  afterAll(async () => {
    if (workerHandle) await workerHandle.close();
    await closeExecutionQueue();
    if (javaTracerProc) javaTracerProc.kill('SIGTERM');
    await Promise.all([
      UserModel.deleteMany({}),
      ExecutionModel.deleteMany({}),
      ProblemModel.deleteMany({}),
      SubmissionModel.deleteMany({}),
    ]);
    await disconnectRedis();
    await disconnectMongo();
  });

  it('rejects blank or comment-only submissions cleanly without creating jobs (EC-01-01)', async () => {
    const beforeCount = await ExecutionModel.countDocuments();
    const blankRes = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        mode: 'visualize',
        sourceCode: '   // just a comment\n   /* block */\n',
      });
    expect(blankRes.status).toBe(400);
    expect((blankRes.body as ApiResponse<unknown>).error?.code).toBe('EMPTY_OR_COMMENT_ONLY');
    expect(await ExecutionModel.countDocuments()).toBe(beforeCount);
  });

  it('maps function_signature compile errors back to editor lines and flags broken platform wrappers (EC-01-06)', async () => {
    // 1. Student error maps back near line 3 in student snippet
    const badStu = await request(app)
      .post('/api/problems/fn-binary-search/submit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        sourceCode: `class Solution {\n  public int search(int[] nums, int target) {\n    return missingVar;\n  }\n}\n`,
      });
    expect(badStu.status).toBe(201);
    const badSub = (badStu.body as ApiResponse<{ submission: SubmissionPublic }>).data!.submission;
    expect(badSub.verdict).toBe('Compilation error');
    expect(badSub.compileDiagnostics[0]!.line).toBe(3);

    // 2. Broken platform wrapper explicitly marked configuration_error
    const createBroken = await request(app)
      .post('/api/problems')
      .set('Authorization', `Bearer ${setterToken}`)
      .send({
        slug: 'broken-wrapper-ec18',
        title: 'Broken Wrapper Probe',
        difficulty: 'easy',
        topics: ['Arrays'],
        challengeType: 'function_signature',
        description: 'Broken harness verification fixture.',
        starterCode: 'class Solution { int f() { return 1; } }',
        functionHarness:
          '// SOLUTION_CODE\npublic class Main { public static void main(String[] a) { brokenSymbolHere(); } }',
        visibleTestCases: [{ id: 'v-1', name: 'Sample', stdin: '', expectedOutput: '1' }],
      });
    expect(createBroken.status).toBe(201);

    const retrySub = await request(app)
      .post('/api/problems/broken-wrapper-ec18/submit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ sourceCode: 'class Solution { int f() { return 1; } }' });
    expect(retrySub.status).toBe(201);
    const cfgDiag = (retrySub.body as ApiResponse<{ submission: SubmissionPublic }>).data!
      .submission.compileDiagnostics;
    expect(cfgDiag.some((d) => d.message.includes('[configuration_error]'))).toBe(true);
  });

  it('supports interactive stdin chunks with reconnect deduplication, ownership enforcement, and input timeout (EC-02-02, EC-02-06)', async () => {
    const capRes = await request(app)
      .get('/api/executions/capabilities')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(capRes.status).toBe(200);

    const startRes = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        mode: 'run',
        inputMode: 'interactive',
        sourceCode: `import java.util.*;
public class Main {
  public static void main(String[] a) {
    Scanner sc = new Scanner(System.in);
    System.out.println(sc.nextInt() + sc.nextInt());
  }
}`,
      });
    expect(startRes.status).toBe(202);
    const created = (startRes.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!
      .execution;
    expect(created.jobPhase).toBe('waiting_for_input');

    // Cross-user input injection refused -> 403
    const hijackRes = await request(app)
      .post(`/api/executions/${created.id}/input`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ attemptId: created.attemptId, inputSeq: 1, chunk: '10\n' });
    expect(hijackRes.status).toBe(403);

    // Deliver chunk 1
    const c1 = await request(app)
      .post(`/api/executions/${created.id}/input`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ attemptId: created.attemptId, inputSeq: 1, chunk: '10 ' });
    expect(c1.status).toBe(200);
    expect((c1.body as ApiResponse<{ deduplicated: boolean }>).data!.deduplicated).toBe(false);

    // Resend duplicate chunk 1 on reconnect -> deduplicated cleanly
    const c1Dup = await request(app)
      .post(`/api/executions/${created.id}/input`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ attemptId: created.attemptId, inputSeq: 1, chunk: '10 ' });
    expect(c1Dup.status).toBe(200);
    expect((c1Dup.body as ApiResponse<{ deduplicated: boolean }>).data!.deduplicated).toBe(true);

    // Deliver chunk 2 + finish -> executes once and prints 35
    const c2 = await request(app)
      .post(`/api/executions/${created.id}/input`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ attemptId: created.attemptId, inputSeq: 2, chunk: '25\n', finish: true });
    expect(c2.status).toBe(200);

    const done = await pollUntilFinished(app, created.id, studentToken);
    expect(done.programOutcome).toBe('succeeded');
    expect(done.stdout.trim()).toBe('35');

    // Interactive timeout path
    const startTimeout = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        mode: 'run',
        inputMode: 'interactive',
        sourceCode: `public class Main { public static void main(String[] a) { System.out.println(1); } }`,
      });
    const tExec = (startTimeout.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!
      .execution;
    const expRes = await request(app)
      .post(`/api/executions/${tExec.id}/input`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ attemptId: tExec.attemptId, inputSeq: 1, timeoutExpired: true });
    expect(expRes.status).toBe(200);
    expect(
      (expRes.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!.execution
        .programOutcome,
    ).toBe('input_timeout');
  }, 15000);

  it('classifies output_limit cleanly and marks finite loops exceeding maxSteps as truncated traceCoverage (EC-03-05, EC-03-06)', async () => {
    // EC-03-05 output_limit
    const outCreate = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        mode: 'run',
        sourceCode: `public class Main {
  public static void main(String[] a) {
    String s = "0123456789abcdef".repeat(64);
    for (int i = 0; i < 400; i++) System.out.println(s);
  }
}`,
      });
    const outDone = await pollUntilFinished(
      app,
      (outCreate.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!.execution.id,
      studentToken,
    );
    expect(outDone.programOutcome).toBe('output_limit');
    expect(outDone.status).toBe('output_limit');

    // EC-03-06 trace truncation on low maxSteps budget
    const truncCreate = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        mode: 'visualize',
        maxSteps: 50,
        sourceCode: `public class Main {
  public static void main(String[] a) {
    int sum = 0;
    for (int i = 0; i < 100; i++) {
      sum += i;
    }
    System.out.println(sum);
  }
}`,
      });
    const truncDone = await pollUntilFinished(
      app,
      (truncCreate.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!.execution.id,
      studentToken,
    );
    expect(truncDone.traceCoverage).toBe('truncated');
    const parsedTrace = ExecutionTraceDocumentSchema.parse(truncDone.trace);
    expect(parsedTrace.truncated).toBe(true);
    expect(truncDone.lastContiguousSeq).toBe(50);
  }, 15000);
});
