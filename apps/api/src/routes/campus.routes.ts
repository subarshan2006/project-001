import mongoose from 'mongoose';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { AssignmentModel } from '../models/Assignment.js';
import { CommunityModel } from '../models/Community.js';
import { PlagiarismReportModel } from '../models/PlagiarismReport.js';
import { SubmissionModel } from '../models/Submission.js';
import { UserModel } from '../models/User.js';

function extractKGrams(sourceCode: string, k = 5): Set<string> {
  const cleaned = sourceCode
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/.*$/gm, ' ')
    .replace(/import\s+[^;]+;/g, ' ');
  const tokens = cleaned.match(/[A-Za-z_][A-Za-z0-9_]*|[0-9]+|[{}();=<>+\-*/%]+/g) ?? [];
  const shingles = new Set<string>();
  if (tokens.length < k) {
    if (tokens.length > 0) shingles.add(tokens.join('|'));
    return shingles;
  }
  for (let i = 0; i <= tokens.length - k; i++) {
    shingles.add(tokens.slice(i, i + k).join('|'));
  }
  return shingles;
}

function jaccardSimilarity(
  a: Set<string>,
  b: Set<string>,
): { score: number; intersection: number } {
  if (a.size === 0 || b.size === 0) return { score: 0, intersection: 0 };
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return { score: union > 0 ? Number((intersection / union).toFixed(3)) : 0, intersection };
}

async function ensureStarterCommunities(userId: string): Promise<void> {
  const count = await CommunityModel.countDocuments();
  if (count > 0) return;
  const creatorId = new mongoose.Types.ObjectId(userId);
  await CommunityModel.bulkWrite(
    [
      {
        updateOne: {
          filter: { collegeCode: 'CEG-ANNA' },
          update: {
            $setOnInsert: {
              name: 'College of Engineering Guindy · Anna Univ',
              collegeCode: 'CEG-ANNA',
              description: 'Weekly Java DSA study circle, placements prep, and lab challenges.',
              memberIds: [],
              createdBy: creatorId,
            },
          },
          upsert: true,
        },
      },
      {
        updateOne: {
          filter: { collegeCode: 'PSG-TECH' },
          update: {
            $setOnInsert: {
              name: 'PSG Tech Competitive Coding Club',
              collegeCode: 'PSG-TECH',
              description: 'Algorithms practice, mock interviews, and intercollege contests.',
              memberIds: [],
              createdBy: creatorId,
            },
          },
          upsert: true,
        },
      },
    ],
    { ordered: false },
  );
}

export const campusRouter = Router();

campusRouter.use(requireAuth);

campusRouter.get('/communities', async (req: AuthenticatedRequest, res, next) => {
  try {
    await ensureStarterCommunities(String(req.authUser!._id));
    const docs = await CommunityModel.find({}).sort({ name: 1 });
    const uid = String(req.authUser!._id);
    res.json({ success: true, data: { communities: docs.map((c) => c.toPublic(uid)) } });
  } catch (err) {
    next(err);
  }
});

campusRouter.post('/communities', async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = z
      .object({
        name: z.string().min(3).max(120),
        collegeCode: z
          .string()
          .min(2)
          .max(24)
          .regex(/^[A-Za-z0-9-]+$/),
        description: z.string().min(5).max(600),
      })
      .parse(req.body);
    const created = await CommunityModel.create({
      ...body,
      collegeCode: body.collegeCode.toUpperCase(),
      memberIds: [req.authUser!._id],
      createdBy: req.authUser!._id,
    });
    res.status(201).json({
      success: true,
      data: { community: created.toPublic(String(req.authUser!._id)) },
    });
  } catch (err) {
    next(err);
  }
});

campusRouter.post('/communities/:id/join', async (req: AuthenticatedRequest, res, next) => {
  try {
    const updated = await CommunityModel.findByIdAndUpdate(
      req.params['id'],
      { $addToSet: { memberIds: req.authUser!._id } },
      { new: true },
    );
    if (!updated) {
      throw new HttpError(404, 'COMMUNITY_NOT_FOUND', 'Community not found');
    }
    res.json({
      success: true,
      data: { community: updated.toPublic(String(req.authUser!._id)) },
    });
  } catch (err) {
    next(err);
  }
});

campusRouter.get('/intercollege-leaderboard', async (_req, res, next) => {
  try {
    const communities = await CommunityModel.find({});
    const rows = await Promise.all(
      communities.map(async (c) => {
        const members = await UserModel.find({ _id: { $in: c.memberIds } });
        const totalSolved = members.reduce((acc, m) => acc + (m.solvedProblems?.length ?? 0), 0);
        const avgRating =
          members.length > 0
            ? Math.round(members.reduce((acc, m) => acc + (m.rating ?? 1200), 0) / members.length)
            : 1200;
        return {
          communityId: String(c._id),
          name: c.name,
          collegeCode: c.collegeCode,
          memberCount: members.length,
          totalSolved,
          avgRating,
        };
      }),
    );
    rows.sort((a, b) => b.totalSolved - a.totalSolved || b.avgRating - a.avgRating);
    res.json({ success: true, data: { leaderboard: rows } });
  } catch (err) {
    next(err);
  }
});

campusRouter.get('/assignments', async (_req, res, next) => {
  try {
    const docs = await AssignmentModel.find({}).sort({ dueDate: 1 }).limit(30);
    res.json({ success: true, data: { assignments: docs.map((d) => d.toPublic()) } });
  } catch (err) {
    next(err);
  }
});

campusRouter.post(
  '/assignments',
  requireRole('educator', 'admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z
        .object({
          title: z.string().min(3).max(140),
          communityId: z.string().min(1),
          problemSlugs: z.array(z.string().min(1)).min(1).max(15),
          dueDate: z.string().datetime(),
        })
        .parse(req.body);
      const created = await AssignmentModel.create({
        title: body.title,
        communityId: body.communityId,
        educatorId: req.authUser!._id,
        educatorName: req.authUser!.name,
        problemSlugs: body.problemSlugs,
        dueDate: new Date(body.dueDate),
      });
      res.status(201).json({ success: true, data: { assignment: created.toPublic() } });
    } catch (err) {
      next(err);
    }
  },
);

campusRouter.get('/profile-card', async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = req.authUser!;
    const communities = await CommunityModel.find({ memberIds: user._id });
    res.json({
      success: true,
      data: {
        card: {
          name: user.name,
          role: user.role,
          solvedCount: user.solvedProblems?.length ?? 0,
          streakCount: user.streakCount ?? 0,
          rating: user.rating ?? 1200,
          communities: communities.map((c) => c.collegeCode),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

campusRouter.post(
  '/plagiarism/scan',
  requireRole('educator', 'moderator', 'admin'),
  async (req, res, next) => {
    try {
      const body = z
        .object({
          problemSlug: z.string().min(1),
          contestId: z.string().optional(),
          threshold: z.number().min(0.4).max(0.99).default(0.72),
        })
        .parse(req.body);

      const filter: Record<string, unknown> = {
        problemSlug: body.problemSlug,
        judgeType: 'standard',
      };
      if (body.contestId) {
        filter['contestId'] = body.contestId;
      }

      const submissions = await SubmissionModel.find(filter).sort({ createdAt: -1 }).limit(100);
      // Keep latest submission per distinct user
      const byUser = new Map<string, (typeof submissions)[number]>();
      for (const s of submissions) {
        const uid = String(s.userId);
        if (!byUser.has(uid)) byUser.set(uid, s);
      }
      const uniqueSubs = Array.from(byUser.values());
      const userIds = uniqueSubs.map((s) => s.userId);
      const users = await UserModel.find({ _id: { $in: userIds } });
      const userNameMap = new Map(users.map((u) => [String(u._id), u.name]));

      const kGramCache = new Map<string, Set<string>>(
        uniqueSubs.map((s) => [String(s._id), extractKGrams(s.sourceCode)]),
      );

      const createdReports = [];
      for (let i = 0; i < uniqueSubs.length; i++) {
        for (let j = i + 1; j < uniqueSubs.length; j++) {
          const subA = uniqueSubs[i]!;
          const subB = uniqueSubs[j]!;
          const setA = kGramCache.get(String(subA._id))!;
          const setB = kGramCache.get(String(subB._id))!;
          const { score, intersection } = jaccardSimilarity(setA, setB);
          if (score >= body.threshold) {
            const report = await PlagiarismReportModel.create({
              contestId: body.contestId,
              problemSlug: body.problemSlug,
              similarityScore: score,
              matchedTokensCount: intersection,
              // Always flagged for human review; never auto-marked guilty
              status: 'pending_review',
              submissionAId: subA._id,
              submissionBId: subB._id,
              userAId: subA.userId,
              userBId: subB.userId,
              userAName: userNameMap.get(String(subA.userId)) ?? 'Student A',
              userBName: userNameMap.get(String(subB.userId)) ?? 'Student B',
            });
            createdReports.push(report.toPublic());
          }
        }
      }

      res.status(201).json({
        success: true,
        data: {
          scannedUsers: uniqueSubs.length,
          flaggedReports: createdReports,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

campusRouter.get('/reports', async (req: AuthenticatedRequest, res, next) => {
  try {
    const isStaff = ['educator', 'moderator', 'admin'].includes(req.authUser!.role);
    const filter = isStaff
      ? {}
      : { $or: [{ userAId: req.authUser!._id }, { userBId: req.authUser!._id }] };
    const reports = await PlagiarismReportModel.find(filter).sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, data: { reports: reports.map((r) => r.toPublic()) } });
  } catch (err) {
    next(err);
  }
});

campusRouter.post('/reports/:id/appeal', async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = z.object({ appealNote: z.string().min(5).max(2000) }).parse(req.body);
    const report = await PlagiarismReportModel.findById(req.params['id']);
    if (!report) {
      throw new HttpError(404, 'REPORT_NOT_FOUND', 'Plagiarism report not found');
    }
    const uid = String(req.authUser!._id);
    if (String(report.userAId) !== uid && String(report.userBId) !== uid) {
      throw new HttpError(403, 'FORBIDDEN', 'Only implicated participants may submit an appeal');
    }
    report.appealNote = body.appealNote;
    await report.save();
    res.json({ success: true, data: { report: report.toPublic() } });
  } catch (err) {
    next(err);
  }
});

campusRouter.patch(
  '/reports/:id/review',
  requireRole('moderator', 'admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z
        .object({
          status: z.enum(['cleared', 'confirmed']),
          reviewerNote: z.string().min(3).max(2000),
        })
        .parse(req.body);
      const report = await PlagiarismReportModel.findByIdAndUpdate(
        req.params['id'],
        {
          $set: {
            status: body.status,
            reviewerNote: body.reviewerNote,
            reviewedBy: req.authUser!._id,
          },
        },
        { new: true },
      );
      if (!report) {
        throw new HttpError(404, 'REPORT_NOT_FOUND', 'Plagiarism report not found');
      }
      res.json({ success: true, data: { report: report.toPublic() } });
    } catch (err) {
      next(err);
    }
  },
);
