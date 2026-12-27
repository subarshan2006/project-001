import { Router } from 'express';
import { z } from 'zod';
import { ROLE_DESCRIPTIONS } from '@codelens/shared-types';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

const UpdateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  bio: z.string().trim().max(500).optional(),
  preferredLanguage: z.enum(['en', 'ta']).optional(),
  themePreference: z.enum(['light', 'dark', 'system']).optional(),
});

export const userRouter = Router();

userRouter.use(requireAuth);

userRouter.get('/me', (req: AuthenticatedRequest, res) => {
  res.json({
    success: true,
    data: {
      user: req.authUser!.toPublic(),
    },
  });
});

userRouter.patch('/me', async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = UpdateProfileSchema.parse(req.body);
    const user = req.authUser!;

    if (body.name !== undefined) user.name = body.name;
    if (body.bio !== undefined) user.bio = body.bio;
    if (body.preferredLanguage !== undefined) user.preferredLanguage = body.preferredLanguage;
    if (body.themePreference !== undefined) user.themePreference = body.themePreference;

    await user.save();
    res.json({
      success: true,
      data: {
        user: user.toPublic(),
      },
    });
  } catch (err) {
    next(err);
  }
});

userRouter.get('/dashboard', (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  res.json({
    success: true,
    data: {
      user: user.toPublic(),
      roleSummary: ROLE_DESCRIPTIONS[user.role],
      platformStatus: {
        currentSprint: 2,
        availableModules: [
          {
            id: 'dashboard',
            label: 'Dashboard & Profile',
            status: 'active',
          },
          {
            id: 'workspace',
            label: 'Coding Workspace (Monaco)',
            status: 'scheduled_sprint_3',
          },
          {
            id: 'compiler',
            label: 'Java Compiler & Tracer',
            status: 'scheduled_sprint_4_5',
          },
          {
            id: 'visualizer',
            label: 'Universal Animation Engine',
            status: 'scheduled_sprint_6',
          },
        ],
      },
    },
  });
});
