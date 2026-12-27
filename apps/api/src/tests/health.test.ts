import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { ApiResponse, HealthCheckResponse } from '@codelens/shared-types';

vi.mock('../config/db.js', () => ({
  checkMongoHealth: vi.fn().mockResolvedValue({ status: 'up', latencyMs: 1 }),
  connectMongo: vi.fn(),
  disconnectMongo: vi.fn(),
}));

vi.mock('../config/redis.js', () => ({
  checkRedisHealth: vi.fn().mockResolvedValue({ status: 'up', latencyMs: 1 }),
  connectRedis: vi.fn(),
  disconnectRedis: vi.fn(),
  getRedis: vi.fn(),
}));

import { createApp } from '../app.js';

describe('GET /api/health', () => {
  it('returns service status and dependency breakdown', async () => {
    const app = createApp();
    const res = await request(app).get('/api/health');
    const body = res.body as HealthCheckResponse;

    expect(res.status).toBe(200);
    expect(body.service).toBe('codelens-api');
    expect(body.dependencies.mongodb.status).toBe('up');
    expect(body.dependencies.redis.status).toBe('up');
  });

  it('returns 404 JSON for unknown routes', async () => {
    const app = createApp();
    const res = await request(app).get('/api/does-not-exist');
    const body = res.body as ApiResponse<never>;

    expect(res.status).toBe(404);
    expect(body.success).toBe(false);
    expect(body.error?.code).toBe('NOT_FOUND');
  });
});
