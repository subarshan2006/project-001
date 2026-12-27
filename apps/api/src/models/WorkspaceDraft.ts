import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface EditorSettings {
  fontSize: number;
  tabSize: number;
  wordWrap: 'on' | 'off';
  minimap: boolean;
}

export interface CustomTestCase {
  id: string;
  name: string;
  stdin: string;
  expectedOutput: string;
}

export interface WorkspaceDraftDocument extends Document {
  userId: Types.ObjectId;
  draftKey: string;
  problemId: string;
  language: 'java';
  code: string;
  stdin: string;
  customTestCases: CustomTestCase[];
  editorSettings: EditorSettings;
  createdAt: Date;
  updatedAt: Date;
}

const CustomTestCaseSchema = new Schema<CustomTestCase>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true, maxlength: 80 },
    stdin: { type: String, default: '', maxlength: 32768 },
    expectedOutput: { type: String, default: '', maxlength: 32768 },
  },
  { _id: false },
);

const EditorSettingsSchema = new Schema<EditorSettings>(
  {
    fontSize: { type: Number, default: 14, min: 10, max: 28 },
    tabSize: { type: Number, default: 4, min: 2, max: 8 },
    wordWrap: { type: String, enum: ['on', 'off'], default: 'off' },
    minimap: { type: Boolean, default: false },
  },
  { _id: false },
);

const WorkspaceDraftSchema = new Schema<WorkspaceDraftDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    draftKey: { type: String, default: 'default', required: true },
    problemId: { type: String, default: 'sandbox' },
    language: { type: String, enum: ['java'], default: 'java' },
    code: { type: String, required: true, maxlength: 102400 },
    stdin: { type: String, default: '', maxlength: 32768 },
    customTestCases: { type: [CustomTestCaseSchema], default: [] },
    editorSettings: { type: EditorSettingsSchema, default: () => ({}) },
  },
  { timestamps: true },
);

WorkspaceDraftSchema.index({ userId: 1, draftKey: 1 }, { unique: true });

export const WorkspaceDraftModel =
  (mongoose.models['WorkspaceDraft'] as mongoose.Model<WorkspaceDraftDocument> | undefined) ??
  mongoose.model<WorkspaceDraftDocument>('WorkspaceDraft', WorkspaceDraftSchema);
