import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { healthRouter } from './routes/health.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { userRouter } from './routes/user.routes.js';
import { adminRouter } from './routes/admin.routes.js';
import { rolesRouter } from './routes/roles.routes.js';
import { workspaceRouter } from './routes/workspace.routes.js';
import { executionRouter } from './routes/execution.routes.js';
import { problemRouter } from './routes/problem.routes.js';
import { mentorRouter } from './routes/mentor.routes.js';
import { contestRouter } from './routes/contest.routes.js';
import { campusRouter } from './routes/campus.routes.js';
import { feedbackRouter } from './routes/feedback.routes.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.FRONTEND_URL,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === 'test' ? 1000 : 60,
    standardHeaders: true,
    legacyHeaders: false,
  });

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === 'test' ? 5000 : 300,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authLimiter, authRouter);
  app.use('/api/users', apiLimiter, userRouter);
  app.use('/api/admin', apiLimiter, adminRouter);
  app.use('/api/roles', apiLimiter, rolesRouter);
  app.use('/api/workspace', apiLimiter, workspaceRouter);
  app.use('/api/executions', apiLimiter, executionRouter);
  app.use('/api/problems', apiLimiter, problemRouter);
  app.use('/api/mentor', apiLimiter, mentorRouter);
  app.use('/api/contests', apiLimiter, contestRouter);
  app.use('/api/campus', apiLimiter, campusRouter);
  app.use('/api/feedback', apiLimiter, feedbackRouter);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Route not found' },
    });
  });

  app.use(errorHandler);
  return app;
}
