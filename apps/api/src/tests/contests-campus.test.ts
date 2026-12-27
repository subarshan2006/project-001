import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  ApiResponse,
  AuthTokens,
  BattlePublic,
  ContestLeaderboardEntry,
  ContestPublic,
  PlagiarismReportPublic,
  SubmissionPublic,
} from '@codelens/shared-types';
import { createApp } from '../app.js';
import { connectMongo, disconnectMongo } from '../config/db.js';
import { connectRedis, disconnectRedis } from '../config/redis.js';
import { AssignmentModel } from '../models/Assignment.js';
import { BattleModel } from '../models/Battle.js';
import { CommunityModel } from '../models/Community.js';
import { ContestModel } from '../models/Contest.js';
import { PlagiarismReportModel } from '../models/PlagiarismReport.js';
import { ProblemModel } from '../models/Problem.js';
import { SubmissionModel } from '../models/Submission.js';
import { UserModel } from '../models/User.js';

describe('Sprint 15: Contests, 1v1 Battles, Campus Ecosystem & Plagiarism Appeals', () => {
  const app = createApp();
  const testDbUri = 'mongodb://localhost:27017/codelens_test_sprint15';
  const tracerPort = 18088;
  let studentAToken = '';
  let studentBToken = '';
  let educatorToken = '';
  let moderatorToken = '';
  let javaTracerProc: ChildProcess | null = null;

  beforeAll(async () => {
    process.env['JAVA_TRACER_URL'] = `http://localhost:${tracerPort}`;
    await connectMongo(testDbUri);
    await connectRedis();
    await Promise.all([
      UserModel.deleteMany({}),
      ContestModel.deleteMany({}),
      BattleModel.deleteMany({}),
      CommunityModel.deleteMany({}),
      AssignmentModel.deleteMany({}),
      PlagiarismReportModel.deleteMany({}),
      ProblemModel.deleteMany({}),
      SubmissionModel.deleteMany({}),
    ]);

    const jarPath = path.resolve(
      process.cwd(),
      '../../services/java-tracer/target/java-tracer-0.1.0.jar',
    );
    javaTracerProc = spawn('/opt/homebrew/opt/openjdk/bin/java', ['-jar', jarPath], {
      env: { ...process.env, JAVA_TRACER_PORT: String(tracerPort) },
    });

    for (let i = 0; i < 40; i++) {
      try {
        const res = await fetch(`http://localhost:${tracerPort}/health`);
        if (res.ok) break;
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 150));
    }

    const rA = await request(app).post('/api/auth/register').send({
      name: 'Alice Contest',
      email: 'alice15@codelens.test',
      password: 'Password123!',
    });
    studentAToken = (rA.body as ApiResponse<{ tokens: AuthTokens }>).data!.tokens.accessToken;

    const rB = await request(app).post('/api/auth/register').send({
      name: 'Bob Contest',
      email: 'bob15@codelens.test',
      password: 'Password123!',
    });
    studentBToken = (rB.body as ApiResponse<{ tokens: AuthTokens }>).data!.tokens.accessToken;

    await request(app).post('/api/auth/register').send({
      name: 'Prof Educator',
      email: 'prof15@codelens.test',
      password: 'Password123!',
    });
    await UserModel.updateOne(
      { email: 'prof15@codelens.test' },
      { $set: { role: 'educator', emailVerified: true } },
    );
    const lEdu = await request(app).post('/api/auth/login').send({
      email: 'prof15@codelens.test',
      password: 'Password123!',
    });
    educatorToken = (lEdu.body as ApiResponse<{ tokens: AuthTokens }>).data!.tokens.accessToken;

    await request(app).post('/api/auth/register').send({
      name: 'Mod Reviewer',
      email: 'mod15@codelens.test',
      password: 'Password123!',
    });
    await UserModel.updateOne(
      { email: 'mod15@codelens.test' },
      { $set: { role: 'moderator', emailVerified: true } },
    );
    const lMod = await request(app).post('/api/auth/login').send({
      email: 'mod15@codelens.test',
      password: 'Password123!',
    });
    moderatorToken = (lMod.body as ApiResponse<{ tokens: AuthTokens }>).data!.tokens.accessToken;
  }, 30000);

  afterAll(async () => {
    if (javaTracerProc) javaTracerProc.kill('SIGTERM');
    await Promise.all([
      UserModel.deleteMany({}),
      ContestModel.deleteMany({}),
      BattleModel.deleteMany({}),
      CommunityModel.deleteMany({}),
      AssignmentModel.deleteMany({}),
      PlagiarismReportModel.deleteMany({}),
      ProblemModel.deleteMany({}),
      SubmissionModel.deleteMany({}),
    ]);
    await disconnectRedis();
    await disconnectMongo();
  });

  it('enforces server contest deadlines, blocks AI mentor in no-mentor contests, and scores leaderboard deterministically', async () => {
    const now = Date.now();
    // 1. Live contest with AI mentor disabled
    const liveRes = await request(app)
      .post('/api/contests')
      .set('Authorization', `Bearer ${educatorToken}`)
      .send({
        slug: 'weekly-check-15',
        title: 'Weekly Ranked Check #15',
        type: 'weekly',
        startTime: new Date(now - 120_000).toISOString(),
        endTime: new Date(now + 3600_000).toISOString(),
        problemSlugs: ['predict-loop-trace', 'two-sum-indices'],
        allowAiMentor: false,
      });
    expect(liveRes.status).toBe(201);
    const liveContest = (liveRes.body as ApiResponse<{ contest: ContestPublic }>).data!.contest;

    await request(app)
      .post(`/api/contests/${liveContest.id}/register`)
      .set('Authorization', `Bearer ${studentAToken}`);

    // AI Mentor blocked during allowAiMentor: false contest
    const mentorBlocked = await request(app)
      .post('/api/mentor/hint')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({
        sourceCode: 'public class Main {}',
        hintLevel: 1,
        language: 'en',
        contestId: liveContest.id,
      });
    expect(mentorBlocked.status).toBe(403);

    // Submit accepted predict_output solution inside contest
    const subRes = await request(app)
      .post(`/api/contests/${liveContest.id}/submit`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ problemSlug: 'predict-loop-trace', predictedOutput: '14' });
    expect(subRes.status).toBe(201);
    expect(
      (subRes.body as ApiResponse<{ submission: SubmissionPublic }>).data!.submission.verdict,
    ).toBe('Accepted');

    const lbRes = await request(app)
      .get(`/api/contests/${liveContest.id}/leaderboard`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(lbRes.status).toBe(200);
    const lb = (lbRes.body as ApiResponse<{ leaderboard: ContestLeaderboardEntry[] }>).data!
      .leaderboard;
    expect(lb[0]!.solvedCount).toBe(1);
    expect(lb[0]!.userName).toBe('Alice Contest');

    // 2. Expired contest rejected by server time
    const pastRes = await request(app)
      .post('/api/contests')
      .set('Authorization', `Bearer ${educatorToken}`)
      .send({
        slug: 'expired-contest-15',
        title: 'Closed Round',
        type: 'private',
        startTime: new Date(now - 7200_000).toISOString(),
        endTime: new Date(now - 60_000).toISOString(),
        problemSlugs: ['predict-loop-trace'],
        allowAiMentor: false,
      });
    expect(pastRes.status).toBe(201);
    const pastId = (pastRes.body as ApiResponse<{ contest: ContestPublic }>).data!.contest.id;

    const lateSubmit = await request(app)
      .post(`/api/contests/${pastId}/submit`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ problemSlug: 'predict-loop-trace', predictedOutput: '14' });
    expect(lateSubmit.status).toBe(403);
  });

  it('supports 1v1 Battles and Educator classroom assignments RBAC', async () => {
    const createBattle = await request(app)
      .post('/api/contests/battles')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ problemSlug: 'predict-loop-trace' });
    expect(createBattle.status).toBe(201);
    const battleId = (createBattle.body as ApiResponse<{ battle: BattlePublic }>).data!.battle.id;

    const joinBattle = await request(app)
      .post(`/api/contests/battles/${battleId}/join`)
      .set('Authorization', `Bearer ${studentBToken}`);
    expect(joinBattle.status).toBe(200);
    expect((joinBattle.body as ApiResponse<{ battle: BattlePublic }>).data!.battle.status).toBe(
      'active',
    );

    // Communities + Assignment RBAC
    const commRes = await request(app)
      .get('/api/campus/communities')
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(commRes.status).toBe(200);
    const communityId = (commRes.body as ApiResponse<{ communities: Array<{ id: string }> }>).data!
      .communities[0]!.id;

    const studentAssign = await request(app)
      .post('/api/campus/assignments')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({
        title: 'Unauthorized Lab',
        communityId,
        problemSlugs: ['two-sum-indices'],
        dueDate: new Date(Date.now() + 86_400_000).toISOString(),
      });
    expect(studentAssign.status).toBe(403);

    const eduAssign = await request(app)
      .post('/api/campus/assignments')
      .set('Authorization', `Bearer ${educatorToken}`)
      .send({
        title: 'Data Structures Lab 1',
        communityId,
        problemSlugs: ['two-sum-indices'],
        dueDate: new Date(Date.now() + 86_400_000).toISOString(),
      });
    expect(eduAssign.status).toBe(201);
  });

  it('flags identical code pairs as pending_review (never auto-guilt), allows student appeals, and supports moderator adjudication', async () => {
    const sharedCode = `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    int[] a = new int[n];
    for (int i = 0; i < n; i++) a[i] = sc.nextInt();
    int target = sc.nextInt();
    for (int i = 0; i < n; i++) {
      for (int j = i + 1; j < n; j++) {
        if (a[i] + a[j] == target) { System.out.println(i + " " + j); return; }
      }
    }
  }
}`;

    await request(app)
      .post('/api/problems/two-sum-indices/submit')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ sourceCode: sharedCode });

    await request(app)
      .post('/api/problems/two-sum-indices/submit')
      .set('Authorization', `Bearer ${studentBToken}`)
      .send({ sourceCode: sharedCode });

    const scanRes = await request(app)
      .post('/api/campus/plagiarism/scan')
      .set('Authorization', `Bearer ${moderatorToken}`)
      .send({ problemSlug: 'two-sum-indices' });
    expect(scanRes.status).toBe(201);
    const flagged = (scanRes.body as ApiResponse<{ flaggedReports: PlagiarismReportPublic[] }>)
      .data!.flaggedReports;
    expect(flagged.length).toBeGreaterThanOrEqual(1);
    expect(flagged[0]!.status).toBe('pending_review');
    expect(flagged[0]!.similarityScore).toBeGreaterThanOrEqual(0.95);

    const appealRes = await request(app)
      .post(`/api/campus/reports/${flagged[0]!.id}/appeal`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ appealNote: 'We both followed the standard nested-loop textbook template.' });
    expect(appealRes.status).toBe(200);
    expect(
      (appealRes.body as ApiResponse<{ report: PlagiarismReportPublic }>).data!.report.appealNote,
    ).toContain('textbook');

    const reviewRes = await request(app)
      .patch(`/api/campus/reports/${flagged[0]!.id}/review`)
      .set('Authorization', `Bearer ${moderatorToken}`)
      .send({ status: 'cleared', reviewerNote: 'Short standard textbook snippet cleared.' });
    expect(reviewRes.status).toBe(200);
    expect(
      (reviewRes.body as ApiResponse<{ report: PlagiarismReportPublic }>).data!.report.status,
    ).toBe('cleared');
  }, 15000);
});
