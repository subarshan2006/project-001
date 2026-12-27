export const USER_ROLES = ['student', 'educator', 'problem_setter', 'moderator', 'admin'] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  student: 'Learn, practise and visualize',
  educator: 'Manage classes and assignments',
  problem_setter: 'Create and review coding problems',
  moderator: 'Moderate discussions and reports',
  admin: 'Manage the platform',
};

export interface UserPublic {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  emailVerified: boolean;
  avatarUrl?: string;
  bio?: string;
  preferredLanguage: 'en' | 'ta';
  themePreference: 'light' | 'dark' | 'system';
  authProvider: 'local' | 'google';
  bookmarkedProblems: string[];
  solvedProblems: string[];
  streakCount: number;
  lastSolvedDate?: string;
  rating: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export type ServiceState = 'up' | 'down' | 'degraded';

export interface DependencyHealth {
  status: ServiceState;
  latencyMs?: number;
  message?: string;
}

export interface HealthCheckResponse {
  status: 'ok' | 'degraded' | 'error';
  service: string;
  version: string;
  timestamp: string;
  dependencies: {
    mongodb: DependencyHealth;
    redis: DependencyHealth;
    javaTracer: DependencyHealth;
  };
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: ApiErrorPayload;
}

export type ExecutionMode = 'run' | 'visualize';

export type JobPhase = 'queued' | 'compiling' | 'running' | 'waiting_for_input' | 'finished';

export type ProgramOutcome =
  | 'succeeded'
  | 'compile_error'
  | 'runtime_error'
  | 'time_limit'
  | 'memory_limit'
  | 'output_limit'
  | 'input_timeout'
  | 'cancelled'
  | 'infrastructure_error';

export type TraceCoverage =
  'off' | 'recording' | 'complete' | 'truncated' | 'unsupported' | 'failed';

export type ExecutionStatus =
  | 'queued'
  | 'compiling'
  | 'running'
  | 'completed'
  | 'compile_error'
  | 'runtime_error'
  | 'timeout'
  | 'memory_limit'
  | 'output_limit'
  | 'input_timeout'
  | 'cancelled'
  | 'failed';

export interface CompileDiagnostic {
  file: string;
  line: number;
  column: number;
  kind: 'error' | 'warning';
  message: string;
}

export interface ExecutionTestCaseInput {
  id: string;
  name: string;
  stdin: string;
  expectedOutput?: string;
}

export interface ExecutionTestCaseResult {
  id: string;
  name: string;
  passed: boolean;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  status: ExecutionStatus;
}

export interface ExecutionLifecycleEvent {
  executionId: string;
  sequence: number;
  type: 'status' | 'stdout' | 'stderr' | 'diagnostic' | 'completed' | 'cancelled' | 'error';
  timestamp: string;
  status?: ExecutionStatus;
  message?: string;
}

export interface ExecutionRecordPublic {
  id: string;
  attemptId?: string;
  inputMode?: 'batch' | 'interactive';
  userId: string;
  mode: ExecutionMode;
  language: 'java';
  sourceHash: string;
  inputHash?: string;
  runtimeVersion?: string;
  harnessVersion?: string;
  jobPhase?: JobPhase;
  programOutcome?: ProgramOutcome;
  traceCoverage?: TraceCoverage;
  lastContiguousSeq?: number;
  status: ExecutionStatus;
  compileDiagnostics: CompileDiagnostic[];
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number | null;
  testCaseResults: ExecutionTestCaseResult[];
  events: ExecutionLifecycleEvent[];
  trace?: unknown;
  partialSimulation?: boolean;
  repairs?: string[];
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PartialRecoveryResult {
  recovered: boolean;
  canSimulate: boolean;
  originalSource: string;
  simulatedSource: string;
  repairs: string[];
  unrecoverableReason: string | null;
}

export type ProblemDifficulty = 'easy' | 'medium' | 'hard';

export type ChallengeType = 'standard' | 'function_signature' | 'reverse_coding' | 'predict_output';

export type ComparatorPolicy =
  'exact' | 'token_whitespace' | 'numeric_tolerance' | 'pattern_strict_spaces';

export type JudgeVerdict =
  | 'Accepted'
  | 'Wrong answer'
  | 'Compilation error'
  | 'Runtime error'
  | 'Time limit exceeded'
  | 'Memory limit exceeded'
  | 'needs_rejudge';

export interface ProblemVisibleTestCase {
  id: string;
  name: string;
  stdin: string;
  expectedOutput: string;
  explanation?: string;
}

export interface ProblemSummaryPublic {
  id: string;
  slug: string;
  title: string;
  difficulty: ProblemDifficulty;
  topics: string[];
  challengeType: ChallengeType;
  isDailyChallenge: boolean;
  dailyDate?: string;
  acceptanceCount: number;
  submissionCount: number;
  bookmarked?: boolean;
  solved?: boolean;
}

export interface ProblemDetailPublic extends ProblemSummaryPublic {
  description: string;
  constraints: string[];
  starterCode: string;
  hasFunctionHarness: boolean;
  visibleTestCases: ProblemVisibleTestCase[];
  timeLimitMs: number;
  memoryLimitMb: number;
}

export interface SubmissionTestCaseSummary {
  caseNumber: number;
  name: string;
  isHidden: boolean;
  passed: boolean;
  status: ExecutionStatus;
  durationMs: number;
  stdout?: string;
  expectedOutput?: string;
}

export interface SubmissionPublic {
  id: string;
  userId: string;
  problemId: string;
  problemSlug: string;
  contestId?: string;
  judgeType: 'standard' | 'predict_output';
  verdict: JudgeVerdict;
  passedCount: number;
  totalCount: number;
  runtimeMs: number;
  compileDiagnostics: CompileDiagnostic[];
  stderr: string;
  testCaseSummaries: SubmissionTestCaseSummary[];
  createdAt: string;
}

export type MentorHintLevel = 1 | 2 | 3 | 4 | 5;

export interface MentorHintResponse {
  level: MentorHintLevel;
  levelLabel: string;
  language: 'en' | 'ta';
  groundedSummary: string;
  hintText: string;
  traceObservation?: {
    totalSteps: number;
    lastLine?: number;
    lastError?: string;
    stdoutPreview: string;
    observedVariables: Record<string, string>;
  };
  performanceReport: {
    measuredRuntimeMs: number | null;
    estimatedComplexity: string;
    complexityCertainty: 'observed_static_estimate' | 'insufficient_trace';
    uncertaintyNote: string;
  };
  nextRecommendation?: ProblemSummaryPublic;
}

export interface LearningTopicProgress {
  topic: string;
  solved: number;
  total: number;
  masteryPct: number;
  status: 'weak' | 'developing' | 'strong';
}

export interface RoadmapStage {
  stage: number;
  title: string;
  topics: string[];
  completedProblems: number;
  targetProblems: number;
  unlocked: boolean;
}

export interface MentorProgressResponse {
  solvedCount: number;
  totalProblems: number;
  streakCount: number;
  topicMastery: LearningTopicProgress[];
  weakTopics: string[];
  roadmap: RoadmapStage[];
  recommendations: ProblemSummaryPublic[];
}

export interface ContestLeaderboardEntry {
  userId: string;
  userName: string;
  rating: number;
  solvedCount: number;
  totalPenaltyMin: number;
  totalScore: number;
}

export interface ContestPublic {
  id: string;
  slug: string;
  title: string;
  type: 'weekly' | 'private';
  startTime: string;
  endTime: string;
  problemSlugs: string[];
  allowAiMentor: boolean;
  participantCount: number;
  registered: boolean;
  status: 'upcoming' | 'live' | 'ended';
}

export interface BattlePublic {
  id: string;
  problemSlug: string;
  status: 'waiting' | 'active' | 'completed';
  playerOneId: string;
  playerOneName: string;
  playerTwoId?: string;
  playerTwoName?: string;
  winnerId?: string;
  createdAt: string;
}

export interface CommunityPublic {
  id: string;
  name: string;
  collegeCode: string;
  description: string;
  memberCount: number;
  joined: boolean;
}

export interface AssignmentPublic {
  id: string;
  title: string;
  communityId: string;
  educatorName: string;
  problemSlugs: string[];
  dueDate: string;
}

export interface PlagiarismReportPublic {
  id: string;
  contestId?: string;
  problemSlug: string;
  similarityScore: number;
  matchedTokensCount: number;
  status: 'pending_review' | 'cleared' | 'confirmed';
  submissionAId: string;
  submissionBId: string;
  userAName: string;
  userBName: string;
  appealNote?: string;
  reviewerNote?: string;
  createdAt: string;
}
