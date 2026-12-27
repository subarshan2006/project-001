import { Router } from 'express';
import { z } from 'zod';
import { USER_ROLES } from '@codelens/shared-types';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { ExecutionModel } from '../models/Execution.js';
import { FeedbackModel } from '../models/Feedback.js';
import { UserModel } from '../models/User.js';
import { getExecutionQueueMetrics } from '../services/executionQueue.js';

const UpdateRoleSchema = z.object({
  role: z.enum(USER_ROLES),
});

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('admin'));

adminRouter.get('/users', async (_req, res, next) => {
  try {
    const users = await UserModel.find().sort({ createdAt: -1 }).limit(100);
    const roleCounts = USER_ROLES.reduce<Record<string, number>>((acc, role) => {
      acc[role] = 0;
      return acc;
    }, {});

    for (const user of users) {
      roleCounts[user.role] = (roleCounts[user.role] ?? 0) + 1;
    }

    res.json({
      success: true,
      data: {
        users: users.map((u) => u.toPublic()),
        totalUsers: users.length,
        roleCounts,
      },
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/users/:id/role', async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = UpdateRoleSchema.parse(req.body);
    const targetId = String(req.params['id'] ?? '');
    const targetUser = await UserModel.findById(targetId);

    if (!targetUser) {
      throw new HttpError(404, 'USER_NOT_FOUND', 'Target user not found');
    }

    if (String(targetUser._id) === String(req.authUser!._id) && body.role !== 'admin') {
      throw new HttpError(400, 'CANNOT_DEMOTE_SELF', 'Admins cannot remove their own admin role');
    }

    targetUser.role = body.role;
    await targetUser.save();

    res.json({
      success: true,
      data: {
        user: targetUser.toPublic(),
      },
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/queues', async (_req, res, next) => {
  try {
    const [counts, totalExecutions, failedExecutions] = await Promise.all([
      getExecutionQueueMetrics(),
      ExecutionModel.countDocuments(),
      ExecutionModel.countDocuments({
        status: { $in: ['compile_error', 'runtime_error', 'timeout', 'failed'] },
      }),
    ]);
    res.json({
      success: true,
      data: {
        queue: 'codelens-executions',
        counts,
        executions: {
          total: totalExecutions,
          nonCompleted: failedExecutions,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/feedback', async (_req, res, next) => {
  try {
    const items = await FeedbackModel.find({}).sort({ createdAt: -1 }).limit(100);
    res.json({
      success: true,
      data: {
        feedback: items.map((f) => ({
          id: String(f._id),
          userName: f.userName,
          category: f.category,
          rating: f.rating,
          message: f.message,
          pagePath: f.pagePath,
          createdAt: f.createdAt.toISOString(),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});
