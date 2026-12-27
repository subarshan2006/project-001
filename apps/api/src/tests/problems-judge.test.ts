import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  ApiResponse,
  AuthTokens,
  ProblemDetailPublic,
  ProblemSummaryPublic,
  SubmissionPublic,
  UserPublic,
} from '@codelens/shared-types';
import { createApp } from '../app.js';
import { connectMongo, disconnectMongo } from '../config/db.js';
import { connectRedis, disconnectRedis } from '../config/redis.js';
import { ProblemModel } from '../models/Problem.js';
import { SubmissionModel } from '../models/Submission.js';
import { UserModel } from '../models/User.js';

describe('Sprint 13: Problem Bank, Diverse Challenge Modes & Online Judge', () => {
  const app = createApp();
  const testDbUri = 'mongodb://localhost:27017/codelens_test_sprint13';
  const tracerPort = 18086;
  let studentToken = '';
  let setterToken = '';
  let javaTracerProc: ChildProcess | null = null;

  beforeAll(async () => {
    process.env['JAVA_TRACER_URL'] = `http://localhost:${tracerPort}`;
    await connectMongo(testDbUri);
    await connectRedis();
    await UserModel.deleteMany({});
    await ProblemModel.deleteMany({});
    await SubmissionModel.deleteMany({});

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

    const regStudent = await request(app).post('/api/auth/register').send({
      name: 'Judge Student',
      email: 'judgestudent@codelens.test',
      password: 'Password123!',
    });
    studentToken = (regStudent.body as ApiResponse<{ tokens: AuthTokens }>).data!.tokens
      .accessToken;

    await request(app).post('/api/auth/register').send({
      name: 'Problem Setter',
      email: 'setter@codelens.test',
      password: 'Password123!',
    });
    await UserModel.updateOne(
      { email: 'setter@codelens.test' },
      { $set: { role: 'problem_setter', emailVerified: true } },
    );
    const loginSetter = await request(app).post('/api/auth/login').send({
      email: 'setter@codelens.test',
      password: 'Password123!',
    });
    setterToken = (loginSetter.body as ApiResponse<{ tokens: AuthTokens }>).data!.tokens
      .accessToken;
  }, 30000);

  afterAll(async () => {
    if (javaTracerProc) {
      javaTracerProc.kill('SIGTERM');
    }
    await ProblemModel.deleteMany({});
    await SubmissionModel.deleteMany({});
    await UserModel.deleteMany({});
    await disconnectRedis();
    await disconnectMongo();
  });

  it('seeds 50+ curated Java problems, filters cleanly, and never exposes hidden test cases', async () => {
    const listRes = await request(app)
      .get('/api/problems')
      .set('Authorization', `Bearer ${studentToken}`);

    expect(listRes.status).toBe(200);
    const listBody = (
      listRes.body as ApiResponse<{
        problems: ProblemSummaryPublic[];
        topics: string[];
        totalCount: number;
      }>
    ).data!;

    expect(listBody.totalCount).toBeGreaterThanOrEqual(50);
    expect(listBody.topics.length).toBeGreaterThanOrEqual(8);

    const detailRes = await request(app)
      .get('/api/problems/two-sum-indices')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(detailRes.status).toBe(200);
    const detailBody = (
      detailRes.body as ApiResponse<{ problem: ProblemDetailPublic & Record<string, unknown> }>
    ).data!.problem;
    expect(detailBody.visibleTestCases.length).toBeGreaterThanOrEqual(1);
    expect(detailBody['hiddenTestCases']).toBeUndefined();
    expect(detailBody['referenceSolution']).toBeUndefined();

    // Bookmark toggle
    const bmRes = await request(app)
      .post('/api/problems/two-sum-indices/bookmark')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(bmRes.status).toBe(200);
    expect((bmRes.body as ApiResponse<{ bookmarked: boolean }>).data!.bookmarked).toBe(true);
  });

  it('enforces problem setter RBAC on problem creation', async () => {
    const studentCreate = await request(app)
      .post('/api/problems')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        slug: 'unauthorized-prob',
        title: 'Nope',
        difficulty: 'easy',
        topics: ['Arrays'],
        description: 'Should be rejected for student role.',
        starterCode: 'public class Main {}',
        visibleTestCases: [{ id: 'v-1', name: 'Sample', stdin: '', expectedOutput: '1' }],
      });
    expect(studentCreate.status).toBe(403);

    const setterCreate = await request(app)
      .post('/api/problems')
      .set('Authorization', `Bearer ${setterToken}`)
      .send({
        slug: 'setter-sum-ab',
        title: 'Setter Sum A + B',
        difficulty: 'easy',
        topics: ['Recursion & Math'],
        description: 'Read two integers a and b and print a + b.',
        starterCode: 'public class Main { public static void main(String[] args) {} }',
        visibleTestCases: [{ id: 'v-1', name: 'Sample 1', stdin: '2 3\n', expectedOutput: '5' }],
        hiddenTestCases: [{ id: 'h-1', name: 'Hidden 1', stdin: '10 20\n', expectedOutput: '30' }],
      });
    expect(setterCreate.status).toBe(201);
  });

  it('judges Accepted, Wrong answer (masking hidden cases), Compilation error, and TLE', async () => {
    const acceptedRes = await request(app)
      .post('/api/problems/two-sum-indices/submit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        sourceCode: `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    int n = sc.nextInt();
    int[] a = new int[n];
    for (int i = 0; i < n; i++) a[i] = sc.nextInt();
    int target = sc.nextInt();
    Map<Integer, Integer> seen = new HashMap<>();
    for (int i = 0; i < n; i++) {
      int need = target - a[i];
      if (seen.containsKey(need)) { System.out.println(seen.get(need) + " " + i); return; }
      seen.put(a[i], i);
    }
  }
}`,
      });
    expect(acceptedRes.status).toBe(201);
    const accData = (
      acceptedRes.body as ApiResponse<{ submission: SubmissionPublic; streakCount: number }>
    ).data!;
    expect(accData.submission.verdict).toBe('Accepted');
    expect(accData.submission.passedCount).toBe(4);
    expect(accData.submission.totalCount).toBe(4);
    expect(accData.streakCount).toBe(1);

    // Ensure hidden cases stay masked
    const hiddenSummaries = accData.submission.testCaseSummaries.filter((s) => s.isHidden);
    expect(hiddenSummaries.length).toBe(2);
    for (const h of hiddenSummaries) {
      expect(h.expectedOutput).toBeUndefined();
      expect(h.stdout).toBeUndefined();
    }

    // Wrong answer
    const wrongRes = await request(app)
      .post('/api/problems/two-sum-indices/submit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        sourceCode: `public class Main { public static void main(String[] args) { System.out.println("0 0"); } }`,
      });
    expect(wrongRes.status).toBe(201);
    expect(
      (wrongRes.body as ApiResponse<{ submission: SubmissionPublic }>).data!.submission.verdict,
    ).toBe('Wrong answer');

    // Compilation error
    const ceRes = await request(app)
      .post('/api/problems/two-sum-indices/submit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        sourceCode: `public class Main { broken syntax`,
      });
    expect(ceRes.status).toBe(201);
    expect(
      (ceRes.body as ApiResponse<{ submission: SubmissionPublic }>).data!.submission.verdict,
    ).toBe('Compilation error');

    // TLE
    const tleRes = await request(app)
      .post('/api/problems/two-sum-indices/submit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        sourceCode: `public class Main { public static void main(String[] args) { while(true){} } }`,
      });
    expect(tleRes.status).toBe(201);
    expect(
      (tleRes.body as ApiResponse<{ submission: SubmissionPublic }>).data!.submission.verdict,
    ).toBe('Time limit exceeded');
  }, 20000);

  it('supports function_signature harness, reverse_coding, and predict_output judging modes', async () => {
    // Function signature mode
    const fnRes = await request(app)
      .post('/api/problems/fn-max-subarray/submit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        sourceCode: `class Solution {
  public int maxSubArray(int[] nums) {
    int best = nums[0], cur = nums[0];
    for (int i = 1; i < nums.length; i++) {
      cur = Math.max(nums[i], cur + nums[i]);
      best = Math.max(best, cur);
    }
    return best;
  }
}`,
      });
    expect(fnRes.status).toBe(201);
    expect(
      (fnRes.body as ApiResponse<{ submission: SubmissionPublic }>).data!.submission.verdict,
    ).toBe('Accepted');

    // Reverse coding mode
    const revRes = await request(app)
      .post('/api/problems/reverse-parity-transform/submit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        sourceCode: `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    long n = sc.nextLong();
    System.out.println(n % 2 == 0 ? n / 2 : n * 3 + 1);
  }
}`,
      });
    expect(revRes.status).toBe(201);
    expect(
      (revRes.body as ApiResponse<{ submission: SubmissionPublic }>).data!.submission.verdict,
    ).toBe('Accepted');

    // Predict output mode
    const predWrong = await request(app)
      .post('/api/problems/predict-loop-trace/submit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ predictedOutput: '999' });
    expect(predWrong.status).toBe(201);
    expect(
      (predWrong.body as ApiResponse<{ submission: SubmissionPublic }>).data!.submission.verdict,
    ).toBe('Wrong answer');

    const predRight = await request(app)
      .post('/api/problems/predict-loop-trace/submit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ predictedOutput: '14\n' });
    expect(predRight.status).toBe(201);
    expect(
      (predRight.body as ApiResponse<{ submission: SubmissionPublic }>).data!.submission.verdict,
    ).toBe('Accepted');

    // Verify user solvedProblems updated
    const meRes = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${studentToken}`);
    const user = (meRes.body as ApiResponse<{ user: UserPublic }>).data!.user;
    expect(user.solvedProblems).toContain('fn-max-subarray');
    expect(user.solvedProblems).toContain('predict-loop-trace');
  }, 15000);
});
