import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  ApiResponse,
  AuthTokens,
  ExecutionRecordPublic,
  UserPublic,
} from '@codelens/shared-types';
import { ExecutionTraceDocumentSchema } from '@codelens/trace-schema';
import { createApp } from '../app.js';
import { connectMongo, disconnectMongo } from '../config/db.js';
import { connectRedis, disconnectRedis } from '../config/redis.js';
import { ExecutionModel } from '../models/Execution.js';
import { UserModel } from '../models/User.js';
import { closeExecutionQueue } from '../services/executionQueue.js';
import { revokeAllUserRefreshTokens } from '../services/token.service.js';
import { startWorker } from '@codelens/execution-worker';
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';

async function pollUntilTerminal(
  app: ReturnType<typeof createApp>,
  executionId: string,
  token: string,
  timeoutMs = 15000,
): Promise<ExecutionRecordPublic> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const res = await request(app)
      .get(`/api/executions/${executionId}`)
      .set('Authorization', `Bearer ${token}`);
    const body = res.body as ApiResponse<{ execution: ExecutionRecordPublic }>;
    const exec = body.data!.execution;
    if (exec.status !== 'queued' && exec.status !== 'compiling' && exec.status !== 'running') {
      return exec;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Execution ${executionId} did not finish within ${timeoutMs}ms`);
}

describe('Sprint 4: End-to-End Secure Java Compilation & BullMQ Execution', () => {
  const app = createApp();
  const testDbUri = 'mongodb://localhost:27017/codelens_test_sprint4';
  const tracerPort = 18085;
  const workerHealthPort = 14010;
  let userId = '';
  let accessToken = '';
  let javaTracerProc: ChildProcess | null = null;
  let workerHandle: Awaited<ReturnType<typeof startWorker>> | null = null;

  beforeAll(async () => {
    process.env['JAVA_TRACER_URL'] = `http://localhost:${tracerPort}`;
    await connectMongo(testDbUri);
    await connectRedis();
    await UserModel.deleteMany({});
    await ExecutionModel.deleteMany({});

    // Start standalone java-tracer jar on isolated test port
    const jarPath = path.resolve(
      process.cwd(),
      '../../services/java-tracer/target/java-tracer-0.1.0.jar',
    );
    javaTracerProc = spawn('/opt/homebrew/opt/openjdk/bin/java', ['-jar', jarPath], {
      env: { ...process.env, JAVA_TRACER_PORT: String(tracerPort) },
    });

    // Wait for java-tracer /health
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
      WORKER_CONCURRENCY: 4,
    });

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Exec Tester',
      email: 'exec@codelens.test',
      password: 'Password123!',
    });
    const body = reg.body as ApiResponse<{ user: UserPublic; tokens: AuthTokens }>;
    userId = body.data!.user.id;
    accessToken = body.data!.tokens.accessToken;
  }, 30000);

  afterAll(async () => {
    if (workerHandle) {
      await workerHandle.close();
    }
    await closeExecutionQueue();
    if (javaTracerProc) {
      javaTracerProc.kill('SIGKILL');
    }
    if (userId) {
      await revokeAllUserRefreshTokens(userId);
    }
    await ExecutionModel.deleteMany({});
    await UserModel.deleteMany({});
    await disconnectRedis();
    await disconnectMongo();
  });

  it('compiles and runs valid Java with stdin and custom test cases via BullMQ', async () => {
    const createRes = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        mode: 'run',
        language: 'java',
        sourceCode: `import java.util.Scanner;
public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int x = sc.nextInt();
        System.out.println("OUT=" + (x * 3));
    }
}`,
        stdin: '4\n',
        testCases: [{ id: 'tc1', name: 'Triple 6', stdin: '6\n', expectedOutput: 'OUT=18' }],
      });

    expect(createRes.status).toBe(202);
    const created = (createRes.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!
      .execution;

    const final = await pollUntilTerminal(app, created.id, accessToken);
    expect(final.status).toBe('completed');
    expect(final.stdout.trim()).toBe('OUT=12');
    expect(final.testCaseResults[0]?.passed).toBe(true);

    const eventsRes = await request(app)
      .get(`/api/executions/${created.id}/events`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(eventsRes.status).toBe(200);
    const eventsBody = eventsRes.body as ApiResponse<{ events: unknown[] }>;
    expect(eventsBody.data!.events.length).toBeGreaterThanOrEqual(2);
  });

  it('returns compiler diagnostics on syntax error and terminates infinite loops on timeout', async () => {
    const syntaxRes = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        mode: 'run',
        sourceCode: 'public class Main { public static void main(String[] a){ int x = "bad"; } }',
      });
    const syntaxId = (syntaxRes.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!
      .execution.id;
    const syntaxFinal = await pollUntilTerminal(app, syntaxId, accessToken);
    expect(syntaxFinal.status).toBe('compile_error');
    expect(syntaxFinal.compileDiagnostics.length).toBeGreaterThan(0);

    const timeoutRes = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        mode: 'run',
        timeoutMs: 500,
        sourceCode: 'public class Main { public static void main(String[] a){ while(true){} } }',
      });
    const timeoutId = (timeoutRes.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!
      .execution.id;
    const timeoutFinal = await pollUntilTerminal(app, timeoutId, accessToken);
    expect(timeoutFinal.status).toBe('timeout');
  });

  it('supports cancelling a running execution via DELETE /api/executions/:id', async () => {
    const runRes = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        mode: 'run',
        timeoutMs: 8000,
        sourceCode:
          'public class Main { public static void main(String[] a) throws Exception { Thread.sleep(5000); } }',
      });
    const execId = (runRes.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!
      .execution.id;

    await new Promise((r) => setTimeout(r, 300));
    const delRes = await request(app)
      .delete(`/api/executions/${execId}`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(delRes.status).toBe(200);
    const delBody = delRes.body as ApiResponse<{ execution: ExecutionRecordPublic }>;
    expect(delBody.data?.execution.status).toBe('cancelled');
  });

  it('captures real JDI execution traces in visualize mode conforming to trace-schema', async () => {
    const vizRes = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        mode: 'visualize',
        sourceCode: `public class Main {
    static int fact(int n) {
        if (n <= 1) return 1;
        return n * fact(n - 1);
    }
    public static void main(String[] args) {
        int res = fact(3);
        System.out.println("FACT=" + res);
    }
}`,
      });

    expect(vizRes.status).toBe(202);
    const execId = (vizRes.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!
      .execution.id;

    const final = await pollUntilTerminal(app, execId, accessToken);
    expect(final.status).toBe('completed');
    expect(final.stdout.trim()).toBe('FACT=6');

    const parsedTrace = ExecutionTraceDocumentSchema.parse(final.trace);
    expect(parsedTrace.schemaVersion).toBe('1.0');
    expect(parsedTrace.events.length).toBeGreaterThan(3);
    expect(parsedTrace.events.some((e) => e.callStack.some((f) => f.methodName === 'fact'))).toBe(
      true,
    );
  });

  it('traces nested triangle pattern, loop counters, and stdin consumption end-to-end (Sprint 7)', async () => {
    const vizRes = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        mode: 'visualize',
        stdin: '3\n',
        sourceCode: `import java.util.Scanner;
public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int rows = sc.nextInt();
        for (int r = 1; r <= rows; r++) {
            for (int c = 1; c <= r; c++) {
                System.out.print("*");
            }
            System.out.println();
        }
    }
}`,
      });

    expect(vizRes.status).toBe(202);
    const execId = (vizRes.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!
      .execution.id;

    const final = await pollUntilTerminal(app, execId, accessToken);
    expect(final.status).toBe('completed');
    expect(final.stdout.replace(/\r\n/g, '\n')).toBe('*\n**\n***\n');

    const parsed = ExecutionTraceDocumentSchema.parse(final.trace);
    const starEvents = parsed.events.filter((e) => e.event === 'STDOUT' && e.outputDelta === '*');
    expect(starEvents).toHaveLength(6);
    expect(parsed.events.some((e) => e.event === 'STDIN_READ')).toBe(true);
  });

  it('recovers and simulates incomplete code without mutating original source and rejects unfinished expressions (Sprint 12)', async () => {
    const badRes = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        mode: 'visualize',
        partialSimulation: true,
        sourceCode: 'public class Main { public static void main(String[] a) { int x = ; } }',
      });
    expect(badRes.status).toBe(422);

    const partialRes = await request(app)
      .post('/api/executions')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        mode: 'visualize',
        partialSimulation: true,
        sourceCode: 'int a = 7;\nint b = 5;\nSystem.out.println(a + b);',
      });
    expect(partialRes.status).toBe(202);
    const created = (partialRes.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!
      .execution;
    expect(created.partialSimulation).toBe(true);
    expect(created.repairs && created.repairs.length > 0).toBe(true);

    const final = await pollUntilTerminal(app, created.id, accessToken);
    expect(final.status).toBe('completed');
    expect(final.stdout.trim()).toBe('12');
  });
});
