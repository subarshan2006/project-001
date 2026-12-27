import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '@codelens/shared-types';
import { UserModel, type UserDocument } from '../models/User.js';
import { verifyAccessToken } from '../services/token.service.js';
import { HttpError } from './errorHandler.js';

export interface AuthenticatedRequest extends Request {
  authUser?: UserDocument;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Missing or invalid authorization header');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Missing access token');
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      throw new HttpError(401, 'INVALID_TOKEN', 'Access token is invalid or expired');
    }

    const user = await UserModel.findById(decoded.sub);
    if (!user) {
      throw new HttpError(401, 'USER_NOT_FOUND', 'Account no longer exists');
    }

    req.authUser = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(new HttpError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.authUser.role)) {
      next(
        new HttpError(
          403,
          'FORBIDDEN',
          `Role '${req.authUser.role}' does not have permission to access this resource`,
        ),
      );
      return;
    }

    next();
  };
}
