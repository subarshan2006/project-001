import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { FeedbackModel } from '../models/Feedback.js';

const CreateFeedbackSchema = z.object({
  category: z.enum(['bug', 'feature', 'visualizer', 'general']).default('general'),
  rating: z.number().int().min(1).max(5),
  message: z.string().min(5).max(2000),
  pagePath: z.string().max(120).default('/'),
});

export const feedbackRouter = Router();

feedbackRouter.use(requireAuth);

feedbackRouter.post('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = CreateFeedbackSchema.parse(req.body);
    const created = await FeedbackModel.create({
      userId: req.authUser!._id,
      userName: req.authUser!.name,
      category: body.category,
      rating: body.rating,
      message: body.message,
      pagePath: body.pagePath,
    });
    res.status(201).json({
      success: true,
      data: {
        feedback: {
          id: String(created._id),
          category: created.category,
          rating: created.rating,
          message: created.message,
          createdAt: created.createdAt.toISOString(),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});
