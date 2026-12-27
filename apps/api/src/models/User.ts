import mongoose, { Schema, type Document } from 'mongoose';
import { USER_ROLES, type UserPublic, type UserRole } from '@codelens/shared-types';

export interface UserDocument extends Document {
  name: string;
  email: string;
  passwordHash?: string;
  role: UserRole;
  emailVerified: boolean;
  emailVerificationTokenHash?: string;
  emailVerificationExpiresAt?: Date;
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: Date;
  googleId?: string;
  avatarUrl?: string;
  bio?: string;
  preferredLanguage: 'en' | 'ta';
  themePreference: 'light' | 'dark' | 'system';
  authProvider: 'local' | 'google';
  bookmarkedProblems: string[];
  solvedProblems: string[];
  streakCount: number;
  lastSolvedDate?: string;
  rating: number;
  createdAt: Date;
  updatedAt: Date;
  toPublic(): UserPublic;
}

const UserSchema = new Schema<UserDocument>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String },
    role: { type: String, enum: USER_ROLES, default: 'student', required: true, index: true },
    emailVerified: { type: Boolean, default: false, required: true },
    emailVerificationTokenHash: { type: String, index: true },
    emailVerificationExpiresAt: { type: Date },
    passwordResetTokenHash: { type: String, index: true },
    passwordResetExpiresAt: { type: Date },
    googleId: { type: String, sparse: true, unique: true },
    avatarUrl: { type: String },
    bio: { type: String, maxlength: 500 },
    preferredLanguage: { type: String, enum: ['en', 'ta'], default: 'en', required: true },
    themePreference: {
      type: String,
      enum: ['light', 'dark', 'system'],
      default: 'system',
      required: true,
    },
    authProvider: { type: String, enum: ['local', 'google'], default: 'local', required: true },
    bookmarkedProblems: { type: [String], default: [], required: true },
    solvedProblems: { type: [String], default: [], required: true },
    streakCount: { type: Number, default: 0, required: true },
    lastSolvedDate: { type: String },
    rating: { type: Number, default: 1200, required: true },
  },
  {
    timestamps: true,
  },
);

UserSchema.methods.toPublic = function (this: UserDocument): UserPublic {
  return {
    id: String(this._id),
    name: this.name,
    email: this.email,
    role: this.role,
    emailVerified: this.emailVerified,
    avatarUrl: this.avatarUrl,
    bio: this.bio,
    preferredLanguage: this.preferredLanguage,
    themePreference: this.themePreference,
    authProvider: this.authProvider,
    bookmarkedProblems: this.bookmarkedProblems ?? [],
    solvedProblems: this.solvedProblems ?? [],
    streakCount: this.streakCount ?? 0,
    lastSolvedDate: this.lastSolvedDate,
    rating: this.rating ?? 1200,
    createdAt: this.createdAt.toISOString(),
    updatedAt: this.updatedAt.toISOString(),
  };
};

export const UserModel =
  (mongoose.models['User'] as mongoose.Model<UserDocument> | undefined) ??
  mongoose.model<UserDocument>('User', UserSchema);
