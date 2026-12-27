import mongoose, { Schema, type Document } from 'mongoose';
import type { AssignmentPublic } from '@codelens/shared-types';

export interface AssignmentDocument extends Document {
  title: string;
  communityId: mongoose.Types.ObjectId;
  educatorId: mongoose.Types.ObjectId;
  educatorName: string;
  problemSlugs: string[];
  dueDate: Date;
  createdAt: Date;
  updatedAt: Date;
  toPublic(): AssignmentPublic;
}

const AssignmentSchema = new Schema<AssignmentDocument>(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    communityId: { type: Schema.Types.ObjectId, ref: 'Community', required: true, index: true },
    educatorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    educatorName: { type: String, required: true },
    problemSlugs: { type: [String], required: true },
    dueDate: { type: Date, required: true },
  },
  { timestamps: true },
);

AssignmentSchema.methods.toPublic = function (this: AssignmentDocument): AssignmentPublic {
  return {
    id: String(this._id),
    title: this.title,
    communityId: String(this.communityId),
    educatorName: this.educatorName,
    problemSlugs: this.problemSlugs,
    dueDate: this.dueDate.toISOString(),
  };
};

export const AssignmentModel =
  (mongoose.models['Assignment'] as mongoose.Model<AssignmentDocument> | undefined) ??
  mongoose.model<AssignmentDocument>('Assignment', AssignmentSchema);
