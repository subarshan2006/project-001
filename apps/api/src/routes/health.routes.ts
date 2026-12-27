import { Router } from 'express';
import type { DependencyHealth, HealthCheckResponse } from '@codelens/shared-types';
import { checkMongoHealth } from '../config/db.js';
import { checkRedisHealth } from '../config/redis.js';
import { env } from '../config/env.js';

export async function checkJavaTracerHealth(): Promise<DependencyHealth> {
  const start = Date.now();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(`${env.JAVA_TRACER_URL}/health`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) {
      return {
        status: 'degraded',
        latencyMs: Date.now() - start,
        message: `HTTP ${res.status}`,
      };
    }
    return { status: 'up', latencyMs: Date.now() - start };
  } catch (error) {
    return {
      status: 'down',
      message: error instanceof Error ? error.message : 'java-tracer unreachable',
    };
  }
}

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  const [mongodb, redis, javaTracer] = await Promise.all([
    checkMongoHealth(),
    checkRedisHealth(),
    checkJavaTracerHealth(),
  ]);

  const coreUp = mongodb.status === 'up' && redis.status === 'up';
  const allUp = coreUp && javaTracer.status === 'up';

  const payload: HealthCheckResponse = {
    status: allUp ? 'ok' : coreUp ? 'degraded' : 'error',
    service: 'codelens-api',
    version: '0.1.0',
    timestamp: new Date().toISOString(),
    dependencies: {
      mongodb,
      redis,
      javaTracer,
    },
  };

  res.status(coreUp ? 200 : 503).json(payload);
});
