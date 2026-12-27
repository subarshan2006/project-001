import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ApiResponse, AuthTokens, ExecutionRecordPublic } from '@codelens/shared-types';
import { startWorker } from '@codelens/execution-worker';
import { createApp } from '../app.js';
import { connectMongo, disconnectMongo } from '../config/db.js';
import { connectRedis, disconnectRedis } from '../config/redis.js';
import { ExecutionModel } from '../models/Execution.js';
import { FeedbackModel } from '../models/Feedback.js';
import { ProblemModel } from '../models/Problem.js';
import { UserModel } from '../models/User.js';
import { closeExecutionQueue } from '../services/executionQueue.js';

describe('Sprint 16: Security Hardening, Queue Monitoring, Feedback & 25-Job Concurrent Load', () => {
  const app = createApp();
  const testDbUri = 'mongodb://localhost:27017/codelens_test_sprint16';
  const tracerPort = 18089;
  const workerHealthPort = 14012;
  let studentToken = '';
  let adminToken = '';
  let javaTracerProc: ChildProcess | null = null;
  let workerHandle: Awaited<ReturnType<typeof startWorker>> | null = null;

  beforeAll(async () => {
    process.env['JAVA_TRACER_URL'] = `http://localhost:${tracerPort}`;
    await connectMongo(testDbUri);
    await connectRedis();
    await Promise.all([
      UserModel.deleteMany({}),
      ExecutionModel.deleteMany({}),
      FeedbackModel.deleteMany({}),
      ProblemModel.deleteMany({}),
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
      WORKER_CONCURRENCY: 6,
    });

    const rStu = await request(app).post('/api/auth/register').send({
      name: 'Load Student',
      email: 'loadstudent@codelens.test',
      password: 'Password123!',
    });
    studentToken = (rStu.body as ApiResponse<{ tokens: AuthTokens }>).data!.tokens.accessToken;

    await request(app).post('/api/auth/register').send({
      name: 'Platform Admin',
      email: 'admin16@codelens.test',
      password: 'Password123!',
    });
    await UserModel.updateOne(
      { email: 'admin16@codelens.test' },
      { $set: { role: 'admin', emailVerified: true } },
    );
    const lAdm = await request(app).post('/api/auth/login').send({
      email: 'admin16@codelens.test',
      password: 'Password123!',
    });
    adminToken = (lAdm.body as ApiResponse<{ tokens: AuthTokens }>).data!.tokens.accessToken;
  }, 30000);

  afterAll(async () => {
    if (workerHandle) await workerHandle.close();
    await closeExecutionQueue();
    if (javaTracerProc) javaTracerProc.kill('SIGTERM');
    await Promise.all([
      UserModel.deleteMany({}),
      ExecutionModel.deleteMany({}),
      FeedbackModel.deleteMany({}),
      ProblemModel.deleteMany({}),
    ]);
    await disconnectRedis();
    await disconnectMongo();
  });

  it('enforces security headers and negative RBAC access boundaries across protected routes', async () => {
    // Missing auth -> 401
    const unauthExec = await request(app).post('/api/executions').send({ sourceCode: 'x' });
    expect(unauthExec.status).toBe(401);
    expect(unauthExec.headers['x-content-type-options']).toBe('nosniff');

    // Student denied admin & staff endpoints -> 403
    const forbiddenChecks = await Promise.all([
      request(app).get('/api/admin/queues').set('Authorization', `Bearer ${studentToken}`),
      request(app).get('/api/admin/feedback').set('Authorization', `Bearer ${studentToken}`),
      request(app).get('/api/admin/users').set('Authorization', `Bearer ${studentToken}`),
      request(app)
        .post('/api/campus/plagiarism/scan')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ problemSlug: 'two-sum-indices' }),
    ]);
    for (const r of forbiddenChecks) {
      expect(r.status).toBe(403);
    }

    // Regular API endpoints respond well below 300ms target (after initial seeding)
    await request(app).get('/api/problems').set('Authorization', `Bearer ${studentToken}`);
    const t0 = performance.now();
    const probRes = await request(app)
      .get('/api/problems')
      .set('Authorization', `Bearer ${studentToken}`);
    const meRes = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${studentToken}`);
    const elapsed = performance.now() - t0;
    expect(probRes.status).toBe(200);
    expect(meRes.status).toBe(200);
    expect(elapsed).toBeLessThan(300);
  });

  it('handles feedback collection, admin queue monitoring, and 25 concurrent execution jobs cleanly', async () => {
    // Feedback submission + Admin read
    const fbRes = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        category: 'visualizer',
        rating: 5,
        message: 'Step rewind on DP grid tables works super smoothly!',
        pagePath: '/workspace',
      });
    expect(fbRes.status).toBe(201);

    const adminFb = await request(app)
      .get('/api/admin/feedback')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminFb.status).toBe(200);
    expect(
      (adminFb.body as ApiResponse<{ feedback: Array<{ message: string }> }>).data!.feedback.length,
    ).toBeGreaterThanOrEqual(1);

    // Dispatch 25 concurrent Java execution jobs through BullMQ + worker + java-tracer
    const totalJobs = 25;
    const queued = await Promise.all(
      Array.from({ length: totalJobs }, (_, idx) =>
        request(app)
          .post('/api/executions')
          .set('Authorization', `Bearer ${studentToken}`)
          .send({
            mode: 'run',
            sourceCode: `public class Main { public static void main(String[] a) { System.out.println("out-${idx}"); } }`,
          }),
      ),
    );

    const execIds = queued.map((res) => {
      expect(res.status).toBe(202);
      return (res.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!.execution.id;
    });

    const deadline = Date.now() + 25000;
    const completed = new Map<string, ExecutionRecordPublic>();
    while (completed.size < totalJobs && Date.now() < deadline) {
      await Promise.all(
        execIds.map(async (id) => {
          if (completed.has(id)) return;
          const res = await request(app)
            .get(`/api/executions/${id}`)
            .set('Authorization', `Bearer ${studentToken}`);
          const rec = (res.body as ApiResponse<{ execution: ExecutionRecordPublic }>).data!
            .execution;
          if (!['queued', 'compiling', 'running'].includes(rec.status)) {
            completed.set(id, rec);
          }
        }),
      );
      if (completed.size < totalJobs) {
        await new Promise((r) => setTimeout(r, 150));
      }
    }

    expect(completed.size).toBe(totalJobs);
    execIds.forEach((id, idx) => {
      const rec = completed.get(id)!;
      expect(rec.status).toBe('completed');
      expect(rec.stdout.trim()).toBe(`out-${idx}`);
    });

    // Check queue monitor metrics
    const qRes = await request(app)
      .get('/api/admin/queues')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(qRes.status).toBe(200);
    expect(
      (qRes.body as ApiResponse<{ executions: { total: number } }>).data!.executions.total,
    ).toBeGreaterThanOrEqual(totalJobs);
  }, 30000);
});
