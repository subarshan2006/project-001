import mongoose, { Schema, type Document } from 'mongoose';
import type {
  ChallengeType,
  ComparatorPolicy,
  ProblemDetailPublic,
  ProblemDifficulty,
  ProblemSummaryPublic,
  ProblemVisibleTestCase,
} from '@codelens/shared-types';

export interface HiddenTestCase {
  id: string;
  name: string;
  stdin: string;
  expectedOutput: string;
}

export interface ProblemDocument extends Document {
  slug: string;
  title: string;
  difficulty: ProblemDifficulty;
  topics: string[];
  challengeType: ChallengeType;
  description: string;
  constraints: string[];
  starterCode: string;
  /** Optional `public class Main` driver template replacing `// SOLUTION_CODE` for function_signature challenges. */
  functionHarness?: string;
  referenceSolution?: string;
  visibleTestCases: ProblemVisibleTestCase[];
  hiddenTestCases: HiddenTestCase[];
  timeLimitMs: number;
  memoryLimitMb: number;
  comparatorPolicy: ComparatorPolicy;
  numericTolerance: number;
  isDailyChallenge: boolean;
  dailyDate?: string;
  acceptanceCount: number;
  submissionCount: number;
  authorId?: string;
  createdAt: Date;
  updatedAt: Date;
  toSummary(bookmarked?: boolean, solved?: boolean): ProblemSummaryPublic;
  toDetail(bookmarked?: boolean, solved?: boolean): ProblemDetailPublic;
}

const VisibleTestCaseSchema = new Schema<ProblemVisibleTestCase>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    stdin: { type: String, default: '' },
    expectedOutput: { type: String, required: true },
    explanation: { type: String },
  },
  { _id: false },
);

const HiddenTestCaseSchema = new Schema<HiddenTestCase>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    stdin: { type: String, default: '' },
    expectedOutput: { type: String, required: true },
  },
  { _id: false },
);

const ProblemSchema = new Schema<ProblemDocument>(
  {
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      required: true,
      index: true,
    },
    topics: { type: [String], default: [], required: true, index: true },
    challengeType: {
      type: String,
      enum: ['standard', 'function_signature', 'reverse_coding', 'predict_output'],
      default: 'standard',
      required: true,
      index: true,
    },
    description: { type: String, required: true, maxlength: 12000 },
    constraints: { type: [String], default: [], required: true },
    starterCode: { type: String, required: true, maxlength: 50000 },
    functionHarness: { type: String, select: false },
    referenceSolution: { type: String, select: false },
    visibleTestCases: { type: [VisibleTestCaseSchema], default: [], required: true },
    hiddenTestCases: { type: [HiddenTestCaseSchema], default: [], required: true, select: false },
    timeLimitMs: { type: Number, default: 2500, required: true },
    memoryLimitMb: { type: Number, default: 128, required: true },
    comparatorPolicy: {
      type: String,
      enum: ['exact', 'token_whitespace', 'numeric_tolerance', 'pattern_strict_spaces'],
      default: 'token_whitespace',
      required: true,
    },
    numericTolerance: { type: Number, default: 1e-6, required: true },
    isDailyChallenge: { type: Boolean, default: false, required: true, index: true },
    dailyDate: { type: String },
    acceptanceCount: { type: Number, default: 0, required: true },
    submissionCount: { type: Number, default: 0, required: true },
    authorId: { type: String },
  },
  { timestamps: true },
);

ProblemSchema.index({ difficulty: 1, challengeType: 1 });
ProblemSchema.index({ title: 'text', topics: 'text' });

ProblemSchema.methods.toSummary = function (
  this: ProblemDocument,
  bookmarked = false,
  solved = false,
): ProblemSummaryPublic {
  return {
    id: String(this._id),
    slug: this.slug,
    title: this.title,
    difficulty: this.difficulty,
    topics: this.topics,
    challengeType: this.challengeType,
    isDailyChallenge: this.isDailyChallenge,
    dailyDate: this.dailyDate,
    acceptanceCount: this.acceptanceCount,
    submissionCount: this.submissionCount,
    bookmarked,
    solved,
  };
};

ProblemSchema.methods.toDetail = function (
  this: ProblemDocument,
  bookmarked = false,
  solved = false,
): ProblemDetailPublic {
  return {
    ...this.toSummary(bookmarked, solved),
    description: this.description,
    constraints: this.constraints,
    starterCode: this.starterCode,
    hasFunctionHarness:
      this.challengeType === 'function_signature' || Boolean(this.functionHarness),
    visibleTestCases: this.visibleTestCases,
    timeLimitMs: this.timeLimitMs,
    memoryLimitMb: this.memoryLimitMb,
  };
};

export const ProblemModel =
  (mongoose.models['Problem'] as mongoose.Model<ProblemDocument> | undefined) ??
  mongoose.model<ProblemDocument>('Problem', ProblemSchema);
