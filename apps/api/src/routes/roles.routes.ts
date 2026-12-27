import { Router } from 'express';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';

export const rolesRouter = Router();

rolesRouter.use(requireAuth);

rolesRouter.get(
  '/educator/overview',
  requireRole('educator', 'admin'),
  (req: AuthenticatedRequest, res) => {
    res.json({
      success: true,
      data: {
        workspace: 'Educator Workspace',
        accessedByRole: req.authUser!.role,
        capabilities: ['Manage classes', 'Review assignments'],
      },
    });
  },
);

rolesRouter.get(
  '/problem-setter/overview',
  requireRole('problem_setter', 'admin'),
  (req: AuthenticatedRequest, res) => {
    res.json({
      success: true,
      data: {
        workspace: 'Problem Setter Studio',
        accessedByRole: req.authUser!.role,
        capabilities: ['Create coding problems', 'Review test cases'],
      },
    });
  },
);

rolesRouter.get(
  '/moderator/overview',
  requireRole('moderator', 'admin'),
  (req: AuthenticatedRequest, res) => {
    res.json({
      success: true,
      data: {
        workspace: 'Moderation Center',
        accessedByRole: req.authUser!.role,
        capabilities: ['Moderate discussions', 'Review reports'],
      },
    });
  },
);
