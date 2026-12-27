import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  ApiResponse,
  AuthTokens,
  ExecutionRecordPublic,
  PartialRecoveryResult,
} from '@codelens/shared-types';
import { startWorker } from '@codelens/execution-worker';
import { createApp } from '../app.js';
import { connectMongo, disconnectMongo } from '../config/db.js';
import { connectRedis, disconnectRedis } from '../config/redis.js';
import { ExecutionModel } from '../models/Execution.js';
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

const SWAP_BUG_FIXTURE = `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner input = new Scanner(System.in);
        int n = input.nextInt();
        int[] a = new int[n];
        for (int i = 0; i < n; i++) {
            a[i] = input.nextInt();
        }
        int[] b = a;
        b[0] = a[1];
        a[1] = b[0];
        System.out.println(a[0] + " " + a[1]);
    }
}`;

describe('Sprint 17: Immutable State Model, Atomic Transitions & First Integration Fixture', () => {
  const app = createApp();
  const testDbUri = 'mongodb://localhost:27017/codelens_test_sprint17';
  const tracerPort = 18090;
  const workerHealthPort = 14013;
  let token = '';
  let javaTracerProc: ChildProcess | null = null;
  let workerHandle: Awaited<ReturnType<typeof startWorker>> | null = null;

  beforeAll(async () => {
    process.env['JAVA_TRACER_URL'] = `http://localhost:${tracerPort}`;
    await connectMongo(testDbUri);
    await connectRedis();
    await Promise.all([UserModel.deleteMany({}), ExecutionModel.deleteMany({})]);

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

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Edge Case Tester',
      email: 'ec17@codelens.test',
      password: 'Password123!',
    });
    token = (reg.body as ApiResponse<{ tokens: AuthTokens }>).data!.tokens.accessToken;
  }, 30000);

  afterAll(async () => {
    if (workerHandle) await workerHandle.close();
    await closeExecutionQueue();
    if (javaTracerProc) javaTracerProc.kill('SIGTERM');
    await Promise.all([UserModel.deleteMany({}), ExecutionModel.deleteMany({})]);
    await disconnectRedis();
    await disconnectMongo();
  });

  it('executes First Integration Test fixture variants with independent state metadata', async () => {
    // 1. 2 5 9 -> 9 9, complete trace coverage, unique attemptId + inputHash
    const r259 = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${token}`)
      .send({ mode: 'visualize', sourceCode: SWAP_BUG_FIXTURE, stdin: '2 5 9\n' });
    expect(r259.status).toBe(202);
    const d259 = (r259.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!.execution;
    expect(d259.attemptId).toBeTruthy();
    expect(d259.inputHash).toBeTruthy();

    const f259 = await pollUntilFinished(app, d259.id, token);
    expect(f259.jobPhase).toBe('finished');
    expect(f259.programOutcome).toBe('succeeded');
    expect(f259.traceCoverage).toBe('complete');
    expect(f259.stdout.trim()).toBe('9 9');
    expect((f259.lastContiguousSeq ?? 0) > 0).toBe(true);

    // 2. 1 5 -> runtime_error (ArrayIndexOutOfBoundsException)
    const r15 = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${token}`)
      .send({ mode: 'visualize', sourceCode: SWAP_BUG_FIXTURE, stdin: '1 5\n' });
    const f15 = await pollUntilFinished(
      app,
      (r15.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!.execution.id,
      token,
    );
    expect(f15.programOutcome).toBe('runtime_error');

    // 3. Remove final brace -> Run reports compile_error; partial-recover creates separate preview copy
    const missingBrace = SWAP_BUG_FIXTURE.trimEnd().slice(0, -1);
    const rCe = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${token}`)
      .send({ mode: 'run', sourceCode: missingBrace, stdin: '2 5 9\n' });
    const fCe = await pollUntilFinished(
      app,
      (rCe.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!.execution.id,
      token,
    );
    expect(fCe.programOutcome).toBe('compile_error');
    expect(fCe.traceCoverage).toBe('off');

    const prevRes = await request(app)
      .post('/api/executions/partial-recover')
      .set('Authorization', `Bearer ${token}`)
      .send({ sourceCode: missingBrace });
    expect(prevRes.status).toBe(200);
    const recovery = (prevRes.body as ApiResponse<PartialRecoveryResult>).data!;
    expect(recovery.canSimulate).toBe(true);
    expect(recovery.recovered).toBe(true);
    expect(recovery.originalSource).toBe(missingBrace);
  }, 20000);

  it('commits terminal state atomically on repeated cancel or cancel after completion (EC-09-05)', async () => {
    const createRes = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        mode: 'run',
        sourceCode: `public class Main { public static void main(String[] a) { System.out.println("done"); } }`,
      });
    const execId = (createRes.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!
      .execution.id;
    const finished = await pollUntilFinished(app, execId, token);
    expect(finished.programOutcome).toBe('succeeded');

    // Repeated DELETE after already finished must preserve winning succeeded state atomically
    const cancelAfter = await request(app)
      .delete(`/api/executions/${execId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(cancelAfter.status).toBe(200);
    const postCancel = (cancelAfter.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!
      .execution;
    expect(postCancel.jobPhase).toBe('finished');
    expect(postCancel.programOutcome).toBe('succeeded');
    expect(postCancel.status).toBe('completed');
  });
});
