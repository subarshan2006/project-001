import 'dotenv/config';
import http from 'node:http';
import { Worker, type Job } from 'bullmq';
import { Redis } from 'ioredis';
import mongoose, { Schema } from 'mongoose';
import { z } from 'zod';
import type {
  CompileDiagnostic,
  ExecutionLifecycleEvent,
  ExecutionMode,
  ExecutionStatus,
  ExecutionTestCaseInput,
  ExecutionTestCaseResult,
} from '@codelens/shared-types';

export const EXECUTION_QUEUE_NAME = 'codelens-executions';
export const EXECUTION_EVENTS_CHANNEL = 'codelens:execution:events';
export const EXECUTION_CANCEL_CHANNEL = 'codelens:execution:cancel';

const WorkerEnvSchema = z.object({
  MONGODB_URI: z.string().min(1).default('mongodb://localhost:27017/codelens'),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
  JAVA_TRACER_URL: z.string().url().default('http://localhost:8085'),
  WORKER_HEALTH_PORT: z.coerce.number().int().positive().default(4010),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(20).default(5),
});

export type WorkerEnv = z.infer<typeof WorkerEnvSchema>;

export function loadWorkerEnv(raw: NodeJS.ProcessEnv = process.env): WorkerEnv {
  return WorkerEnvSchema.parse(raw);
}

export interface ExecutionJobPayload {
  executionId: string;
  attemptId?: string;
  mode: ExecutionMode;
  sourceCode: string;
  sourceHash: string;
  stdin: string;
  testCases: ExecutionTestCaseInput[];
  timeoutMs: number;
  maxMemoryMb: number;
  maxSteps: number;
  maxObjectDepth: number;
}

interface JavaTracerResponse {
  executionId: string;
  status: ExecutionStatus;
  compileDiagnostics: CompileDiagnostic[];
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number | null;
  testCaseResults: ExecutionTestCaseResult[];
  trace?: unknown;
  errorMessage?: string;
}

const WorkerExecutionSchema = new Schema(
  {
    status: { type: String },
    compileDiagnostics: { type: Schema.Types.Mixed, default: [] },
    stdout: { type: String, default: '' },
    stderr: { type: String, default: '' },
    exitCode: { type: Number, default: null },
    durationMs: { type: Number, default: null },
    testCaseResults: { type: Schema.Types.Mixed, default: [] },
    events: { type: Schema.Types.Mixed, default: [] },
    trace: { type: Schema.Types.Mixed, default: undefined },
    errorMessage: { type: String },
  },
  { timestamps: true, strict: false },
);

function getExecutionModel() {
  return (
    (mongoose.models['Execution'] as mongoose.Model<Record<string, unknown>> | undefined) ??
    mongoose.model<Record<string, unknown>>('Execution', WorkerExecutionSchema, 'executions')
  );
}

async function emitLifecycleEvent(
  pub: Redis,
  executionId: string,
  sequence: number,
  type: ExecutionLifecycleEvent['type'],
  status?: ExecutionStatus,
  message?: string,
): Promise<ExecutionLifecycleEvent> {
  const evt: ExecutionLifecycleEvent = {
    executionId,
    sequence,
    type,
    timestamp: new Date().toISOString(),
    status,
    message,
  };
  await getExecutionModel().updateOne({ _id: executionId }, { $push: { events: evt } });
  await pub.publish(EXECUTION_EVENTS_CHANNEL, JSON.stringify(evt));
  return evt;
}

export async function processExecutionJob(
  job: Job<ExecutionJobPayload>,
  env: WorkerEnv,
  pub: Redis,
  cancelledSet: Set<string>,
): Promise<JavaTracerResponse> {
  const { executionId, mode } = job.data;
  const ExecModel = getExecutionModel();

  if (cancelledSet.has(executionId)) {
    cancelledSet.delete(executionId);
    await ExecModel.updateOne({ _id: executionId }, { $set: { status: 'cancelled' } });
    return {
      executionId,
      status: 'cancelled',
      compileDiagnostics: [],
      stdout: '',
      stderr: '',
      exitCode: -1,
      durationMs: 0,
      testCaseResults: [],
    };
  }

  let seq = 2;
  await ExecModel.updateOne({ _id: executionId }, { $set: { status: 'compiling' } });
  await emitLifecycleEvent(pub, executionId, seq++, 'status', 'compiling', 'Compiling Java source');

  const endpoint = mode === 'visualize' ? '/trace' : '/compile-run';
  await ExecModel.updateOne({ _id: executionId }, { $set: { status: 'running' } });
  await emitLifecycleEvent(
    pub,
    executionId,
    seq++,
    'status',
    'running',
    mode === 'visualize' ? 'Running JDI execution tracer' : 'Executing isolated JVM',
  );

  const response = await fetch(`${env.JAVA_TRACER_URL}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(job.data),
  });

  if (!response.ok) {
    const errText = await response.text();
    await ExecModel.updateOne(
      { _id: executionId },
      {
        $set: { status: 'failed', errorMessage: `java-tracer HTTP ${response.status}: ${errText}` },
      },
    );
    await emitLifecycleEvent(
      pub,
      executionId,
      seq++,
      'error',
      'failed',
      `java-tracer HTTP ${response.status}`,
    );
    throw new Error(`java-tracer failed with HTTP ${response.status}`);
  }

  const result = (await response.json()) as JavaTracerResponse;
  const finalStatus: ExecutionStatus = cancelledSet.has(executionId) ? 'cancelled' : result.status;
  cancelledSet.delete(executionId);

  const outcomeMap: Record<ExecutionStatus, string> = {
    queued: 'infrastructure_error',
    compiling: 'infrastructure_error',
    running: 'infrastructure_error',
    completed: 'succeeded',
    compile_error: 'compile_error',
    runtime_error: 'runtime_error',
    timeout: 'time_limit',
    memory_limit: 'memory_limit',
    output_limit: 'output_limit',
    input_timeout: 'input_timeout',
    cancelled: 'cancelled',
    failed: 'infrastructure_error',
  };

  const traceObj =
    result.trace && typeof result.trace === 'object'
      ? (result.trace as {
          traceCoverage?: string;
          lastContiguousSeq?: number;
          runtimeVersion?: string;
        })
      : undefined;

  const traceCoverage =
    mode !== 'visualize'
      ? 'off'
      : (traceObj?.traceCoverage ?? (finalStatus === 'cancelled' ? 'failed' : 'complete'));

  // Atomic terminal transition (EC-09-05): never overwrite an already finished/cancelled outcome
  const committed = await ExecModel.findOneAndUpdate(
    { _id: executionId, jobPhase: { $ne: 'finished' } },
    {
      $set: {
        status: finalStatus,
        jobPhase: 'finished',
        programOutcome: outcomeMap[finalStatus] ?? 'infrastructure_error',
        traceCoverage,
        lastContiguousSeq: traceObj?.lastContiguousSeq ?? 0,
        ...(traceObj?.runtimeVersion ? { runtimeVersion: traceObj.runtimeVersion } : {}),
        compileDiagnostics: result.compileDiagnostics ?? [],
        stdout: result.stdout ?? '',
        stderr: result.stderr ?? '',
        exitCode: result.exitCode ?? null,
        durationMs: result.durationMs ?? null,
        testCaseResults: result.testCaseResults ?? [],
        ...(result.trace !== undefined ? { trace: result.trace } : {}),
        ...(result.errorMessage ? { errorMessage: result.errorMessage } : {}),
      },
    },
    { new: true },
  );

  const committedStatus =
    committed && typeof committed['status'] === 'string'
      ? (committed['status'] as ExecutionStatus)
      : finalStatus;

  await emitLifecycleEvent(
    pub,
    executionId,
    seq++,
    committedStatus === 'cancelled' ? 'cancelled' : 'completed',
    committedStatus,
    `Execution finished with status: ${committedStatus}`,
  );

  return { ...result, status: committedStatus };
}

export async function startWorker(env: WorkerEnv = loadWorkerEnv()) {
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.connected) {
    await mongoose.connect(env.MONGODB_URI);
  }

  const connection = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
  const pub = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
  const sub = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
  const cancelledSet = new Set<string>();

  await sub.subscribe(EXECUTION_CANCEL_CHANNEL);
  sub.on('message', (_channel, executionId) => {
    cancelledSet.add(executionId);
    void fetch(`${env.JAVA_TRACER_URL}/cancel/${encodeURIComponent(executionId)}`, {
      method: 'POST',
    }).catch(() => undefined);
  });

  const worker = new Worker<ExecutionJobPayload>(
    EXECUTION_QUEUE_NAME,
    async (job) => processExecutionJob(job, env, pub, cancelledSet),
    {
      connection,
      concurrency: env.WORKER_CONCURRENCY,
    },
  );

  const healthServer = http.createServer((req, res) => {
    if (req.url === '/health' && req.method === 'GET') {
      void (async () => {
        let redisStatus = 'down';
        try {
          const pong = await connection.ping();
          redisStatus = pong === 'PONG' ? 'up' : 'degraded';
        } catch {
          redisStatus = 'down';
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            status: redisStatus === 'up' ? 'ok' : 'degraded',
            service: 'execution-worker',
            queue: EXECUTION_QUEUE_NAME,
            redis: redisStatus,
            mongodb:
              mongoose.connection.readyState === mongoose.ConnectionStates.connected
                ? 'up'
                : 'down',
            javaTracerUrl: env.JAVA_TRACER_URL,
          }),
        );
      })();
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  });

  healthServer.listen(env.WORKER_HEALTH_PORT, () => {
    console.log(`Execution worker health server listening on :${env.WORKER_HEALTH_PORT}`);
  });

  return {
    worker,
    connection,
    pub,
    sub,
    healthServer,
    close: async () => {
      await worker.close();
      await sub.quit();
      await pub.quit();
      await connection.quit();
      await new Promise<void>((resolve) => healthServer.close(() => resolve()));
    },
  };
}

const isDirectRun =
  process.argv[1] !== undefined && import.meta.url === `file://${process.argv[1]}`;

if (isDirectRun) {
  startWorker().catch((err) => {
    console.error('Failed to start execution-worker:', err);
    process.exit(1);
  });
}
