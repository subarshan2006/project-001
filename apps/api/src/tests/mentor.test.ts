import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  ApiResponse,
  AuthTokens,
  ExecutionRecordPublic,
  MentorHintResponse,
  MentorProgressResponse,
} from '@codelens/shared-types';
import { startWorker } from '@codelens/execution-worker';
import { createApp } from '../app.js';
import { connectMongo, disconnectMongo } from '../config/db.js';
import { connectRedis, disconnectRedis } from '../config/redis.js';
import { ExecutionModel } from '../models/Execution.js';
import { ProblemModel } from '../models/Problem.js';
import { SubmissionModel } from '../models/Submission.js';
import { UserModel } from '../models/User.js';
import { closeExecutionQueue } from '../services/executionQueue.js';

async function pollUntilTerminal(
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
    if (!['queued', 'compiling', 'running'].includes(exec.status)) {
      return exec;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Execution timeout in mentor test');
}

describe('Sprint 14: AI Mentor (Trace-Grounded, English/Tamil, 5 Levels) & Personalized Roadmap', () => {
  const app = createApp();
  const testDbUri = 'mongodb://localhost:27017/codelens_test_sprint14';
  const tracerPort = 18087;
  const workerHealthPort = 14011;
  let accessToken = '';
  let javaTracerProc: ChildProcess | null = null;
  let workerHandle: Awaited<ReturnType<typeof startWorker>> | null = null;

  beforeAll(async () => {
    process.env['JAVA_TRACER_URL'] = `http://localhost:${tracerPort}`;
    await connectMongo(testDbUri);
    await connectRedis();
    await UserModel.deleteMany({});
    await ExecutionModel.deleteMany({});
    await ProblemModel.deleteMany({});
    await SubmissionModel.deleteMany({});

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
      WORKER_CONCURRENCY: 2,
    });

    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Mentor Student',
      email: 'mentor@codelens.test',
      password: 'Password123!',
    });
    accessToken = (regRes.body as ApiResponse<{ tokens: AuthTokens }>).data!.tokens.accessToken;
  }, 30000);

  afterAll(async () => {
    if (workerHandle) await workerHandle.close();
    await closeExecutionQueue();
    if (javaTracerProc) javaTracerProc.kill('SIGTERM');
    await ExecutionModel.deleteMany({});
    await ProblemModel.deleteMany({});
    await SubmissionModel.deleteMany({});
    await UserModel.deleteMany({});
    await disconnectRedis();
    await disconnectMongo();
  });

  it('grounds progressive Level 1..5 hints in real trace state, supports Tamil mode, and labels uncertainty', async () => {
    const buggyCode = `public class Main {
  public static void main(String[] args) {
    int[] arr = {10, 20};
    int sum = 0;
    for (int i = 0; i <= arr.length; i++) {
      sum += arr[i];
    }
    System.out.println(sum);
  }
}`;

    const execCreate = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ mode: 'visualize', sourceCode: buggyCode });
    expect(execCreate.status).toBe(202);
    const execId = (execCreate.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!
      .execution.id;

    const finalExec = await pollUntilTerminal(app, execId, accessToken);
    expect(finalExec.status).toBe('runtime_error');

    // Level 3 in English grounded in real execution trace
    const hintEn = await request(app)
      .post('/api/mentor/hint')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        sourceCode: buggyCode,
        executionId: execId,
        problemSlug: 'two-sum-indices',
        hintLevel: 3,
        language: 'en',
      });
    expect(hintEn.status).toBe(200);
    const enData = (hintEn.body as ApiResponse<{ hint: MentorHintResponse }>).data!.hint;
    expect(enData.language).toBe('en');
    expect(enData.level).toBe(3);
    expect(enData.traceObservation?.totalSteps).toBeGreaterThan(0);
    expect(enData.performanceReport.complexityCertainty).toBe('observed_static_estimate');
    expect(enData.performanceReport.uncertaintyNote.length).toBeGreaterThan(10);

    // Level 5 in Tamil
    const hintTa = await request(app)
      .post('/api/mentor/hint')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        sourceCode: buggyCode,
        executionId: execId,
        problemSlug: 'two-sum-indices',
        hintLevel: 5,
        language: 'ta',
      });
    expect(hintTa.status).toBe(200);
    const taData = (hintTa.body as ApiResponse<{ hint: MentorHintResponse }>).data!.hint;
    expect(taData.language).toBe('ta');
    expect(taData.levelLabel).toContain('நிலை 5');
    expect(taData.hintText).toMatch(/O\(N\)|தீர்வு/);
  }, 15000);

  it('computes real topic mastery, weak areas, roadmap stages, and daily recommendations', async () => {
    // Solve one problem via predict_output judge (fast, zero compile latency)
    const submitRes = await request(app)
      .post('/api/problems/predict-loop-trace/submit')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ predictedOutput: '14' });
    expect(submitRes.status).toBe(201);

    const progressRes = await request(app)
      .get('/api/mentor/progress')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(progressRes.status).toBe(200);

    const prog = (progressRes.body as ApiResponse<MentorProgressResponse>).data!;
    expect(prog.solvedCount).toBe(1);
    expect(prog.totalProblems).toBeGreaterThanOrEqual(50);
    expect(prog.roadmap).toHaveLength(4);
    expect(prog.roadmap[0]!.unlocked).toBe(true);
    expect(prog.weakTopics.length).toBeGreaterThan(0);
    expect(prog.recommendations.length).toBeGreaterThan(0);
  });
});
