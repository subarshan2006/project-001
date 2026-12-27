import mongoose from 'mongoose';
import type {
  LearningTopicProgress,
  MentorHintLevel,
  MentorHintResponse,
  MentorProgressResponse,
  RoadmapStage,
} from '@codelens/shared-types';
import { ExecutionTraceDocumentSchema } from '@codelens/trace-schema';
import { ensureProblemBankSeeded } from '../data/seedProblems.js';
import { HttpError } from '../middleware/errorHandler.js';
import { ExecutionModel } from '../models/Execution.js';
import { ProblemModel } from '../models/Problem.js';
import { SubmissionModel } from '../models/Submission.js';
import { UserModel } from '../models/User.js';

const LEVEL_LABELS_EN: Record<MentorHintLevel, string> = {
  1: 'Level 1 · Conceptual Hint',
  2: 'Level 2 · Relevant Code Location',
  3: 'Level 3 · Execution-Based Explanation',
  4: 'Level 4 · Pseudocode Guidance',
  5: 'Level 5 · Full Solution Explanation',
};

const LEVEL_LABELS_TA: Record<MentorHintLevel, string> = {
  1: 'நிலை 1 · அடிப்படை கருத்து குறிப்பு',
  2: 'நிலை 2 · சம்பந்தப்பட்ட குறியீடு இடம்',
  3: 'நிலை 3 · இயக்க நிலை விளக்கம்',
  4: 'நிலை 4 · போலி-குறியீடு வழிகாட்டி',
  5: 'நிலை 5 · முழு தீர்வு விளக்கம்',
};

function estimateStaticComplexity(sourceCode: string): {
  complexity: string;
  bottleneck: string;
} {
  const lines = sourceCode.split('\n');
  let maxLoopDepth = 0;
  let currentDepth = 0;
  const depthStack: number[] = [];

  for (const raw of lines) {
    const line = raw.trim();
    const isLoop = /\b(for|while)\s*\(/.test(line);
    if (isLoop) {
      currentDepth += 1;
      maxLoopDepth = Math.max(maxLoopDepth, currentDepth);
    }
    const opens = (line.match(/\{/g) ?? []).length;
    const closes = (line.match(/\}/g) ?? []).length;
    for (let i = 0; i < opens; i++) {
      depthStack.push(isLoop && i === 0 ? 1 : 0);
    }
    for (let i = 0; i < closes; i++) {
      const popped = depthStack.pop() ?? 0;
      currentDepth = Math.max(0, currentDepth - popped);
    }
  }

  const hasSort = /Arrays\.sort|Collections\.sort|\.sort\(/.test(sourceCode);
  if (maxLoopDepth >= 3) {
    return {
      complexity: 'O(N^3) or higher (heuristic)',
      bottleneck: 'Triple-nested loop structure detected in source',
    };
  }
  if (maxLoopDepth === 2) {
    return {
      complexity: 'O(N^2) (heuristic)',
      bottleneck: 'Nested loop structure detected; consider hashing or two-pointer optimization',
    };
  }
  if (hasSort) {
    return {
      complexity: 'O(N log N) (heuristic)',
      bottleneck: 'Sorting call dominates single-pass loops',
    };
  }
  if (maxLoopDepth === 1) {
    return {
      complexity: 'O(N) linear pass (heuristic)',
      bottleneck: 'Single loop detected',
    };
  }
  return {
    complexity: 'O(1) constant statements (heuristic)',
    bottleneck: 'No iterative loops detected statically',
  };
}

function findSuspiciousLine(sourceCode: string): number {
  const lines = sourceCode.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (/<=\s*[a-zA-Z_][a-zA-Z0-9_]*\.length\b/.test(l)) {
      return i + 1;
    }
    if (/\bmain\s*\(/.test(l)) {
      return Math.min(lines.length, i + 2);
    }
  }
  return 1;
}

export async function generateGroundedHint(params: {
  userId: string;
  sourceCode: string;
  hintLevel: MentorHintLevel;
  language: 'en' | 'ta';
  executionId?: string;
  problemSlug?: string;
  contestId?: string;
}): Promise<MentorHintResponse> {
  if (params.contestId && mongoose.models['Contest']) {
    const contestDoc = (await mongoose.models['Contest'].findById(params.contestId).lean()) as {
      allowAiMentor?: boolean;
    } | null;
    if (contestDoc && contestDoc.allowAiMentor === false) {
      throw new HttpError(
        403,
        'MENTOR_DISABLED_IN_CONTEST',
        'AI Mentor is disabled during this ranked contest',
      );
    }
  }

  const problem = params.problemSlug
    ? await ProblemModel.findOne({ slug: params.problemSlug })
    : null;
  const execution = params.executionId
    ? await ExecutionModel.findOne({ _id: params.executionId, userId: params.userId })
    : null;
  const latestSubmission = params.problemSlug
    ? await SubmissionModel.findOne({
        userId: params.userId,
        problemSlug: params.problemSlug,
      }).sort({ createdAt: -1 })
    : null;

  let traceObservation: MentorHintResponse['traceObservation'] | undefined;
  let primaryDiagnosticLine: number | undefined;
  let primaryDiagnosticMsg: string | undefined;

  if (execution) {
    if (execution.compileDiagnostics.length > 0) {
      primaryDiagnosticLine = execution.compileDiagnostics[0]!.line;
      primaryDiagnosticMsg = execution.compileDiagnostics[0]!.message;
    }
    const parsed = execution.trace ? ExecutionTraceDocumentSchema.safeParse(execution.trace) : null;
    if (parsed?.success) {
      const events = parsed.data.events;
      const stepEvents = events.filter((e) => e.event === 'LINE_STEP');
      const errEvent = events.find((e) => e.event === 'EXCEPTION');
      const lastEventWithStack = [...events].reverse().find((e) => e.callStack.length > 0);
      const lastStep = stepEvents[stepEvents.length - 1] ?? events[events.length - 1];
      const topFrame =
        lastEventWithStack?.callStack[lastEventWithStack.callStack.length - 1] ??
        lastEventWithStack?.callStack[0];
      const topLocals = topFrame?.locals ?? {};
      const observedVariables: Record<string, string> = {};
      for (const [k, v] of Object.entries(topLocals)) {
        observedVariables[k] = typeof v === 'string' ? v : JSON.stringify(v);
      }
      const errMetaMsg =
        typeof errEvent?.metadata?.['message'] === 'string'
          ? errEvent.metadata['message']
          : undefined;
      traceObservation = {
        totalSteps: events.length,
        lastLine: errEvent?.source.line ?? lastStep?.source.line,
        lastError: errMetaMsg ?? (execution.stderr || undefined),
        stdoutPreview: execution.stdout.slice(0, 200),
        observedVariables,
      };
    } else if (execution.status !== 'completed') {
      traceObservation = {
        totalSteps: 0,
        lastLine: primaryDiagnosticLine,
        lastError: primaryDiagnosticMsg ?? (execution.stderr || execution.errorMessage),
        stdoutPreview: execution.stdout.slice(0, 200),
        observedVariables: {},
      };
    }
  }

  const staticPerf = estimateStaticComplexity(params.sourceCode);
  const insufficient = execution?.status === 'compile_error';

  const performanceReport: MentorHintResponse['performanceReport'] = {
    measuredRuntimeMs: execution?.durationMs ?? latestSubmission?.runtimeMs ?? null,
    estimatedComplexity: insufficient ? 'Unavailable (compilation error)' : staticPerf.complexity,
    complexityCertainty: insufficient ? 'insufficient_trace' : 'observed_static_estimate',
    uncertaintyNote: insufficient
      ? 'Program did not compile cleanly; fix syntax diagnostics before estimating runtime complexity.'
      : `${staticPerf.bottleneck}. Asymptotic Big-O is inferred statically and may differ for recursive calls or library internals.`,
  };

  const probTitle = problem?.title ?? 'your Java program';
  const focusLine =
    traceObservation?.lastLine ?? primaryDiagnosticLine ?? findSuspiciousLine(params.sourceCode);
  const observedVarsList = traceObservation
    ? Object.entries(traceObservation.observedVariables)
        .slice(0, 5)
        .map(([k, v]) => `${k}=${v}`)
        .join(', ')
    : '';
  const failureContext =
    traceObservation?.lastError ??
    primaryDiagnosticMsg ??
    (latestSubmission && latestSubmission.verdict !== 'Accepted'
      ? `Latest judge verdict: ${latestSubmission.verdict} (${latestSubmission.passedCount}/${latestSubmission.totalCount} tests)`
      : 'No runtime exceptions observed in recorded run.');

  const isTa = params.language === 'ta';
  const levelLabel = isTa ? LEVEL_LABELS_TA[params.hintLevel] : LEVEL_LABELS_EN[params.hintLevel];

  let groundedSummary: string;
  let hintText: string;

  if (isTa) {
    groundedSummary = traceObservation
      ? `பதிவு செய்யப்பட்ட இயக்க நிலை (${traceObservation.totalSteps} படிகள், வரி ${focusLine}): ${failureContext}`
      : `மூலக் குறியீடு மற்றும் சமீபத்திய தீர்ப்பு அடிப்படையில் பகுப்பாய்வு (வரி ${focusLine}).`;

    switch (params.hintLevel) {
      case 1:
        hintText = `${probTitle}: உள்ளீட்டு அமைப்பு மற்றும் எல்லை நிலைகளை (edge cases: வெற்று அணி, மிகச்சிறிய/மிகப்பெரிய மதிப்பு) முதலில் சரிபார்க்கவும். சரியான தரவு கட்டமைப்பை (உதா: HashMap / Stack / DP அட்டவணை) தேர்வு செய்வது முக்கியம்.`;
        break;
      case 2:
        hintText = `வரி ${focusLine} அருகே கவனிக்கவும்: ${failureContext}. உங்கள் loop வரம்புகள் (< vs <=) மற்றும் மாறி தொடக்க மதிப்புகள் சரியாக உள்ளதா என பார்க்கவும்.`;
        break;
      case 3:
        hintText = traceObservation
          ? `இயக்கப் பதிவில் வரி ${focusLine} வரை செயல்பட்டது. ${observedVarsList ? `காணப்பட்ட மாறிகள்: ${observedVarsList}.` : ''} வெளியீடு: "${traceObservation.stdoutPreview || '(காலி)'}". பிழை/நிலை: ${failureContext}`
          : `இயக்கத் தடயம் இல்லை; 'Visualize' பொத்தானை அழுத்தி படிப்படியான மாறி மதிப்புகளைப் பதிவு செய்யவும். தற்போது: ${failureContext}`;
        break;
      case 4:
        hintText = `போலி-குறியீடு வழிகாட்டி:\n1. உள்ளீட்டை Scanner மூலம் பாதுகாப்பாக படிக்கவும்.\n2. தேவையான துணை நிலை (HashMap / முன்-கூட்டுத்தொகை / queue) அமைக்கவும்.\n3. எல்லை மீறலைத் தவிர்க்க 0 <= i < n என சரிபார்க்கவும்.\n4. இறுதி விடையை எதிர்பார்க்கப்படும் வடிவத்தில் print செய்யவும்.`;
        break;
      case 5:
        hintText = `முழு தீர்வு அணுகுமுறை (${probTitle}): முதலில் O(N^2) நேரடித் தீர்வை உறுதிப்படுத்தி, பின்னர் தேடலை O(1) ஆக்க HashMap அல்லது வரிசைப்படுத்தப்பட்ட இரு-சுட்டி (two pointers) முறையைப் பயன்படுத்தவும். பதிவு செய்யப்பட்ட இயக்க நேரம்: ${performanceReport.measuredRuntimeMs ?? 'N/A'} ms (${performanceReport.estimatedComplexity}).`;
        break;
    }
  } else {
    groundedSummary = traceObservation
      ? `Grounded in recorded trace (${traceObservation.totalSteps} events, line ${focusLine}): ${failureContext}`
      : `Grounded in source code & judge state (line ${focusLine}): ${failureContext}`;

    switch (params.hintLevel) {
      case 1:
        hintText = `Concept Hint for ${probTitle}: Break the task into input invariant + state transition. Verify corner cases (n = 1, negatives, duplicates) before optimizing.`;
        break;
      case 2:
        hintText = `Check near Line ${focusLine}: ${failureContext}. Look closely at loop termination conditions (< vs <=) and array/string index bounds.`;
        break;
      case 3:
        hintText = traceObservation
          ? `Observed execution up to line ${focusLine} across ${traceObservation.totalSteps} trace events.${observedVarsList ? ` Last captured locals: ${observedVarsList}.` : ''} Stdout so far: "${traceObservation.stdoutPreview || '(empty)'}". Diagnostic: ${failureContext}`
          : `No JDI trace attached yet. Click Visualize to record step-level variable states, or note current finding: ${failureContext}`;
        break;
      case 4:
        hintText = `Pseudocode Outline:\n1. Parse input safely into typed variables/arrays.\n2. Initialize accumulator or lookup structure (HashMap / DP / Stack).\n3. Maintain loop invariant inside 0 <= i < n bounds.\n4. Emit exact formatted stdout matching visible sample output.`;
        break;
      case 5:
        hintText = `Full Walkthrough for ${probTitle}: Start with invariant tracking, replace inner linear scans with O(1) hash/index lookup where applicable, and handle empty/single-element boundary inputs cleanly. Measured runtime: ${performanceReport.measuredRuntimeMs ?? 'not run yet'} ms · Static estimate: ${performanceReport.estimatedComplexity}.`;
        break;
    }
  }

  const user = await UserModel.findById(params.userId);
  const solvedSet = new Set(user?.solvedProblems ?? []);
  const targetTopic = problem?.topics[0];
  const nextDoc = await ProblemModel.findOne({
    slug: { $nin: Array.from(solvedSet) },
    ...(targetTopic ? { topics: targetTopic } : {}),
  });

  return {
    level: params.hintLevel,
    levelLabel,
    language: params.language,
    groundedSummary,
    hintText,
    traceObservation,
    performanceReport,
    nextRecommendation: nextDoc ? nextDoc.toSummary(false, false) : undefined,
  };
}

export async function getPersonalizedLearningProgress(
  userId: string,
): Promise<MentorProgressResponse> {
  await ensureProblemBankSeeded();
  const user = await UserModel.findById(userId);
  if (!user) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const problems = await ProblemModel.find({}).sort({ difficulty: 1, createdAt: 1 });
  const solvedSet = new Set(user.solvedProblems ?? []);
  const bookmarksSet = new Set(user.bookmarkedProblems ?? []);

  const topicTotals = new Map<string, { solved: number; total: number }>();
  for (const p of problems) {
    for (const t of p.topics) {
      const entry = topicTotals.get(t) ?? { solved: 0, total: 0 };
      entry.total += 1;
      if (solvedSet.has(p.slug)) entry.solved += 1;
      topicTotals.set(t, entry);
    }
  }

  const topicMastery: LearningTopicProgress[] = Array.from(topicTotals.entries())
    .map(([topic, counts]) => {
      const masteryPct = counts.total > 0 ? Math.round((counts.solved / counts.total) * 100) : 0;
      const status: LearningTopicProgress['status'] =
        masteryPct >= 70 ? 'strong' : masteryPct >= 34 ? 'developing' : 'weak';
      return {
        topic,
        solved: counts.solved,
        total: counts.total,
        masteryPct,
        status,
      };
    })
    .sort((a, b) => a.masteryPct - b.masteryPct || a.topic.localeCompare(b.topic));

  const weakTopics = topicMastery.filter((t) => t.status === 'weak').map((t) => t.topic);

  const stageSpecs: Array<{ stage: number; title: string; topics: string[]; target: number }> = [
    {
      stage: 1,
      title: 'Stage 1 · Arrays, Strings & Two Pointers',
      topics: ['Arrays', 'Strings', 'Two Pointers', 'Sliding Window'],
      target: 5,
    },
    {
      stage: 2,
      title: 'Stage 2 · Hashing, Stacks, Queues & Binary Search',
      topics: ['Hashing', 'Stacks & Queues', 'Binary Search', 'Linked Lists'],
      target: 4,
    },
    {
      stage: 3,
      title: 'Stage 3 · Trees, Graphs & Greedy',
      topics: ['Trees', 'Graphs', 'Greedy'],
      target: 4,
    },
    {
      stage: 4,
      title: 'Stage 4 · Dynamic Programming, Backtracking & Bit Ops',
      topics: ['Dynamic Programming', 'Backtracking', 'Bit Manipulation'],
      target: 4,
    },
  ];

  let prevCompleted = true;
  const roadmap: RoadmapStage[] = stageSpecs.map((spec) => {
    const completedProblems = problems.filter(
      (p) => solvedSet.has(p.slug) && p.topics.some((t) => spec.topics.includes(t)),
    ).length;
    const unlocked = spec.stage === 1 || prevCompleted;
    prevCompleted = completedProblems >= 1;
    return {
      stage: spec.stage,
      title: spec.title,
      topics: spec.topics,
      completedProblems,
      targetProblems: spec.target,
      unlocked,
    };
  });

  const unsolved = problems.filter((p) => !solvedSet.has(p.slug));
  const weakSet = new Set(weakTopics.slice(0, 4));
  const prioritized = [
    ...unsolved.filter((p) => p.topics.some((t) => weakSet.has(t))),
    ...unsolved.filter((p) => !p.topics.some((t) => weakSet.has(t))),
  ];

  return {
    solvedCount: solvedSet.size,
    totalProblems: problems.length,
    streakCount: user.streakCount ?? 0,
    topicMastery,
    weakTopics,
    roadmap,
    recommendations: prioritized
      .slice(0, 5)
      .map((p) => p.toSummary(bookmarksSet.has(p.slug), false)),
  };
}
