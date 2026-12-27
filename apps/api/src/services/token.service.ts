import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@codelens/shared-types';
import { env } from '../config/env.js';
import { getRedis } from '../config/redis.js';

const BCRYPT_ROUNDS = 12;

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  type: 'refresh';
}

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export function hashOpaqueToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

function parseDurationToSeconds(spec: string, fallbackSeconds: number): number {
  const match = /^(\d+)([smhd])$/.exec(spec.trim());
  if (!match) return fallbackSeconds;
  const amount = Number(match[1]);
  const unit = match[2];
  if (unit === 's') return amount;
  if (unit === 'm') return amount * 60;
  if (unit === 'h') return amount * 3600;
  if (unit === 'd') return amount * 86400;
  return fallbackSeconds;
}

export function signAccessToken(userId: string, role: UserRole): string {
  const payload: AccessTokenPayload = { sub: userId, role, type: 'access' };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
  if (decoded.type !== 'access' || !decoded.sub) {
    throw new Error('Invalid access token');
  }
  return decoded;
}

function refreshKey(userId: string, jti: string): string {
  return `refresh:${userId}:${jti}`;
}

export async function issueRefreshToken(userId: string): Promise<string> {
  const jti = crypto.randomUUID();
  const payload: RefreshTokenPayload = { sub: userId, jti, type: 'refresh' };
  const token = jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });

  const ttlSeconds = parseDurationToSeconds(env.JWT_REFRESH_EXPIRES_IN, 7 * 86400);
  const redis = getRedis();
  if (redis.status === 'wait') {
    await redis.connect();
  }
  await redis.set(refreshKey(userId, jti), '1', 'EX', ttlSeconds);
  return token;
}

export async function verifyAndConsumeRefreshToken(token: string): Promise<{ userId: string }> {
  const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
  if (decoded.type !== 'refresh' || !decoded.sub || !decoded.jti) {
    throw new Error('Invalid refresh token');
  }

  const redis = getRedis();
  if (redis.status === 'wait') {
    await redis.connect();
  }
  const key = refreshKey(decoded.sub, decoded.jti);
  const exists = await redis.del(key);
  if (exists === 0) {
    throw new Error('Refresh token revoked or expired');
  }

  return { userId: decoded.sub };
}

export async function revokeRefreshToken(token: string): Promise<void> {
  try {
    const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
    if (decoded.sub && decoded.jti) {
      const redis = getRedis();
      if (redis.status === 'wait') {
        await redis.connect();
      }
      await redis.del(refreshKey(decoded.sub, decoded.jti));
    }
  } catch {
    // Ignore invalid/expired tokens during logout
  }
}

export async function revokeAllUserRefreshTokens(userId: string): Promise<void> {
  const redis = getRedis();
  if (redis.status === 'wait') {
    await redis.connect();
  }
  const keys = await redis.keys(`refresh:${userId}:*`);
  if (keys.length > 0) {
    await redis.del(...keys);
  }
}
