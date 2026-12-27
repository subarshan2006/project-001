import mongoose, { Schema, type Document } from 'mongoose';

export interface FeedbackDocument extends Document {
  userId: mongoose.Types.ObjectId;
  userName: string;
  category: 'bug' | 'feature' | 'visualizer' | 'general';
  rating: number;
  message: string;
  pagePath: string;
  createdAt: Date;
  updatedAt: Date;
}

const FeedbackSchema = new Schema<FeedbackDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userName: { type: String, required: true },
    category: {
      type: String,
      enum: ['bug', 'feature', 'visualizer', 'general'],
      default: 'general',
      required: true,
    },
    rating: { type: Number, min: 1, max: 5, required: true },
    message: { type: String, required: true, minlength: 5, maxlength: 2000 },
    pagePath: { type: String, default: '/' },
  },
  { timestamps: true },
);

export const FeedbackModel =
  (mongoose.models['Feedback'] as mongoose.Model<FeedbackDocument> | undefined) ??
  mongoose.model<FeedbackDocument>('Feedback', FeedbackSchema);
