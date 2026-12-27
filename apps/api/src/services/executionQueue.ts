import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import type { Server as SocketIOServer } from 'socket.io';
import type {
  ExecutionLifecycleEvent,
  ExecutionMode,
  ExecutionTestCaseInput,
} from '@codelens/shared-types';
import { env } from '../config/env.js';
import { getRedis } from '../config/redis.js';

export const EXECUTION_QUEUE_NAME = 'codelens-executions';
export const EXECUTION_EVENTS_CHANNEL = 'codelens:execution:events';
export const EXECUTION_CANCEL_CHANNEL = 'codelens:execution:cancel';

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

let queueInstance: Queue<ExecutionJobPayload> | null = null;
let queueConnection: Redis | null = null;
let subscriberClient: Redis | null = null;

export function getExecutionQueue(): Queue<ExecutionJobPayload> {
  if (!queueInstance) {
    queueConnection = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
    queueInstance = new Queue<ExecutionJobPayload>(EXECUTION_QUEUE_NAME, {
      connection: queueConnection,
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    });
  }
  return queueInstance;
}

export async function enqueueExecutionJob(payload: ExecutionJobPayload): Promise<void> {
  const queue = getExecutionQueue();
  await queue.add(payload.executionId, payload, {
    jobId: payload.executionId,
  });
}

export async function cancelExecutionJob(executionId: string): Promise<void> {
  const queue = getExecutionQueue();
  const job = await queue.getJob(executionId);
  if (job) {
    try {
      await job.remove();
    } catch {
      // Job may already be active in worker; publish cancel signal below
    }
  }
  const redis = getRedis();
  if (redis.status === 'wait') {
    await redis.connect();
  }
  await redis.publish(EXECUTION_CANCEL_CHANNEL, executionId);
}

export async function startExecutionEventBridge(io: SocketIOServer): Promise<void> {
  if (subscriberClient) return;
  subscriberClient = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
  await subscriberClient.subscribe(EXECUTION_EVENTS_CHANNEL);
  subscriberClient.on('message', (_channel, message) => {
    try {
      const event = JSON.parse(message) as ExecutionLifecycleEvent;
      io.to(`execution:${event.executionId}`).emit('execution:event', event);
    } catch {
      // Ignore malformed event
    }
  });
}

export async function getExecutionQueueMetrics(): Promise<Record<string, number>> {
  const queue = getExecutionQueue();
  return queue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed');
}

export async function closeExecutionQueue(): Promise<void> {
  if (subscriberClient) {
    await subscriberClient.quit();
    subscriberClient = null;
  }
  if (queueInstance) {
    await queueInstance.close();
    queueInstance = null;
  }
  if (queueConnection) {
    await queueConnection.quit();
    queueConnection = null;
  }
}
