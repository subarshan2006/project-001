import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type {
  CompileDiagnostic,
  ExecutionLifecycleEvent,
  ExecutionMode,
  ExecutionRecordPublic,
  ExecutionStatus,
  ExecutionTestCaseInput,
  ExecutionTestCaseResult,
  JobPhase,
  ProgramOutcome,
  TraceCoverage,
} from '@codelens/shared-types';

export interface ExecutionDocument extends Document {
  userId: Types.ObjectId;
  idempotencyKey?: string;
  requestHash?: string;
  attemptId?: string;
  inputMode?: 'batch' | 'interactive';
  mode: ExecutionMode;
  language: 'java';
  sourceCode: string;
  sourceHash: string;
  inputHash?: string;
  runtimeVersion?: string;
  harnessVersion?: string;
  jobPhase?: JobPhase;
  programOutcome?: ProgramOutcome;
  traceCoverage?: TraceCoverage;
  lastContiguousSeq?: number;
  stdin: string;
  testCases: ExecutionTestCaseInput[];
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
  cancelledAt?: Date;
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  toPublic(): ExecutionRecordPublic;
}

const ExecutionSchema = new Schema<ExecutionDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    idempotencyKey: { type: String },
    requestHash: { type: String },
    attemptId: { type: String },
    inputMode: { type: String, enum: ['batch', 'interactive'], default: 'batch' },
    mode: { type: String, enum: ['run', 'visualize'], required: true },
    language: { type: String, enum: ['java'], default: 'java', required: true },
    sourceCode: { type: String, required: true, maxlength: 102400 },
    sourceHash: { type: String, required: true },
    inputHash: { type: String },
    runtimeVersion: { type: String, default: 'java-21+' },
    harnessVersion: { type: String, default: '1.0' },
    jobPhase: {
      type: String,
      enum: ['queued', 'compiling', 'running', 'waiting_for_input', 'finished'],
      default: 'queued',
    },
    programOutcome: {
      type: String,
      enum: [
        'succeeded',
        'compile_error',
        'runtime_error',
        'time_limit',
        'memory_limit',
        'output_limit',
        'input_timeout',
        'cancelled',
        'infrastructure_error',
      ],
    },
    traceCoverage: {
      type: String,
      enum: ['off', 'recording', 'complete', 'truncated', 'unsupported', 'failed'],
      default: 'off',
    },
    lastContiguousSeq: { type: Number, default: 0 },
    stdin: { type: String, default: '', maxlength: 32768 },
    testCases: { type: Schema.Types.Mixed, default: [] },
    status: {
      type: String,
      enum: [
        'queued',
        'compiling',
        'running',
        'completed',
        'compile_error',
        'runtime_error',
        'timeout',
        'memory_limit',
        'output_limit',
        'input_timeout',
        'cancelled',
        'failed',
      ],
      default: 'queued',
      required: true,
      index: true,
    },
    compileDiagnostics: { type: Schema.Types.Mixed, default: [] },
    stdout: { type: String, default: '' },
    stderr: { type: String, default: '' },
    exitCode: { type: Number, default: null },
    durationMs: { type: Number, default: null },
    testCaseResults: { type: Schema.Types.Mixed, default: [] },
    events: { type: Schema.Types.Mixed, default: [] },
    trace: { type: Schema.Types.Mixed, default: undefined },
    partialSimulation: { type: Boolean, default: false },
    repairs: { type: [String], default: [] },
    errorMessage: { type: String },
    cancelledAt: { type: Date },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 7 * 86_400_000),
    },
  },
  { timestamps: true },
);

ExecutionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
ExecutionSchema.index({ userId: 1, createdAt: -1 });
ExecutionSchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  },
);

ExecutionSchema.methods.toPublic = function (this: ExecutionDocument): ExecutionRecordPublic {
  return {
    id: String(this._id),
    attemptId: this.attemptId,
    inputMode: this.inputMode,
    userId: String(this.userId),
    mode: this.mode,
    language: this.language,
    sourceHash: this.sourceHash,
    inputHash: this.inputHash,
    runtimeVersion: this.runtimeVersion,
    harnessVersion: this.harnessVersion,
    jobPhase: this.jobPhase,
    programOutcome: this.programOutcome,
    traceCoverage: this.traceCoverage,
    lastContiguousSeq: this.lastContiguousSeq,
    status: this.status,
    compileDiagnostics: this.compileDiagnostics ?? [],
    stdout: this.stdout ?? '',
    stderr: this.stderr ?? '',
    exitCode: this.exitCode ?? null,
    durationMs: this.durationMs ?? null,
    testCaseResults: this.testCaseResults ?? [],
    events: this.events ?? [],
    trace: this.trace,
    partialSimulation: Boolean(this.partialSimulation),
    repairs: this.repairs ?? [],
    errorMessage: this.errorMessage,
    createdAt: this.createdAt.toISOString(),
    updatedAt: this.updatedAt.toISOString(),
  };
};

export const ExecutionModel =
  (mongoose.models['Execution'] as mongoose.Model<ExecutionDocument> | undefined) ??
  mongoose.model<ExecutionDocument>('Execution', ExecutionSchema);
