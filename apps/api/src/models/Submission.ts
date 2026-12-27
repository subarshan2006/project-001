import mongoose, { Schema, type Document } from 'mongoose';
import type {
  CompileDiagnostic,
  JudgeVerdict,
  SubmissionPublic,
  SubmissionTestCaseSummary,
} from '@codelens/shared-types';

export interface SubmissionDocument extends Document {
  userId: mongoose.Types.ObjectId;
  problemId: mongoose.Types.ObjectId;
  problemSlug: string;
  contestId?: string;
  judgeType: 'standard' | 'predict_output';
  sourceCode: string;
  verdict: JudgeVerdict;
  passedCount: number;
  totalCount: number;
  runtimeMs: number;
  compileDiagnostics: CompileDiagnostic[];
  stderr: string;
  testCaseSummaries: SubmissionTestCaseSummary[];
  createdAt: Date;
  updatedAt: Date;
  toPublic(): SubmissionPublic;
}

const CompileDiagnosticSchema = new Schema<CompileDiagnostic>(
  {
    file: String,
    line: Number,
    column: Number,
    kind: { type: String, enum: ['error', 'warning'] },
    message: String,
  },
  { _id: false },
);

const TestCaseSummarySchema = new Schema<SubmissionTestCaseSummary>(
  {
    caseNumber: { type: Number, required: true },
    name: { type: String, required: true },
    isHidden: { type: Boolean, required: true },
    passed: { type: Boolean, required: true },
    status: { type: String, required: true },
    durationMs: { type: Number, required: true },
    stdout: { type: String },
    expectedOutput: { type: String },
  },
  { _id: false },
);

const SubmissionSchema = new Schema<SubmissionDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    problemId: { type: Schema.Types.ObjectId, ref: 'Problem', required: true, index: true },
    problemSlug: { type: String, required: true, index: true },
    contestId: { type: String, index: true },
    judgeType: {
      type: String,
      enum: ['standard', 'predict_output'],
      default: 'standard',
      required: true,
    },
    sourceCode: { type: String, required: true, maxlength: 102400 },
    verdict: {
      type: String,
      enum: [
        'Accepted',
        'Wrong answer',
        'Compilation error',
        'Runtime error',
        'Time limit exceeded',
        'Memory limit exceeded',
        'needs_rejudge',
      ],
      required: true,
      index: true,
    },
    passedCount: { type: Number, default: 0, required: true },
    totalCount: { type: Number, default: 0, required: true },
    runtimeMs: { type: Number, default: 0, required: true },
    compileDiagnostics: { type: [CompileDiagnosticSchema], default: [] },
    stderr: { type: String, default: '' },
    testCaseSummaries: { type: [TestCaseSummarySchema], default: [] },
  },
  { timestamps: true },
);

SubmissionSchema.index({ userId: 1, problemSlug: 1, createdAt: -1 });
SubmissionSchema.index({ contestId: 1, userId: 1, createdAt: -1 });

SubmissionSchema.methods.toPublic = function (this: SubmissionDocument): SubmissionPublic {
  return {
    id: String(this._id),
    userId: String(this.userId),
    problemId: String(this.problemId),
    problemSlug: this.problemSlug,
    contestId: this.contestId,
    judgeType: this.judgeType,
    verdict: this.verdict,
    passedCount: this.passedCount,
    totalCount: this.totalCount,
    runtimeMs: this.runtimeMs,
    compileDiagnostics: this.compileDiagnostics ?? [],
    stderr: this.stderr ?? '',
    testCaseSummaries: this.testCaseSummaries ?? [],
    createdAt: this.createdAt.toISOString(),
  };
};

export const SubmissionModel =
  (mongoose.models['Submission'] as mongoose.Model<SubmissionDocument> | undefined) ??
  mongoose.model<SubmissionDocument>('Submission', SubmissionSchema);
