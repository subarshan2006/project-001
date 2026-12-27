import type {
  ComparatorPolicy,
  CompileDiagnostic,
  ExecutionStatus,
  JudgeVerdict,
  SubmissionTestCaseSummary,
} from '@codelens/shared-types';
import { getJavaTracerUrl } from '../config/env.js';
import { ensureProblemBankSeeded } from '../data/seedProblems.js';
import { HttpError } from '../middleware/errorHandler.js';
import type { ProblemDocument } from '../models/Problem.js';
import { ProblemModel } from '../models/Problem.js';
import { SubmissionModel, type SubmissionDocument } from '../models/Submission.js';
import { UserModel } from '../models/User.js';

interface TracerTestCaseResult {
  id: string;
  name: string;
  passed: boolean;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  status: ExecutionStatus;
}

interface TracerCompileRunResponse {
  executionId: string;
  status: ExecutionStatus;
  compileDiagnostics: CompileDiagnostic[];
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number | null;
  testCaseResults: TracerTestCaseResult[];
  errorMessage?: string;
}

export function normalizeOutput(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

export function sanitizeJudgeText(raw: string): string {
  const ansiPattern = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*[A-Za-z]`, 'g');
  const noAnsi = raw.replace(ansiPattern, '');
  let out = '';
  for (let i = 0; i < noAnsi.length; i++) {
    const code = noAnsi.charCodeAt(i);
    if (code === 9 || code === 10 || code === 13 || code >= 32) {
      out += noAnsi[i];
    }
  }
  return out;
}

/** EC-12-02: Problem-pinned output comparator supporting exact, whitespace-normalized, pattern spaces, and numeric tolerance. */
export function compareExpectedOutput(
  actual: string,
  expected: string,
  policy: ComparatorPolicy = 'token_whitespace',
  tolerance = 1e-6,
): boolean {
  const normActual = actual.replace(/\r\n/g, '\n');
  const normExpected = expected.replace(/\r\n/g, '\n');

  if (policy === 'exact') {
    return normActual === normExpected;
  }
  if (policy === 'pattern_strict_spaces') {
    // Preserve leading/trailing spaces on every line; only normalize line-ending trimming at final newline
    return normActual.replace(/\n+$/, '') === normExpected.replace(/\n+$/, '');
  }
  if (policy === 'numeric_tolerance') {
    const actTokens = normActual.trim().split(/\s+/).filter(Boolean);
    const expTokens = normExpected.trim().split(/\s+/).filter(Boolean);
    if (actTokens.length !== expTokens.length) return false;
    return actTokens.every((t, idx) => {
      const aNum = Number(t);
      const eNum = Number(expTokens[idx]!);
      if (Number.isFinite(aNum) && Number.isFinite(eNum)) {
        return Math.abs(aNum - eNum) <= tolerance;
      }
      return t === expTokens[idx];
    });
  }
  return normalizeOutput(normActual) === normalizeOutput(normExpected);
}

export interface AssembledHarnessSource {
  source: string;
  studentStartLine: number;
  studentEndLine: number;
  firstStudentBodyLine: number;
}

export function composeHarnessSource(harness: string, userCode: string): AssembledHarnessSource {
  const importLines = new Set<string>();
  const bodyLines: string[] = [];

  for (const rawLine of harness.split('\n')) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('import ')) {
      importLines.add(trimmed);
    } else {
      bodyLines.push(rawLine);
    }
  }

  let firstStudentBodyLine = 1;
  let lineNum = 0;
  const studentBodyLines: string[] = [];
  for (const rawLine of userCode.split('\n')) {
    lineNum++;
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('import ')) {
      importLines.add(trimmed);
      if (studentBodyLines.length === 0) {
        firstStudentBodyLine = lineNum + 1;
      }
    } else {
      studentBodyLines.push(rawLine);
    }
  }

  const headerPrefix = importLines.size > 0 ? `${Array.from(importLines).join('\n')}\n\n` : '';
  const assembledBody = bodyLines
    .join('\n')
    .replace('// SOLUTION_CODE', studentBodyLines.join('\n'));
  const fullSource = `${headerPrefix}${assembledBody}`;

  const markerIdx = fullSource.indexOf(studentBodyLines.join('\n'));
  const studentStartLine = markerIdx >= 0 ? fullSource.slice(0, markerIdx).split('\n').length : 1;
  const studentEndLine = studentStartLine + Math.max(0, studentBodyLines.length - 1);

  return {
    source: fullSource,
    studentStartLine,
    studentEndLine,
    firstStudentBodyLine,
  };
}

export function mapHarnessDiagnostics(
  diagnostics: CompileDiagnostic[],
  harnessInfo?: AssembledHarnessSource,
): CompileDiagnostic[] {
  if (!harnessInfo) return diagnostics;
  return diagnostics.map((d) => {
    if (d.line >= harnessInfo.studentStartLine && d.line <= harnessInfo.studentEndLine) {
      return {
        ...d,
        line: d.line - harnessInfo.studentStartLine + harnessInfo.firstStudentBodyLine,
      };
    }
    return {
      ...d,
      file: 'configuration_error:platform_wrapper',
      message: `[configuration_error] Platform wrapper diagnostic (line ${d.line}): ${d.message}`,
    };
  });
}

async function updateStreakOnAccept(userId: string, slug: string): Promise<void> {
  const user = await UserModel.findById(userId);
  if (!user) return;

  if (!user.solvedProblems.includes(slug)) {
    user.solvedProblems.push(slug);
  }

  const today = new Date().toISOString().slice(0, 10);
  if (user.lastSolvedDate !== today) {
    if (user.lastSolvedDate) {
      const prev = new Date(`${user.lastSolvedDate}T00:00:00Z`).getTime();
      const cur = new Date(`${today}T00:00:00Z`).getTime();
      const diffDays = Math.round((cur - prev) / 86_400_000);
      user.streakCount = diffDays === 1 ? user.streakCount + 1 : 1;
    } else {
      user.streakCount = 1;
    }
    user.lastSolvedDate = today;
  }

  await user.save();
}

export interface JudgeInput {
  userId: string;
  problemSlug: string;
  sourceCode?: string;
  predictedOutput?: string;
  contestId?: string;
  existingSubmissionId?: string;
}

export async function judgeProblemSubmission(input: JudgeInput): Promise<SubmissionDocument> {
  await ensureProblemBankSeeded();
  const problem = (await ProblemModel.findOne({ slug: input.problemSlug }).select(
    '+hiddenTestCases +functionHarness',
  )) as ProblemDocument | null;

  if (!problem) {
    throw new HttpError(404, 'PROBLEM_NOT_FOUND', `Problem '${input.problemSlug}' was not found`);
  }

  let submission: SubmissionDocument;

  if (problem.challengeType === 'predict_output') {
    const answer = input.predictedOutput ?? input.sourceCode ?? '';
    const expected = problem.visibleTestCases[0]?.expectedOutput ?? '';
    const passed = normalizeOutput(answer) === normalizeOutput(expected);
    const verdict: JudgeVerdict = passed ? 'Accepted' : 'Wrong answer';

    submission = await SubmissionModel.create({
      userId: input.userId,
      problemId: problem._id,
      problemSlug: problem.slug,
      contestId: input.contestId,
      judgeType: 'predict_output',
      sourceCode: answer,
      verdict,
      passedCount: passed ? 1 : 0,
      totalCount: 1,
      runtimeMs: 0,
      compileDiagnostics: [],
      stderr: '',
      testCaseSummaries: [
        {
          caseNumber: 1,
          name: 'Predicted Stdout',
          isHidden: false,
          passed,
          status: 'completed',
          durationMs: 0,
          stdout: answer,
          expectedOutput: expected,
        },
      ],
    });
  } else {
    const rawCode = input.sourceCode ?? '';
    if (!rawCode.trim()) {
      throw new HttpError(400, 'EMPTY_SOURCE', 'Source code is required for judging');
    }

    const harnessInfo =
      problem.challengeType === 'function_signature' && problem.functionHarness
        ? composeHarnessSource(problem.functionHarness, rawCode)
        : undefined;
    const compiledSource = harnessInfo ? harnessInfo.source : rawCode;

    const allCases = [
      ...problem.visibleTestCases.map((tc) => ({
        id: tc.id,
        name: tc.name,
        stdin: tc.stdin,
        expectedOutput: tc.expectedOutput,
        isHidden: false,
      })),
      ...problem.hiddenTestCases.map((tc) => ({
        id: tc.id,
        name: tc.name,
        stdin: tc.stdin,
        expectedOutput: tc.expectedOutput,
        isHidden: true,
      })),
    ];

    let tracerRes: Response;
    try {
      tracerRes = await fetch(`${getJavaTracerUrl()}/compile-run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          executionId: `judge-${problem.slug}-${Date.now()}`,
          sourceCode: compiledSource,
          stdin: allCases[0]?.stdin ?? '',
          testCases: allCases.map((tc) => ({
            id: tc.id,
            name: tc.name,
            stdin: tc.stdin,
            expectedOutput: tc.expectedOutput,
          })),
          timeoutMs: problem.timeLimitMs,
          maxMemoryMb: problem.memoryLimitMb,
        }),
      });
    } catch {
      // EC-12-04: Infrastructure unavailability records non-penalizing needs_rejudge attempt
      if (input.existingSubmissionId) {
        throw new HttpError(502, 'JUDGE_UNAVAILABLE', 'Java execution judge service unavailable');
      }
      const needsRejudgeDoc = await SubmissionModel.create({
        userId: input.userId,
        problemId: problem._id,
        problemSlug: problem.slug,
        contestId: input.contestId,
        judgeType: 'standard',
        sourceCode: rawCode,
        verdict: 'needs_rejudge',
        passedCount: 0,
        totalCount: allCases.length,
        runtimeMs: 0,
        compileDiagnostics: [],
        stderr: 'Judge worker unavailable; marked needs_rejudge without penalty.',
        testCaseSummaries: [],
      });
      return needsRejudgeDoc;
    }

    if (!tracerRes.ok) {
      throw new HttpError(502, 'JUDGE_FAILED', 'Java judge execution failed');
    }

    const result = (await tracerRes.json()) as TracerCompileRunResponse;
    const caseMetaById = new Map(allCases.map((tc, i) => [tc.id, { ...tc, index: i + 1 }]));
    const policy = problem.comparatorPolicy ?? 'token_whitespace';
    const tolerance = problem.numericTolerance ?? 1e-6;

    const summaries: SubmissionTestCaseSummary[] = (result.testCaseResults ?? []).map((r, idx) => {
      const meta = caseMetaById.get(r.id);
      const isHidden = meta?.isHidden ?? false;
      const sanitizedOut = sanitizeJudgeText(r.stdout ?? '');
      const passedByPolicy =
        r.status === 'completed' &&
        meta !== undefined &&
        compareExpectedOutput(sanitizedOut, meta.expectedOutput, policy, tolerance);
      return {
        caseNumber: meta?.index ?? idx + 1,
        name: isHidden ? `Hidden Case #${idx + 1}` : r.name,
        isHidden,
        passed: passedByPolicy,
        status: r.status,
        durationMs: r.durationMs,
        stdout: isHidden ? undefined : sanitizedOut,
        expectedOutput: isHidden ? undefined : meta?.expectedOutput,
      };
    });

    const totalCount = allCases.length;
    const passedCount = summaries.filter((s) => s.passed).length;
    const maxCaseDuration = summaries.reduce((acc, s) => Math.max(acc, s.durationMs), 0);

    const mappedDiagnostics = mapHarnessDiagnostics(result.compileDiagnostics ?? [], harnessInfo);
    let verdict: JudgeVerdict = 'Wrong answer';
    if (result.status === 'compile_error') {
      verdict = 'Compilation error';
    } else if (result.status === 'timeout' || summaries.some((s) => s.status === 'timeout')) {
      verdict = 'Time limit exceeded';
    } else if (
      result.status === 'memory_limit' ||
      summaries.some((s) => s.status === 'memory_limit')
    ) {
      verdict = 'Memory limit exceeded';
    } else if (
      result.status === 'runtime_error' ||
      result.status === 'output_limit' ||
      result.status === 'failed' ||
      summaries.some((s) => s.status === 'runtime_error' || s.status === 'failed')
    ) {
      verdict = 'Runtime error';
    } else if (passedCount === totalCount && totalCount > 0) {
      verdict = 'Accepted';
    }

    const payloadFields = {
      userId: input.userId,
      problemId: problem._id,
      problemSlug: problem.slug,
      contestId: input.contestId,
      judgeType: 'standard' as const,
      sourceCode: rawCode,
      verdict,
      passedCount,
      totalCount,
      runtimeMs: result.durationMs ?? maxCaseDuration,
      compileDiagnostics: mappedDiagnostics,
      stderr: sanitizeJudgeText(result.stderr ?? result.errorMessage ?? ''),
      testCaseSummaries: summaries,
    };

    if (input.existingSubmissionId) {
      const updated = await SubmissionModel.findByIdAndUpdate(
        input.existingSubmissionId,
        { $set: payloadFields },
        { new: true },
      );
      if (!updated) {
        throw new HttpError(404, 'SUBMISSION_NOT_FOUND', 'Submission not found for rejudge');
      }
      submission = updated;
    } else {
      submission = await SubmissionModel.create(payloadFields);
    }
  }

  if (submission.verdict !== 'needs_rejudge') {
    await ProblemModel.updateOne(
      { _id: problem._id },
      {
        $inc: {
          submissionCount: 1,
          acceptanceCount: submission.verdict === 'Accepted' ? 1 : 0,
        },
      },
    );
  }

  if (submission.verdict === 'Accepted') {
    await updateStreakOnAccept(input.userId, problem.slug);
  }

  return submission;
}

export async function rejudgeSubmissionById(submissionId: string): Promise<SubmissionDocument> {
  const existing = await SubmissionModel.findById(submissionId);
  if (!existing) {
    throw new HttpError(404, 'SUBMISSION_NOT_FOUND', 'Submission not found');
  }
  return judgeProblemSubmission({
    userId: String(existing.userId),
    problemSlug: existing.problemSlug,
    sourceCode: existing.sourceCode,
    predictedOutput: existing.judgeType === 'predict_output' ? existing.sourceCode : undefined,
    contestId: existing.contestId,
    existingSubmissionId: String(existing._id),
  });
}
