import crypto from 'node:crypto';
import { Router } from 'express';
import { Redis } from 'ioredis';
import { z } from 'zod';
import type { ExecutionLifecycleEvent, PartialRecoveryResult } from '@codelens/shared-types';
import { env, getJavaTracerUrl } from '../config/env.js';
import { getRedis } from '../config/redis.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { ExecutionModel } from '../models/Execution.js';
import {
  cancelExecutionJob,
  enqueueExecutionJob,
  EXECUTION_EVENTS_CHANNEL,
  getExecutionQueueMetrics,
} from '../services/executionQueue.js';

export function sanitizeTerminalOutput(raw: string): string {
  // Strip ANSI CSI sequences and non-printing control bytes while keeping \t \n \r and UTF-8
  const ansiPattern = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*[A-Za-z]`, 'g');
  const noAnsi = raw.replace(ansiPattern, '');
  let out = '';
  for (let i = 0; i < noAnsi.length; i++) {
    const code = noAnsi.charCodeAt(i);
    if (code === 9 || code === 10 || code === 13 || code >= 32) {
      out += noAnsi[i];
    }
  }
  return out;
}

const TestCaseSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(80),
  stdin: z.string().max(32768).default(''),
  expectedOutput: z.string().max(32768).optional(),
});

const CreateExecutionSchema = z.object({
  mode: z.enum(['run', 'visualize']).default('run'),
  language: z.literal('java').default('java'),
  sourceCode: z.string().min(1).max(102400),
  stdin: z.string().max(32768).default(''),
  testCases: z.array(TestCaseSchema).max(20).default([]),
  timeoutMs: z.number().int().min(250).max(10000).default(3000),
  maxMemoryMb: z.number().int().min(32).max(256).default(128),
  maxSteps: z.number().int().min(50).max(5000).default(2000),
  maxObjectDepth: z.number().int().min(1).max(5).default(3),
  inputMode: z.enum(['batch', 'interactive']).default('batch'),
  partialSimulation: z.boolean().default(false),
  upToLine: z.number().int().positive().optional(),
});

const InteractiveInputSchema = z.object({
  attemptId: z.string().min(1).max(80),
  inputSeq: z.number().int().nonnegative(),
  chunk: z.string().max(16384).default(''),
  finish: z.boolean().default(false),
  timeoutExpired: z.boolean().default(false),
});

export function hasExecutableJavaCode(sourceCode: string): boolean {
  const withoutComments = sourceCode
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .trim();
  return withoutComments.length > 0;
}

const PartialRecoverSchema = z.object({
  sourceCode: z.string().min(1).max(102400),
  upToLine: z.number().int().positive().optional(),
});

const TERMINAL_STATUSES = new Set([
  'completed',
  'compile_error',
  'runtime_error',
  'timeout',
  'memory_limit',
  'output_limit',
  'input_timeout',
  'cancelled',
  'failed',
]);

export const executionRouter = Router();

executionRouter.use(requireAuth);

executionRouter.get('/capabilities', (_req, res) => {
  res.json({
    success: true,
    data: {
      batchStdin: true,
      interactiveInput: true,
      maxSteps: 5000,
      maxOutputBytes: 256 * 1024,
      javaRuntime: 'java-21+',
    },
  });
});

async function requestPartialRecovery(
  sourceCode: string,
  upToLine?: number,
): Promise<PartialRecoveryResult> {
  let tracerRes: Response;
  try {
    tracerRes = await fetch(`${getJavaTracerUrl()}/partial-recover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceCode, upToLine }),
    });
  } catch {
    throw new HttpError(502, 'TRACER_UNAVAILABLE', 'Partial code recovery service unavailable');
  }
  if (!tracerRes.ok) {
    throw new HttpError(502, 'TRACER_UNAVAILABLE', 'Partial code recovery service failed');
  }
  return (await tracerRes.json()) as PartialRecoveryResult;
}

executionRouter.post('/partial-recover', async (req, res, next) => {
  try {
    const body = PartialRecoverSchema.parse(req.body);
    const recovery = await requestPartialRecovery(body.sourceCode, body.upToLine);
    res.json({ success: true, data: recovery });
  } catch (err) {
    next(err);
  }
});

executionRouter.post('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = CreateExecutionSchema.parse(req.body);

    // EC-01-01: Reject blank or comment-only submissions before creating jobs or sessions
    if (!hasExecutableJavaCode(body.sourceCode)) {
      throw new HttpError(
        400,
        'EMPTY_OR_COMMENT_ONLY',
        'Please enter executable Java code before running or visualizing.',
      );
    }

    // EC-11-01: User-scoped Idempotency-Key deduplication
    const rawIdemKey = req.header('idempotency-key')?.trim();
    const requestHash = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          mode: body.mode,
          language: body.language,
          sourceCode: body.sourceCode,
          stdin: body.stdin,
          testCases: body.testCases,
          inputMode: body.inputMode,
          partialSimulation: body.partialSimulation,
        }),
      )
      .digest('hex');

    if (rawIdemKey) {
      const existing = await ExecutionModel.findOne({
        userId: req.authUser!._id,
        idempotencyKey: rawIdemKey,
      });
      if (existing) {
        if (existing.requestHash && existing.requestHash !== requestHash) {
          throw new HttpError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'Idempotency-Key was already used with a different request payload.',
          );
        }
        const pubExisting = existing.toPublic();
        pubExisting.stdout = sanitizeTerminalOutput(pubExisting.stdout);
        pubExisting.stderr = sanitizeTerminalOutput(pubExisting.stderr);
        res.status(200).json({
          success: true,
          data: {
            execution: pubExisting,
            deduplicated: true,
          },
        });
        return;
      }
    }

    // EC-11-04: Queue backlog capacity guard & Retry-After backpressure
    const maxBacklog = Number(process.env['MAX_QUEUE_BACKLOG'] ?? 200);
    const counts = await getExecutionQueueMetrics();
    const backlog = (counts['waiting'] ?? 0) + (counts['active'] ?? 0);
    if (backlog >= maxBacklog) {
      res.setHeader('Retry-After', '5');
      throw new HttpError(
        503,
        'QUEUE_BUSY',
        'Execution queue is at configured capacity; please retry shortly.',
      );
    }

    // EC-10-01: Fail-closed if sandbox tracer health is unavailable when dispatching
    try {
      const probe = await fetch(`${getJavaTracerUrl()}/health`);
      if (!probe.ok) {
        throw new Error('unhealthy');
      }
    } catch {
      throw new HttpError(
        503,
        'SANDBOX_UNAVAILABLE',
        'Isolated Java execution sandbox is currently unavailable (fail-closed).',
      );
    }

    let sourceToExecute = body.sourceCode;
    let partialSimulation = false;
    let repairs: string[] = [];

    if (body.partialSimulation) {
      const recovery = await requestPartialRecovery(body.sourceCode, body.upToLine);
      if (!recovery.canSimulate) {
        throw new HttpError(
          422,
          'PARTIAL_UNRECOVERABLE',
          recovery.unrecoverableReason ?? 'Incomplete code cannot be safely simulated',
        );
      }
      sourceToExecute = recovery.simulatedSource;
      partialSimulation = recovery.recovered;
      repairs = recovery.repairs;
    }

    const sourceHash = crypto.createHash('sha256').update(body.sourceCode).digest('hex');
    const inputHash = crypto.createHash('sha256').update(body.stdin).digest('hex');
    const attemptId = crypto.randomUUID();

    const initialEvent: ExecutionLifecycleEvent = {
      executionId: 'pending',
      sequence: 1,
      type: 'status',
      status: 'queued',
      timestamp: new Date().toISOString(),
      message: `Queued ${body.mode} job`,
    };

    const doc = await ExecutionModel.create({
      userId: req.authUser!._id,
      ...(rawIdemKey ? { idempotencyKey: rawIdemKey, requestHash } : {}),
      attemptId,
      inputMode: body.inputMode,
      mode: body.mode,
      language: body.language,
      sourceCode: sourceToExecute,
      sourceHash,
      inputHash,
      runtimeVersion: 'java-21+',
      harnessVersion: '1.0',
      jobPhase: body.inputMode === 'interactive' ? 'waiting_for_input' : 'queued',
      traceCoverage: body.mode === 'visualize' ? 'recording' : 'off',
      lastContiguousSeq: 0,
      stdin: body.stdin,
      testCases: body.testCases,
      status: 'queued',
      partialSimulation,
      repairs,
      events: [],
    });

    initialEvent.executionId = String(doc._id);
    if (body.inputMode === 'interactive') {
      initialEvent.message = 'Waiting for interactive stdin chunks';
    }
    doc.events = [initialEvent];
    await doc.save();

    if (body.inputMode === 'batch') {
      await enqueueExecutionJob({
        executionId: String(doc._id),
        attemptId,
        mode: body.mode,
        sourceCode: sourceToExecute,
        sourceHash,
        stdin: body.stdin,
        testCases: body.testCases,
        timeoutMs: body.timeoutMs,
        maxMemoryMb: body.maxMemoryMb,
        maxSteps: body.maxSteps,
        maxObjectDepth: body.maxObjectDepth,
      });
    }

    res.status(202).json({
      success: true,
      data: {
        execution: doc.toPublic(),
      },
    });
  } catch (err) {
    next(err);
  }
});

executionRouter.post('/:id/input', async (req: AuthenticatedRequest, res, next) => {
  try {
    const executionId = String(req.params['id'] ?? '');
    const body = InteractiveInputSchema.parse(req.body);
    const doc = await ExecutionModel.findById(executionId);
    if (!doc) {
      throw new HttpError(404, 'EXECUTION_NOT_FOUND', 'Execution job not found');
    }
    if (String(doc.userId) !== String(req.authUser!._id) && req.authUser!.role !== 'admin') {
      throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this input session');
    }
    if (doc.attemptId !== body.attemptId) {
      throw new HttpError(
        409,
        'ATTEMPT_MISMATCH',
        'Input target attemptId does not match live run',
      );
    }
    if (doc.jobPhase === 'finished' || TERMINAL_STATUSES.has(doc.status)) {
      throw new HttpError(409, 'EXECUTION_FINISHED', 'Interactive input session already ended');
    }

    if (body.timeoutExpired) {
      const timedOutDoc = await ExecutionModel.findOneAndUpdate(
        { _id: executionId, jobPhase: { $ne: 'finished' } },
        {
          $set: {
            status: 'input_timeout',
            jobPhase: 'finished',
            programOutcome: 'input_timeout',
            traceCoverage: doc.mode === 'visualize' ? 'failed' : 'off',
            errorMessage: 'Interactive input session timed out waiting for user input.',
          },
        },
        { new: true },
      );
      res.json({
        success: true,
        data: { execution: (timedOutDoc ?? doc).toPublic(), deduplicated: false },
      });
      return;
    }

    const redis = getRedis();
    if (redis.status === 'wait') {
      await redis.connect();
    }
    const dedupKey = `codelens:stdin:dedup:${executionId}:${body.attemptId}`;
    const added = await redis.sadd(dedupKey, String(body.inputSeq));
    await redis.expire(dedupKey, 3600);

    if (added === 0) {
      res.json({
        success: true,
        data: { execution: doc.toPublic(), deduplicated: true, ackSeq: body.inputSeq },
      });
      return;
    }

    doc.stdin = `${doc.stdin}${body.chunk}`;
    doc.inputHash = crypto.createHash('sha256').update(doc.stdin).digest('hex');

    if (body.finish) {
      doc.jobPhase = 'queued';
      await doc.save();
      await enqueueExecutionJob({
        executionId: String(doc._id),
        attemptId: doc.attemptId,
        mode: doc.mode,
        sourceCode: doc.sourceCode,
        sourceHash: doc.sourceHash,
        stdin: doc.stdin,
        testCases: doc.testCases,
        timeoutMs: 3000,
        maxMemoryMb: 128,
        maxSteps: 2000,
        maxObjectDepth: 3,
      });
    } else {
      await doc.save();
    }

    res.json({
      success: true,
      data: { execution: doc.toPublic(), deduplicated: false, ackSeq: body.inputSeq },
    });
  } catch (err) {
    next(err);
  }
});

executionRouter.get('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const executionId = String(req.params['id'] ?? '');
    const doc = await ExecutionModel.findById(executionId);
    if (!doc) {
      throw new HttpError(404, 'EXECUTION_NOT_FOUND', 'Execution job not found');
    }

    if (String(doc.userId) !== String(req.authUser!._id) && req.authUser!.role !== 'admin') {
      throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this execution');
    }

    const pub = doc.toPublic();
    pub.stdout = sanitizeTerminalOutput(pub.stdout);
    pub.stderr = sanitizeTerminalOutput(pub.stderr);

    res.json({
      success: true,
      data: {
        execution: pub,
      },
    });
  } catch (err) {
    next(err);
  }
});

executionRouter.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const executionId = String(req.params['id'] ?? '');
    const doc = await ExecutionModel.findById(executionId);
    if (!doc) {
      throw new HttpError(404, 'EXECUTION_NOT_FOUND', 'Execution job not found');
    }

    if (String(doc.userId) !== String(req.authUser!._id) && req.authUser!.role !== 'admin') {
      throw new HttpError(403, 'FORBIDDEN', 'You do not have access to cancel this execution');
    }

    if (!TERMINAL_STATUSES.has(doc.status)) {
      const cancelEvent: ExecutionLifecycleEvent = {
        executionId,
        sequence: (doc.events?.length ?? 0) + 1,
        type: 'cancelled',
        status: 'cancelled',
        timestamp: new Date().toISOString(),
        message: 'Execution cancelled by user',
      };
      // Atomic terminal transition: only commit cancellation if not already finished
      const atomicUpdated = await ExecutionModel.findOneAndUpdate(
        { _id: executionId, jobPhase: { $ne: 'finished' } },
        {
          $set: {
            status: 'cancelled',
            jobPhase: 'finished',
            programOutcome: 'cancelled',
            traceCoverage: doc.mode === 'visualize' ? 'failed' : 'off',
            cancelledAt: new Date(),
          },
          $push: { events: cancelEvent },
        },
        { new: true },
      );

      if (atomicUpdated) {
        await cancelExecutionJob(executionId);
        try {
          await fetch(`${getJavaTracerUrl()}/cancel/${encodeURIComponent(executionId)}`, {
            method: 'POST',
          });
        } catch {
          // java-tracer may not be handling this job yet
        }
        res.json({
          success: true,
          data: {
            execution: atomicUpdated.toPublic(),
          },
        });
        return;
      }
    }

    const latest = (await ExecutionModel.findById(executionId)) ?? doc;
    res.json({
      success: true,
      data: {
        execution: latest.toPublic(),
      },
    });
  } catch (err) {
    next(err);
  }
});

executionRouter.get('/:id/events', async (req: AuthenticatedRequest, res, next) => {
  try {
    const executionId = String(req.params['id'] ?? '');
    const doc = await ExecutionModel.findById(executionId);
    if (!doc) {
      throw new HttpError(404, 'EXECUTION_NOT_FOUND', 'Execution job not found');
    }

    if (String(doc.userId) !== String(req.authUser!._id) && req.authUser!.role !== 'admin') {
      throw new HttpError(403, 'FORBIDDEN', 'You do not have access to these execution events');
    }

    const wantsSse =
      req.headers.accept?.includes('text/event-stream') || req.query['stream'] === '1';

    if (!wantsSse) {
      res.json({
        success: true,
        data: {
          executionId,
          status: doc.status,
          events: doc.events ?? [],
        },
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    for (const evt of doc.events ?? []) {
      res.write(`data: ${JSON.stringify(evt)}\n\n`);
    }

    if (TERMINAL_STATUSES.has(doc.status)) {
      res.end();
      return;
    }

    const sub = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
    await sub.subscribe(EXECUTION_EVENTS_CHANNEL);

    const cleanup = () => {
      sub.disconnect();
    };

    req.on('close', cleanup);

    sub.on('message', (_channel, msg) => {
      try {
        const evt = JSON.parse(msg) as ExecutionLifecycleEvent;
        if (evt.executionId !== executionId) return;
        res.write(`data: ${JSON.stringify(evt)}\n\n`);
        if (evt.status && TERMINAL_STATUSES.has(evt.status)) {
          cleanup();
          res.end();
        }
      } catch {
        // ignore
      }
    });
  } catch (err) {
    next(err);
  }
});
