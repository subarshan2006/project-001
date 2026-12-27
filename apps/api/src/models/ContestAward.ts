import mongoose, { Schema, type Document } from 'mongoose';

export interface ContestAwardDocument extends Document {
  contestId: string;
  userId: string;
  problemSlug: string;
  pointsAwarded: number;
  createdAt: Date;
}

const ContestAwardSchema = new Schema<ContestAwardDocument>(
  {
    contestId: { type: String, required: true },
    userId: { type: String, required: true },
    problemSlug: { type: String, required: true },
    pointsAwarded: { type: Number, default: 15, required: true },
  },
  { timestamps: true },
);

ContestAwardSchema.index({ contestId: 1, userId: 1, problemSlug: 1 }, { unique: true });

export const ContestAwardModel =
  (mongoose.models['ContestAward'] as mongoose.Model<ContestAwardDocument> | undefined) ??
  mongoose.model<ContestAwardDocument>('ContestAward', ContestAwardSchema);
