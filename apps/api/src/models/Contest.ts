import mongoose, { Schema, type Document } from 'mongoose';
import type { ContestPublic } from '@codelens/shared-types';

export interface ContestDocument extends Document {
  slug: string;
  title: string;
  type: 'weekly' | 'private';
  startTime: Date;
  endTime: Date;
  problemSlugs: string[];
  allowAiMentor: boolean;
  participantIds: mongoose.Types.ObjectId[];
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
  toPublic(currentUserId?: string): ContestPublic;
}

const ContestSchema = new Schema<ContestDocument>(
  {
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    type: { type: String, enum: ['weekly', 'private'], default: 'weekly', required: true },
    startTime: { type: Date, required: true, index: true },
    endTime: { type: Date, required: true, index: true },
    problemSlugs: { type: [String], required: true },
    allowAiMentor: { type: Boolean, default: false, required: true },
    participantIds: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

ContestSchema.methods.toPublic = function (
  this: ContestDocument,
  currentUserId?: string,
): ContestPublic {
  const now = Date.now();
  const status: ContestPublic['status'] =
    now < this.startTime.getTime() ? 'upcoming' : now > this.endTime.getTime() ? 'ended' : 'live';
  return {
    id: String(this._id),
    slug: this.slug,
    title: this.title,
    type: this.type,
    startTime: this.startTime.toISOString(),
    endTime: this.endTime.toISOString(),
    problemSlugs: this.problemSlugs,
    allowAiMentor: this.allowAiMentor,
    participantCount: this.participantIds.length,
    registered: currentUserId
      ? this.participantIds.some((id) => String(id) === currentUserId)
      : false,
    status,
  };
};

export const ContestModel =
  (mongoose.models['Contest'] as mongoose.Model<ContestDocument> | undefined) ??
  mongoose.model<ContestDocument>('Contest', ContestSchema);
