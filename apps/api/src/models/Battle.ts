import mongoose, { Schema, type Document } from 'mongoose';
import type { BattlePublic } from '@codelens/shared-types';

export interface BattleDocument extends Document {
  problemSlug: string;
  status: 'waiting' | 'active' | 'completed';
  playerOneId: mongoose.Types.ObjectId;
  playerOneName: string;
  playerTwoId?: mongoose.Types.ObjectId;
  playerTwoName?: string;
  winnerId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
  toPublic(): BattlePublic;
}

const BattleSchema = new Schema<BattleDocument>(
  {
    problemSlug: { type: String, required: true },
    status: {
      type: String,
      enum: ['waiting', 'active', 'completed'],
      default: 'waiting',
      required: true,
      index: true,
    },
    playerOneId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    playerOneName: { type: String, required: true },
    playerTwoId: { type: Schema.Types.ObjectId, ref: 'User' },
    playerTwoName: { type: String },
    winnerId: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

BattleSchema.methods.toPublic = function (this: BattleDocument): BattlePublic {
  return {
    id: String(this._id),
    problemSlug: this.problemSlug,
    status: this.status,
    playerOneId: String(this.playerOneId),
    playerOneName: this.playerOneName,
    playerTwoId: this.playerTwoId ? String(this.playerTwoId) : undefined,
    playerTwoName: this.playerTwoName,
    winnerId: this.winnerId ? String(this.winnerId) : undefined,
    createdAt: this.createdAt.toISOString(),
  };
};

export const BattleModel =
  (mongoose.models['Battle'] as mongoose.Model<BattleDocument> | undefined) ??
  mongoose.model<BattleDocument>('Battle', BattleSchema);
