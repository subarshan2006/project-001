import { Router } from 'express';
import { z } from 'zod';
import { ensureProblemBankSeeded } from '../data/seedProblems.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { ProblemModel } from '../models/Problem.js';
import { SubmissionModel } from '../models/Submission.js';
import { UserModel } from '../models/User.js';
import {
  composeHarnessSource,
  judgeProblemSubmission,
  rejudgeSubmissionById,
} from '../services/judge.service.js';

const VisibleCaseSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(80),
  stdin: z.string().max(16384).default(''),
  expectedOutput: z.string().max(16384),
  explanation: z.string().max(1000).optional(),
});

const HiddenCaseSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(80),
  stdin: z.string().max(16384).default(''),
  expectedOutput: z.string().max(16384),
});

const CreateProblemSchema = z.object({
  slug: z
    .string()
    .min(3)
    .max(80)
    .regex(/^[a-z0-9-]+$/),
  title: z.string().min(3).max(140),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  topics: z.array(z.string().min(1).max(40)).min(1).max(8),
  challengeType: z
    .enum(['standard', 'function_signature', 'reverse_coding', 'predict_output'])
    .default('standard'),
  description: z.string().min(10).max(12000),
  constraints: z.array(z.string().min(1).max(200)).default([]),
  starterCode: z.string().min(5).max(50000),
  functionHarness: z.string().max(50000).optional(),
  referenceSolution: z.string().max(50000).optional(),
  visibleTestCases: z.array(VisibleCaseSchema).min(1).max(10),
  hiddenTestCases: z.array(HiddenCaseSchema).max(20).default([]),
  timeLimitMs: z.number().int().min(500).max(10000).default(2500),
  memoryLimitMb: z.number().int().min(64).max(256).default(128),
  comparatorPolicy: z
    .enum(['exact', 'token_whitespace', 'numeric_tolerance', 'pattern_strict_spaces'])
    .default('token_whitespace'),
  numericTolerance: z.number().positive().max(1).default(1e-6),
  isDailyChallenge: z.boolean().default(false),
});

const SubmitSolutionSchema = z.object({
  sourceCode: z.string().max(102400).optional(),
  predictedOutput: z.string().max(32768).optional(),
  contestId: z.string().max(64).optional(),
});

export const problemRouter = Router();

problemRouter.use(requireAuth);

problemRouter.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    await ensureProblemBankSeeded();

    const difficulty =
      typeof req.query['difficulty'] === 'string' ? req.query['difficulty'] : undefined;
    const topic = typeof req.query['topic'] === 'string' ? req.query['topic'] : undefined;
    const challengeType =
      typeof req.query['challengeType'] === 'string' ? req.query['challengeType'] : undefined;
    const search = typeof req.query['q'] === 'string' ? req.query['q'].trim() : undefined;
    const bookmarkedOnly = req.query['bookmarked'] === 'true';

    const filter: Record<string, unknown> = {};
    if (difficulty && ['easy', 'medium', 'hard'].includes(difficulty)) {
      filter['difficulty'] = difficulty;
    }
    if (topic && topic !== 'all') {
      filter['topics'] = topic;
    }
    if (
      challengeType &&
      ['standard', 'function_signature', 'reverse_coding', 'predict_output'].includes(challengeType)
    ) {
      filter['challengeType'] = challengeType;
    }
    if (search) {
      filter['$or'] = [
        { title: { $regex: search, $options: 'i' } },
        { slug: { $regex: search, $options: 'i' } },
        { topics: { $regex: search, $options: 'i' } },
      ];
    }

    const user = req.authUser!;
    const bookmarks = new Set(user.bookmarkedProblems ?? []);
    const solved = new Set(user.solvedProblems ?? []);

    if (bookmarkedOnly) {
      filter['slug'] = { $in: Array.from(bookmarks) };
    }

    const docs = await ProblemModel.find(filter).sort({ isDailyChallenge: -1, createdAt: 1 });
    const allTopicsDocs = await ProblemModel.distinct('topics');

    const items = docs.map((d) => d.toSummary(bookmarks.has(d.slug), solved.has(d.slug)));
    const daily = items.find((p) => p.isDailyChallenge) ?? items[0] ?? null;

    res.json({
      success: true,
      data: {
        problems: items,
        topics: allTopicsDocs.sort(),
        dailyChallenge: daily,
        totalCount: items.length,
        userStats: {
          solvedCount: solved.size,
          streakCount: user.streakCount ?? 0,
          bookmarkedCount: bookmarks.size,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

problemRouter.get('/:slug', async (req: AuthenticatedRequest, res, next) => {
  try {
    await ensureProblemBankSeeded();
    const doc = await ProblemModel.findOne({ slug: req.params['slug'] });
    if (!doc) {
      throw new HttpError(404, 'PROBLEM_NOT_FOUND', 'Problem not found');
    }
    const user = req.authUser!;
    const isBookmarked = (user.bookmarkedProblems ?? []).includes(doc.slug);
    const isSolved = (user.solvedProblems ?? []).includes(doc.slug);

    res.json({
      success: true,
      data: {
        problem: doc.toDetail(isBookmarked, isSolved),
      },
    });
  } catch (err) {
    next(err);
  }
});

problemRouter.post(
  '/',
  requireRole('problem_setter', 'admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = CreateProblemSchema.parse(req.body);
      const exists = await ProblemModel.findOne({ slug: body.slug });
      if (exists) {
        throw new HttpError(409, 'PROBLEM_EXISTS', 'A problem with this slug already exists');
      }
      const created = await ProblemModel.create({
        ...body,
        authorId: String(req.authUser!._id),
      });
      res.status(201).json({
        success: true,
        data: { problem: created.toDetail(false, false) },
      });
    } catch (err) {
      next(err);
    }
  },
);

problemRouter.patch(
  '/:slug',
  requireRole('problem_setter', 'admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = CreateProblemSchema.partial().parse(req.body);
      const updated = await ProblemModel.findOneAndUpdate(
        { slug: req.params['slug'] },
        { $set: body },
        { new: true },
      );
      if (!updated) {
        throw new HttpError(404, 'PROBLEM_NOT_FOUND', 'Problem not found');
      }
      res.json({
        success: true,
        data: { problem: updated.toDetail(false, false) },
      });
    } catch (err) {
      next(err);
    }
  },
);

problemRouter.post('/:slug/bookmark', async (req: AuthenticatedRequest, res, next) => {
  try {
    const slug = String(req.params['slug'] ?? '');
    const problem = await ProblemModel.findOne({ slug });
    if (!problem) {
      throw new HttpError(404, 'PROBLEM_NOT_FOUND', 'Problem not found');
    }
    const user = await UserModel.findById(req.authUser!._id);
    if (!user) {
      throw new HttpError(404, 'USER_NOT_FOUND', 'User not found');
    }
    const idx = user.bookmarkedProblems.indexOf(slug);
    let bookmarked: boolean;
    if (idx >= 0) {
      user.bookmarkedProblems.splice(idx, 1);
      bookmarked = false;
    } else {
      user.bookmarkedProblems.push(slug);
      bookmarked = true;
    }
    await user.save();

    res.json({
      success: true,
      data: {
        slug,
        bookmarked,
        bookmarkedProblems: user.bookmarkedProblems,
      },
    });
  } catch (err) {
    next(err);
  }
});

problemRouter.post('/:slug/prepare-run', async (req, res, next) => {
  try {
    const slug = String(req.params['slug'] ?? '');
    const body = z.object({ sourceCode: z.string().min(1).max(102400) }).parse(req.body);
    const problem = await ProblemModel.findOne({ slug }).select('+functionHarness');
    if (!problem) {
      throw new HttpError(404, 'PROBLEM_NOT_FOUND', 'Problem not found');
    }
    const assembled =
      problem.challengeType === 'function_signature' && problem.functionHarness
        ? composeHarnessSource(problem.functionHarness, body.sourceCode)
        : undefined;
    res.json({
      success: true,
      data: {
        runnableSource: assembled ? assembled.source : body.sourceCode,
        studentStartLine: assembled?.studentStartLine,
        firstStudentBodyLine: assembled?.firstStudentBodyLine,
      },
    });
  } catch (err) {
    next(err);
  }
});

problemRouter.post('/:slug/submit', async (req: AuthenticatedRequest, res, next) => {
  try {
    const slug = String(req.params['slug'] ?? '');
    const body = SubmitSolutionSchema.parse(req.body);
    const submission = await judgeProblemSubmission({
      userId: String(req.authUser!._id),
      problemSlug: slug,
      sourceCode: body.sourceCode,
      predictedOutput: body.predictedOutput,
      contestId: body.contestId,
    });
    const refreshedUser = await UserModel.findById(req.authUser!._id);
    res.status(201).json({
      success: true,
      data: {
        submission: submission.toPublic(),
        streakCount: refreshedUser?.streakCount ?? 0,
        solvedProblems: refreshedUser?.solvedProblems ?? [],
      },
    });
  } catch (err) {
    next(err);
  }
});

problemRouter.post(
  '/submissions/:id/rejudge',
  requireRole('problem_setter', 'admin'),
  async (req, res, next) => {
    try {
      const updated = await rejudgeSubmissionById(String(req.params['id'] ?? ''));
      res.json({ success: true, data: { submission: updated.toPublic() } });
    } catch (err) {
      next(err);
    }
  },
);

problemRouter.get('/:slug/submissions', async (req: AuthenticatedRequest, res, next) => {
  try {
    const slug = String(req.params['slug'] ?? '');
    const docs = await SubmissionModel.find({
      userId: req.authUser!._id,
      problemSlug: slug,
    })
      .sort({ createdAt: -1 })
      .limit(20);
    res.json({
      success: true,
      data: {
        submissions: docs.map((d) => d.toPublic()),
      },
    });
  } catch (err) {
    next(err);
  }
});
