import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  generateGroundedHint,
  getPersonalizedLearningProgress,
} from '../services/mentor.service.js';

const HintRequestSchema = z.object({
  sourceCode: z.string().min(1).max(102400),
  hintLevel: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  language: z.enum(['en', 'ta']).default('en'),
  executionId: z.string().max(64).optional(),
  problemSlug: z.string().max(80).optional(),
  contestId: z.string().max(64).optional(),
});

export const mentorRouter = Router();

mentorRouter.use(requireAuth);

mentorRouter.post('/hint', async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = HintRequestSchema.parse(req.body);
    const hint = await generateGroundedHint({
      userId: String(req.authUser!._id),
      sourceCode: body.sourceCode,
      hintLevel: body.hintLevel,
      language: body.language,
      executionId: body.executionId,
      problemSlug: body.problemSlug,
      contestId: body.contestId,
    });
    res.json({ success: true, data: { hint } });
  } catch (err) {
    next(err);
  }
});

mentorRouter.get('/progress', async (req: AuthenticatedRequest, res, next) => {
  try {
    const progress = await getPersonalizedLearningProgress(String(req.authUser!._id));
    res.json({ success: true, data: progress });
  } catch (err) {
    next(err);
  }
});
