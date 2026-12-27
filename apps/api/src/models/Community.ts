import mongoose, { Schema, type Document } from 'mongoose';
import type { CommunityPublic } from '@codelens/shared-types';

export interface CommunityDocument extends Document {
  name: string;
  collegeCode: string;
  description: string;
  memberIds: mongoose.Types.ObjectId[];
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
  toPublic(currentUserId?: string): CommunityPublic;
}

const CommunitySchema = new Schema<CommunityDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    collegeCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    description: { type: String, required: true, maxlength: 600 },
    memberIds: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

CommunitySchema.methods.toPublic = function (
  this: CommunityDocument,
  currentUserId?: string,
): CommunityPublic {
  return {
    id: String(this._id),
    name: this.name,
    collegeCode: this.collegeCode,
    description: this.description,
    memberCount: this.memberIds.length,
    joined: currentUserId ? this.memberIds.some((id) => String(id) === currentUserId) : false,
  };
};

export const CommunityModel =
  (mongoose.models['Community'] as mongoose.Model<CommunityDocument> | undefined) ??
  mongoose.model<CommunityDocument>('Community', CommunitySchema);
