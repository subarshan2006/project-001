import { describe, expect, it } from 'vitest';
import { EXECUTION_QUEUE_NAME, loadWorkerEnv } from './index.js';

describe('execution-worker configuration', () => {
  it('loads validated default worker environment variables', () => {
    const env = loadWorkerEnv({});
    expect(env.MONGODB_URI).toContain('mongodb://');
    expect(env.REDIS_URL).toBe('redis://localhost:6379');
    expect(env.JAVA_TRACER_URL).toBe('http://localhost:8085');
    expect(env.WORKER_HEALTH_PORT).toBe(4010);
    expect(env.WORKER_CONCURRENCY).toBe(5);
    expect(EXECUTION_QUEUE_NAME).toBe('codelens-executions');
  });
});
