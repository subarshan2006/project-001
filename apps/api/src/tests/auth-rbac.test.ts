import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ApiResponse, AuthTokens, UserPublic } from '@codelens/shared-types';
import { createApp } from '../app.js';
import { connectMongo, disconnectMongo } from '../config/db.js';
import { connectRedis, disconnectRedis } from '../config/redis.js';
import { UserModel } from '../models/User.js';
import { hashPassword, revokeAllUserRefreshTokens } from '../services/token.service.js';

interface AuthPayload {
  user: UserPublic;
  tokens: AuthTokens;
  emailDispatch?: {
    delivered: boolean;
    mode: string;
    previewToken?: string;
  };
}

describe('Sprint 2: Authentication, Email Verification, Password Reset & RBAC', () => {
  const app = createApp();
  const testDbUri = 'mongodb://localhost:27017/codelens_test_sprint2';
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    await connectMongo(testDbUri);
    await connectRedis();
    await UserModel.deleteMany({});
  });

  afterAll(async () => {
    for (const id of createdUserIds) {
      await revokeAllUserRefreshTokens(id);
    }
    await UserModel.deleteMany({});
    await disconnectRedis();
    await disconnectMongo();
  });

  it('registers student, rejects unauthenticated requests, verifies email, rotates & revokes tokens, and persists profile', async () => {
    // 1. Protected route rejects unauthenticated access
    const unauthRes = await request(app).get('/api/users/me');
    expect(unauthRes.status).toBe(401);

    // 2. Register user (even if client attempts role escalation, server forces student)
    const registerRes = await request(app).post('/api/auth/register').send({
      name: 'Arjun Student',
      email: 'arjun@codelens.test',
      password: 'Password123!',
      role: 'admin',
    });

    expect(registerRes.status).toBe(201);
    const regBody = registerRes.body as ApiResponse<AuthPayload>;
    expect(regBody.success).toBe(true);
    expect(regBody.data?.user.role).toBe('student');
    expect(regBody.data?.user.emailVerified).toBe(false);

    const userId = regBody.data!.user.id;
    createdUserIds.push(userId);
    const verificationToken = regBody.data?.emailDispatch?.previewToken;
    expect(verificationToken).toBeTruthy();

    // 3. Verify email
    const verifyRes = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: verificationToken });
    expect(verifyRes.status).toBe(200);
    const verifyBody = verifyRes.body as ApiResponse<{ user: UserPublic }>;
    expect(verifyBody.data?.user.emailVerified).toBe(true);

    // 4. Refresh token rotation & replay protection
    const initialRefresh = regBody.data!.tokens.refreshToken;
    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: initialRefresh });
    expect(refreshRes.status).toBe(200);
    const rotatedTokens = (refreshRes.body as ApiResponse<AuthPayload>).data!.tokens;
    expect(rotatedTokens.refreshToken).not.toBe(initialRefresh);

    const replayRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: initialRefresh });
    expect(replayRes.status).toBe(401);

    // 5. Update profile and verify persistence across logout & login
    const patchRes = await request(app)
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${rotatedTokens.accessToken}`)
      .send({
        bio: 'Practicing Java & DSA',
        preferredLanguage: 'ta',
        themePreference: 'dark',
      });
    expect(patchRes.status).toBe(200);

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .send({ refreshToken: rotatedTokens.refreshToken });
    expect(logoutRes.status).toBe(200);

    const refreshAfterLogout = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: rotatedTokens.refreshToken });
    expect(refreshAfterLogout.status).toBe(401);

    // Login again and verify profile persisted
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'arjun@codelens.test',
      password: 'Password123!',
    });
    expect(loginRes.status).toBe(200);
    const loginData = (loginRes.body as ApiResponse<AuthPayload>).data!;
    expect(loginData.user.bio).toBe('Practicing Java & DSA');
    expect(loginData.user.preferredLanguage).toBe('ta');
    expect(loginData.user.themePreference).toBe('dark');
    expect(loginData.user.emailVerified).toBe(true);
  });

  it('supports forgot/reset password and revokes existing refresh tokens', async () => {
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'arjun@codelens.test',
      password: 'Password123!',
    });
    const oldRefresh = (loginRes.body as ApiResponse<AuthPayload>).data!.tokens.refreshToken;

    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'arjun@codelens.test' });
    expect(forgotRes.status).toBe(200);
    const resetToken = (
      forgotRes.body as ApiResponse<{ emailDispatch?: { previewToken?: string } }>
    ).data?.emailDispatch?.previewToken;
    expect(resetToken).toBeTruthy();

    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: resetToken,
      password: 'NewSecurePassword456!',
    });
    expect(resetRes.status).toBe(200);

    // Prior refresh token must now be revoked
    const oldRefreshRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: oldRefresh });
    expect(oldRefreshRes.status).toBe(401);

    // Old password rejected, new password succeeds
    const wrongLogin = await request(app).post('/api/auth/login').send({
      email: 'arjun@codelens.test',
      password: 'Password123!',
    });
    expect(wrongLogin.status).toBe(401);

    const okLogin = await request(app).post('/api/auth/login').send({
      email: 'arjun@codelens.test',
      password: 'NewSecurePassword456!',
    });
    expect(okLogin.status).toBe(200);
  });

  it('enforces server-side RBAC across student, educator, and admin roles', async () => {
    const studentLogin = await request(app).post('/api/auth/login').send({
      email: 'arjun@codelens.test',
      password: 'NewSecurePassword456!',
    });
    const studentData = (studentLogin.body as ApiResponse<AuthPayload>).data!;
    const studentToken = studentData.tokens.accessToken;

    // Student blocked from admin and educator endpoints
    const studentAdminRes = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(studentAdminRes.status).toBe(403);

    const studentEduRes = await request(app)
      .get('/api/roles/educator/overview')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(studentEduRes.status).toBe(403);

    // Seed an admin user directly in MongoDB to test admin promotion flow
    const adminUser = await UserModel.create({
      name: 'Platform Admin',
      email: 'admin@codelens.test',
      passwordHash: await hashPassword('AdminPass789!'),
      role: 'admin',
      emailVerified: true,
      authProvider: 'local',
    });
    createdUserIds.push(String(adminUser._id));

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@codelens.test',
      password: 'AdminPass789!',
    });
    expect(adminLogin.status).toBe(200);
    const adminToken = (adminLogin.body as ApiResponse<AuthPayload>).data!.tokens.accessToken;

    // Admin lists users and promotes student to educator
    const listRes = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);

    const promoteRes = await request(app)
      .patch(`/api/admin/users/${studentData.user.id}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'educator' });
    expect(promoteRes.status).toBe(200);
    expect((promoteRes.body as ApiResponse<{ user: UserPublic }>).data?.user.role).toBe('educator');

    // Promoted educator can access educator endpoint, still blocked from admin
    const eduRes = await request(app)
      .get('/api/roles/educator/overview')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(eduRes.status).toBe(200);

    const stillBlockedAdmin = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(stillBlockedAdmin.status).toBe(403);
  });

  it('reports Google OAuth configuration status honestly', async () => {
    const statusRes = await request(app).get('/api/auth/google/status');
    expect(statusRes.status).toBe(200);
    expect((statusRes.body as ApiResponse<{ configured: boolean }>).data?.configured).toBe(false);

    const oauthRes = await request(app).get('/api/auth/google');
    expect(oauthRes.status).toBe(503);
  });
});
