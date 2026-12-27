import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ApiResponse, AuthTokens, UserPublic } from '@codelens/shared-types';
import { createApp } from '../app.js';
import { connectMongo, disconnectMongo } from '../config/db.js';
import { connectRedis, disconnectRedis } from '../config/redis.js';
import { UserModel } from '../models/User.js';
import { WorkspaceDraftModel } from '../models/WorkspaceDraft.js';
import { revokeAllUserRefreshTokens } from '../services/token.service.js';

interface DraftPayload {
  draft: {
    draftKey: string;
    problemId: string;
    language: 'java';
    code: string;
    stdin: string;
    editorSettings: {
      fontSize: number;
      tabSize: number;
      wordWrap: 'on' | 'off';
      minimap: boolean;
    };
  };
}

describe('Sprint 3: Workspace draft persistence & preferences', () => {
  const app = createApp();
  const testDbUri = 'mongodb://localhost:27017/codelens_test_sprint3';
  let userId = '';
  let accessToken = '';

  beforeAll(async () => {
    await connectMongo(testDbUri);
    await connectRedis();
    await UserModel.deleteMany({});
    await WorkspaceDraftModel.deleteMany({});

    const res = await request(app).post('/api/auth/register').send({
      name: 'Workspace Tester',
      email: 'workspace@codelens.test',
      password: 'Password123!',
    });
    const body = res.body as ApiResponse<{ user: UserPublic; tokens: AuthTokens }>;
    userId = body.data!.user.id;
    accessToken = body.data!.tokens.accessToken;
  });

  afterAll(async () => {
    if (userId) {
      await revokeAllUserRefreshTokens(userId);
    }
    await WorkspaceDraftModel.deleteMany({});
    await UserModel.deleteMany({});
    await disconnectRedis();
    await disconnectMongo();
  });

  it('rejects unauthenticated workspace draft access', async () => {
    const res = await request(app).get('/api/workspace/draft');
    expect(res.status).toBe(401);
  });

  it('returns default starter draft and persists saved code, stdin, and editor preferences', async () => {
    const initial = await request(app)
      .get('/api/workspace/draft')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(initial.status).toBe(200);
    const initialBody = initial.body as ApiResponse<DraftPayload>;
    expect(initialBody.data?.draft.code).toContain('public class Main');

    const saveRes = await request(app)
      .put('/api/workspace/draft')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        draftKey: 'default',
        problemId: 'triangle',
        language: 'java',
        code: 'public class Main { public static void main(String[] a){ System.out.println(42); } }',
        stdin: '10\n',
        customTestCases: [{ id: 'tc1', name: 'Test 1', stdin: '10\n', expectedOutput: '42' }],
        editorSettings: {
          fontSize: 16,
          tabSize: 2,
          wordWrap: 'on',
          minimap: true,
        },
      });
    expect(saveRes.status).toBe(200);

    const reloaded = await request(app)
      .get('/api/workspace/draft')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(reloaded.status).toBe(200);
    const reloadedBody = reloaded.body as ApiResponse<DraftPayload>;
    expect(reloadedBody.data?.draft.problemId).toBe('triangle');
    expect(reloadedBody.data?.draft.code).toContain('println(42)');
    expect(reloadedBody.data?.draft.stdin).toBe('10\n');
    expect(reloadedBody.data?.draft.editorSettings.fontSize).toBe(16);
    expect(reloadedBody.data?.draft.editorSettings.wordWrap).toBe('on');
    expect(reloadedBody.data?.draft.editorSettings.minimap).toBe(true);
  });
});
