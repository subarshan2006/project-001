import mongoose, { Schema, type Document } from 'mongoose';
import type { PlagiarismReportPublic } from '@codelens/shared-types';

export interface PlagiarismReportDocument extends Document {
  contestId?: string;
  problemSlug: string;
  similarityScore: number;
  matchedTokensCount: number;
  status: 'pending_review' | 'cleared' | 'confirmed';
  submissionAId: mongoose.Types.ObjectId;
  submissionBId: mongoose.Types.ObjectId;
  userAId: mongoose.Types.ObjectId;
  userBId: mongoose.Types.ObjectId;
  userAName: string;
  userBName: string;
  appealNote?: string;
  reviewerNote?: string;
  reviewedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
  toPublic(): PlagiarismReportPublic;
}

const PlagiarismReportSchema = new Schema<PlagiarismReportDocument>(
  {
    contestId: { type: String, index: true },
    problemSlug: { type: String, required: true, index: true },
    similarityScore: { type: Number, required: true },
    matchedTokensCount: { type: Number, required: true },
    status: {
      type: String,
      enum: ['pending_review', 'cleared', 'confirmed'],
      default: 'pending_review',
      required: true,
      index: true,
    },
    submissionAId: { type: Schema.Types.ObjectId, ref: 'Submission', required: true },
    submissionBId: { type: Schema.Types.ObjectId, ref: 'Submission', required: true },
    userAId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userBId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userAName: { type: String, required: true },
    userBName: { type: String, required: true },
    appealNote: { type: String, maxlength: 2000 },
    reviewerNote: { type: String, maxlength: 2000 },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

PlagiarismReportSchema.methods.toPublic = function (
  this: PlagiarismReportDocument,
): PlagiarismReportPublic {
  return {
    id: String(this._id),
    contestId: this.contestId,
    problemSlug: this.problemSlug,
    similarityScore: this.similarityScore,
    matchedTokensCount: this.matchedTokensCount,
    status: this.status,
    submissionAId: String(this.submissionAId),
    submissionBId: String(this.submissionBId),
    userAName: this.userAName,
    userBName: this.userBName,
    appealNote: this.appealNote,
    reviewerNote: this.reviewerNote,
    createdAt: this.createdAt.toISOString(),
  };
};

export const PlagiarismReportModel =
  (mongoose.models['PlagiarismReport'] as mongoose.Model<PlagiarismReportDocument> | undefined) ??
  mongoose.model<PlagiarismReportDocument>('PlagiarismReport', PlagiarismReportSchema);
