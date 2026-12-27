import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getRedis } from '../config/redis.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { UserModel } from '../models/User.js';
import { sendPasswordResetEmail, sendVerificationEmail } from '../services/mail.service.js';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  issueRefreshToken,
  revokeAllUserRefreshTokens,
  revokeRefreshToken,
  signAccessToken,
  verifyAndConsumeRefreshToken,
  verifyPassword,
} from '../services/token.service.js';

const RegisterSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
});

const LoginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

const RefreshSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

const VerifyEmailSchema = z.object({
  token: z.string().min(1),
});

const ForgotPasswordSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
});

const ResetPasswordSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8).max(128),
});

export const authRouter = Router();

authRouter.post('/register', async (req, res, next) => {
  try {
    const body = RegisterSchema.parse(req.body);
    const existing = await UserModel.findOne({ email: body.email });
    if (existing) {
      throw new HttpError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }

    const passwordHash = await hashPassword(body.password);
    const verificationToken = generateOpaqueToken();
    const user = await UserModel.create({
      name: body.name,
      email: body.email,
      passwordHash,
      role: 'student',
      emailVerified: false,
      emailVerificationTokenHash: hashOpaqueToken(verificationToken),
      emailVerificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      authProvider: 'local',
    });

    const mailResult = await sendVerificationEmail(user.email, verificationToken);
    const accessToken = signAccessToken(String(user._id), user.role);
    const refreshToken = await issueRefreshToken(String(user._id));

    res.status(201).json({
      success: true,
      data: {
        user: user.toPublic(),
        tokens: {
          accessToken,
          refreshToken,
          expiresIn: env.JWT_ACCESS_EXPIRES_IN,
        },
        emailDispatch: mailResult,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const body = LoginSchema.parse(req.body);
    const user = await UserModel.findOne({ email: body.email });
    if (!user || !user.passwordHash) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const valid = await verifyPassword(body.password, user.passwordHash);
    if (!valid) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const accessToken = signAccessToken(String(user._id), user.role);
    const refreshToken = await issueRefreshToken(String(user._id));

    res.json({
      success: true,
      data: {
        user: user.toPublic(),
        tokens: {
          accessToken,
          refreshToken,
          expiresIn: env.JWT_ACCESS_EXPIRES_IN,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const body = RefreshSchema.parse(req.body ?? {});
    const cookieToken =
      typeof (req.cookies as Record<string, unknown> | undefined)?.['refreshToken'] === 'string'
        ? ((req.cookies as Record<string, string>)['refreshToken'] ?? '')
        : '';
    const token = body.refreshToken ?? cookieToken;
    if (!token) {
      throw new HttpError(401, 'MISSING_REFRESH_TOKEN', 'Refresh token is required');
    }

    let userId: string;
    try {
      const result = await verifyAndConsumeRefreshToken(token);
      userId = result.userId;
    } catch {
      throw new HttpError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or revoked');
    }

    const user = await UserModel.findById(userId);
    if (!user) {
      throw new HttpError(401, 'USER_NOT_FOUND', 'User account no longer exists');
    }

    const accessToken = signAccessToken(String(user._id), user.role);
    const refreshToken = await issueRefreshToken(String(user._id));

    res.json({
      success: true,
      data: {
        user: user.toPublic(),
        tokens: {
          accessToken,
          refreshToken,
          expiresIn: env.JWT_ACCESS_EXPIRES_IN,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    const body = RefreshSchema.parse(req.body ?? {});
    if (body.refreshToken) {
      await revokeRefreshToken(body.refreshToken);
    }
    res.clearCookie('refreshToken');
    res.json({
      success: true,
      data: { loggedOut: true },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/verify-email', async (req, res, next) => {
  try {
    const body = VerifyEmailSchema.parse(req.body);
    const tokenHash = hashOpaqueToken(body.token);
    const user = await UserModel.findOne({
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      throw new HttpError(
        400,
        'INVALID_VERIFICATION_TOKEN',
        'Verification token is invalid or expired',
      );
    }

    user.emailVerified = true;
    user.emailVerificationTokenHash = undefined;
    user.emailVerificationExpiresAt = undefined;
    await user.save();

    res.json({
      success: true,
      data: { user: user.toPublic() },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  '/resend-verification',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const user = req.authUser!;
      if (user.emailVerified) {
        res.json({ success: true, data: { alreadyVerified: true } });
        return;
      }

      const token = generateOpaqueToken();
      user.emailVerificationTokenHash = hashOpaqueToken(token);
      user.emailVerificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await user.save();

      const emailDispatch = await sendVerificationEmail(user.email, token);
      res.json({ success: true, data: { sent: true, emailDispatch } });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post('/forgot-password', async (req, res, next) => {
  try {
    const body = ForgotPasswordSchema.parse(req.body);
    const user = await UserModel.findOne({ email: body.email });
    let emailDispatch: unknown = null;

    if (user) {
      const token = generateOpaqueToken();
      user.passwordResetTokenHash = hashOpaqueToken(token);
      user.passwordResetExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
      await user.save();
      emailDispatch = await sendPasswordResetEmail(user.email, token);
    }

    res.json({
      success: true,
      data: {
        message: 'If an account matches that email, password reset instructions have been issued.',
        ...(env.NODE_ENV !== 'production' && emailDispatch ? { emailDispatch } : {}),
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/reset-password', async (req, res, next) => {
  try {
    const body = ResetPasswordSchema.parse(req.body);
    const tokenHash = hashOpaqueToken(body.token);
    const user = await UserModel.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      throw new HttpError(400, 'INVALID_RESET_TOKEN', 'Password reset token is invalid or expired');
    }

    user.passwordHash = await hashPassword(body.password);
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    await user.save();

    await revokeAllUserRefreshTokens(String(user._id));

    res.json({
      success: true,
      data: { passwordReset: true },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/google/status', (_req, res) => {
  const configured = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  res.json({
    success: true,
    data: {
      configured,
      authUrl: configured ? '/api/auth/google' : null,
    },
  });
});

authRouter.get('/google', async (_req, res, next) => {
  try {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      throw new HttpError(
        503,
        'GOOGLE_OAUTH_NOT_CONFIGURED',
        'Google OAuth is not configured on this server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
      );
    }

    const state = crypto.randomBytes(16).toString('hex');
    const redis = getRedis();
    if (redis.status === 'wait') {
      await redis.connect();
    }
    await redis.set(`oauth:state:${state}`, '1', 'EX', 600);

    const params = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: env.GOOGLE_REDIRECT_URI,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      access_type: 'offline',
      prompt: 'consent',
    });

    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  } catch (err) {
    next(err);
  }
});

interface GoogleTokenResponse {
  access_token?: string;
}

interface GoogleUserInfo {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

authRouter.get('/google/callback', async (req, res, next) => {
  try {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      throw new HttpError(503, 'GOOGLE_OAUTH_NOT_CONFIGURED', 'Google OAuth is not configured.');
    }

    const code = typeof req.query['code'] === 'string' ? req.query['code'] : '';
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : '';
    if (!code || !state) {
      throw new HttpError(400, 'INVALID_OAUTH_CALLBACK', 'Missing OAuth code or state');
    }

    const redis = getRedis();
    if (redis.status === 'wait') {
      await redis.connect();
    }
    const validState = await redis.del(`oauth:state:${state}`);
    if (validState === 0) {
      throw new HttpError(400, 'INVALID_OAUTH_STATE', 'OAuth state is invalid or expired');
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: env.GOOGLE_REDIRECT_URI,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      throw new HttpError(
        502,
        'GOOGLE_OAUTH_EXCHANGE_FAILED',
        'Failed to exchange Google OAuth code',
      );
    }

    const tokenJson = (await tokenRes.json()) as GoogleTokenResponse;
    if (!tokenJson.access_token) {
      throw new HttpError(502, 'GOOGLE_OAUTH_EXCHANGE_FAILED', 'Missing Google access token');
    }

    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    if (!userInfoRes.ok) {
      throw new HttpError(502, 'GOOGLE_USERINFO_FAILED', 'Failed to fetch Google user profile');
    }

    const profile = (await userInfoRes.json()) as GoogleUserInfo;
    if (!profile.email || !profile.sub) {
      throw new HttpError(400, 'GOOGLE_PROFILE_INCOMPLETE', 'Google profile missing email or id');
    }

    let user = await UserModel.findOne({ email: profile.email.toLowerCase() });
    if (!user) {
      user = await UserModel.create({
        name: profile.name ?? profile.email.split('@')[0] ?? 'CodeLens User',
        email: profile.email.toLowerCase(),
        role: 'student',
        emailVerified: Boolean(profile.email_verified),
        googleId: profile.sub,
        avatarUrl: profile.picture,
        authProvider: 'google',
      });
    } else if (!user.googleId) {
      user.googleId = profile.sub;
      user.avatarUrl = user.avatarUrl ?? profile.picture;
      if (profile.email_verified) {
        user.emailVerified = true;
      }
      await user.save();
    }

    const accessToken = signAccessToken(String(user._id), user.role);
    const refreshToken = await issueRefreshToken(String(user._id));

    const fragment = new URLSearchParams({ accessToken, refreshToken }).toString();
    res.redirect(`${env.FRONTEND_URL}/oauth/callback#${fragment}`);
  } catch (err) {
    next(err);
  }
});
