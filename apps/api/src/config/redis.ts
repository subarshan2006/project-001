import { Redis } from 'ioredis';
import type { DependencyHealth } from '@codelens/shared-types';
import { env } from './env.js';

let redisClient: Redis | null = null;

export function getRedis(): Redis {
  if (!redisClient) {
    redisClient = new Redis(env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
    });
  }
  return redisClient;
}

export async function connectRedis(): Promise<Redis> {
  const client = getRedis();
  if (client.status === 'wait') {
    await client.connect();
  }
  return client;
}

export async function disconnectRedis(): Promise<void> {
  if (redisClient && redisClient.status !== 'end') {
    await redisClient.quit();
  }
  redisClient = null;
}

export async function checkRedisHealth(): Promise<DependencyHealth> {
  const start = Date.now();
  try {
    const client = getRedis();
    if (client.status === 'wait') {
      await client.connect();
    }
    const result = await client.ping();
    return result === 'PONG'
      ? { status: 'up', latencyMs: Date.now() - start }
      : { status: 'degraded', latencyMs: Date.now() - start, message: 'Unexpected ping response' };
  } catch (error) {
    return {
      status: 'down',
      message: error instanceof Error ? error.message : 'Redis ping failed',
    };
  }
}
