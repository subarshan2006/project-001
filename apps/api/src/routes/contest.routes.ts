import { Router } from 'express';
import { z } from 'zod';
import type { ContestLeaderboardEntry } from '@codelens/shared-types';
import { ensureProblemBankSeeded } from '../data/seedProblems.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { BattleModel } from '../models/Battle.js';
import { ContestModel } from '../models/Contest.js';
import { ContestAwardModel } from '../models/ContestAward.js';
import { SubmissionModel } from '../models/Submission.js';
import { UserModel } from '../models/User.js';
import { judgeProblemSubmission } from '../services/judge.service.js';

const CreateContestSchema = z.object({
  slug: z
    .string()
    .min(3)
    .max(80)
    .regex(/^[a-z0-9-]+$/),
  title: z.string().min(3).max(140),
  type: z.enum(['weekly', 'private']).default('private'),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  problemSlugs: z.array(z.string().min(1)).min(1).max(10),
  allowAiMentor: z.boolean().default(false),
});

const ContestSubmitSchema = z.object({
  problemSlug: z.string().min(1),
  sourceCode: z.string().max(102400).optional(),
  predictedOutput: z.string().max(32768).optional(),
});

async function ensureDefaultWeeklyContest(userId: string): Promise<void> {
  const count = await ContestModel.countDocuments();
  if (count > 0) return;
  await ensureProblemBankSeeded();
  const now = Date.now();
  await ContestModel.updateOne(
    { slug: 'codelens-weekly-1' },
    {
      $setOnInsert: {
        slug: 'codelens-weekly-1',
        title: 'CodeLens Weekly DSA Challenge #1',
        type: 'weekly',
        startTime: new Date(now - 3_600_000),
        endTime: new Date(now + 7 * 86_400_000),
        problemSlugs: ['two-sum-indices', 'sliding-window-max-k', 'knapsack-01-max'],
        allowAiMentor: false,
        participantIds: [],
        createdBy: userId,
      },
    },
    { upsert: true },
  );
}

export const contestRouter = Router();

contestRouter.use(requireAuth);

contestRouter.get('/battles', async (_req, res, next) => {
  try {
    const battles = await BattleModel.find({}).sort({ createdAt: -1 }).limit(25);
    res.json({ success: true, data: { battles: battles.map((b) => b.toPublic()) } });
  } catch (err) {
    next(err);
  }
});

contestRouter.post('/battles', async (req: AuthenticatedRequest, res, next) => {
  try {
    await ensureProblemBankSeeded();
    const body = z.object({ problemSlug: z.string().min(1) }).parse(req.body);
    const battle = await BattleModel.create({
      problemSlug: body.problemSlug,
      status: 'waiting',
      playerOneId: req.authUser!._id,
      playerOneName: req.authUser!.name,
    });
    res.status(201).json({ success: true, data: { battle: battle.toPublic() } });
  } catch (err) {
    next(err);
  }
});

contestRouter.post('/battles/:battleId/join', async (req: AuthenticatedRequest, res, next) => {
  try {
    const battle = await BattleModel.findById(req.params['battleId']);
    if (!battle) {
      throw new HttpError(404, 'BATTLE_NOT_FOUND', '1v1 Battle not found');
    }
    if (battle.status !== 'waiting') {
      throw new HttpError(409, 'BATTLE_ALREADY_STARTED', 'Battle is no longer open to join');
    }
    if (String(battle.playerOneId) === String(req.authUser!._id)) {
      throw new HttpError(400, 'CANNOT_SELF_JOIN', 'Cannot join your own waiting battle');
    }
    battle.playerTwoId = req.authUser!._id;
    battle.playerTwoName = req.authUser!.name;
    battle.status = 'active';
    await battle.save();
    res.json({ success: true, data: { battle: battle.toPublic() } });
  } catch (err) {
    next(err);
  }
});

contestRouter.post('/battles/:battleId/submit', async (req: AuthenticatedRequest, res, next) => {
  try {
    const battle = await BattleModel.findById(req.params['battleId']);
    if (!battle) {
      throw new HttpError(404, 'BATTLE_NOT_FOUND', '1v1 Battle not found');
    }
    if (battle.status === 'completed') {
      throw new HttpError(409, 'BATTLE_ENDED', '1v1 Battle already has a winner');
    }
    const uid = String(req.authUser!._id);
    if (String(battle.playerOneId) !== uid && String(battle.playerTwoId ?? '') !== uid) {
      throw new HttpError(403, 'NOT_IN_BATTLE', 'You are not a participant of this battle');
    }
    const body = z.object({ sourceCode: z.string().min(1).max(102400) }).parse(req.body);
    const submission = await judgeProblemSubmission({
      userId: uid,
      problemSlug: battle.problemSlug,
      sourceCode: body.sourceCode,
    });
    if (submission.verdict === 'Accepted' && !battle.winnerId) {
      battle.winnerId = req.authUser!._id;
      battle.status = 'completed';
      await battle.save();
    }
    res.status(201).json({
      success: true,
      data: {
        submission: submission.toPublic(),
        battle: battle.toPublic(),
      },
    });
  } catch (err) {
    next(err);
  }
});

contestRouter.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    await ensureDefaultWeeklyContest(String(req.authUser!._id));
    const contests = await ContestModel.find({}).sort({ startTime: -1 }).limit(30);
    const uid = String(req.authUser!._id);
    res.json({
      success: true,
      data: {
        contests: contests.map((c) => c.toPublic(uid)),
      },
    });
  } catch (err) {
    next(err);
  }
});

contestRouter.post('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    await ensureProblemBankSeeded();
    const body = CreateContestSchema.parse(req.body);
    if (
      body.type === 'weekly' &&
      !['educator', 'problem_setter', 'admin'].includes(req.authUser!.role)
    ) {
      throw new HttpError(
        403,
        'FORBIDDEN',
        'Only staff/admin can publish official weekly contests',
      );
    }
    const start = new Date(body.startTime);
    const end = new Date(body.endTime);
    if (end.getTime() <= start.getTime()) {
      throw new HttpError(400, 'INVALID_WINDOW', 'endTime must be strictly after startTime');
    }
    const created = await ContestModel.create({
      slug: body.slug,
      title: body.title,
      type: body.type,
      startTime: start,
      endTime: end,
      problemSlugs: body.problemSlugs,
      allowAiMentor: body.allowAiMentor,
      participantIds: [req.authUser!._id],
      createdBy: req.authUser!._id,
    });
    res.status(201).json({
      success: true,
      data: { contest: created.toPublic(String(req.authUser!._id)) },
    });
  } catch (err) {
    next(err);
  }
});

contestRouter.post('/:id/register', async (req: AuthenticatedRequest, res, next) => {
  try {
    const contest = await ContestModel.findByIdAndUpdate(
      req.params['id'],
      { $addToSet: { participantIds: req.authUser!._id } },
      { new: true },
    );
    if (!contest) {
      throw new HttpError(404, 'CONTEST_NOT_FOUND', 'Contest not found');
    }
    res.json({
      success: true,
      data: { contest: contest.toPublic(String(req.authUser!._id)) },
    });
  } catch (err) {
    next(err);
  }
});

contestRouter.post('/:id/submit', async (req: AuthenticatedRequest, res, next) => {
  try {
    // EC-12-03: Capture trusted server receipt timestamp immediately (start inclusive, end exclusive)
    const receivedAt = Date.now();
    const contest = await ContestModel.findById(req.params['id']);
    if (!contest) {
      throw new HttpError(404, 'CONTEST_NOT_FOUND', 'Contest not found');
    }

    if (receivedAt < contest.startTime.getTime() || receivedAt >= contest.endTime.getTime()) {
      throw new HttpError(
        403,
        'CONTEST_CLOSED',
        'Submissions are locked outside the official server contest window',
      );
    }

    const body = ContestSubmitSchema.parse(req.body);
    if (!contest.problemSlugs.includes(body.problemSlug)) {
      throw new HttpError(400, 'PROBLEM_NOT_IN_CONTEST', 'Problem is not part of this contest');
    }

    const uid = String(req.authUser!._id);
    if (!contest.participantIds.some((id) => String(id) === uid)) {
      contest.participantIds.push(req.authUser!._id);
      await contest.save();
    }

    const submission = await judgeProblemSubmission({
      userId: uid,
      problemSlug: body.problemSlug,
      sourceCode: body.sourceCode,
      predictedOutput: body.predictedOutput,
      contestId: String(contest._id),
    });

    // EC-11-02: Enforce unique score award via ContestAward unique index so concurrent retries never double-credit
    if (submission.verdict === 'Accepted') {
      try {
        await ContestAwardModel.create({
          contestId: String(contest._id),
          userId: uid,
          problemSlug: body.problemSlug,
          pointsAwarded: 15,
        });
        await UserModel.updateOne({ _id: uid }, { $inc: { rating: 15 } });
      } catch {
        // Duplicate award ignored safely
      }
    }

    res.status(201).json({
      success: true,
      data: { submission: submission.toPublic() },
    });
  } catch (err) {
    next(err);
  }
});

contestRouter.get('/:id/leaderboard', async (req, res, next) => {
  try {
    const contest = await ContestModel.findById(req.params['id']);
    if (!contest) {
      throw new HttpError(404, 'CONTEST_NOT_FOUND', 'Contest not found');
    }

    const subs = await SubmissionModel.find({ contestId: String(contest._id) }).sort({
      createdAt: 1,
    });
    const users = await UserModel.find({ _id: { $in: contest.participantIds } });
    const userById = new Map(users.map((u) => [String(u._id), u]));

    const perUser = new Map<
      string,
      { solved: Set<string>; wrongBeforeAc: Map<string, number>; penaltyMin: number }
    >();

    for (const s of subs) {
      const uid = String(s.userId);
      const entry = perUser.get(uid) ?? {
        solved: new Set<string>(),
        wrongBeforeAc: new Map<string, number>(),
        penaltyMin: 0,
      };
      if (!entry.solved.has(s.problemSlug)) {
        if (s.verdict === 'Accepted') {
          entry.solved.add(s.problemSlug);
          const elapsedMin = Math.max(
            0,
            Math.round((s.createdAt.getTime() - contest.startTime.getTime()) / 60_000),
          );
          const wrongPen = (entry.wrongBeforeAc.get(s.problemSlug) ?? 0) * 10;
          entry.penaltyMin += elapsedMin + wrongPen;
        } else {
          entry.wrongBeforeAc.set(s.problemSlug, (entry.wrongBeforeAc.get(s.problemSlug) ?? 0) + 1);
        }
      }
      perUser.set(uid, entry);
    }

    const leaderboard: ContestLeaderboardEntry[] = contest.participantIds.map((pid) => {
      const uid = String(pid);
      const user = userById.get(uid);
      const stats = perUser.get(uid);
      const solvedCount = stats?.solved.size ?? 0;
      const totalPenaltyMin = stats?.penaltyMin ?? 0;
      return {
        userId: uid,
        userName: user?.name ?? 'Participant',
        rating: user?.rating ?? 1200,
        solvedCount,
        totalPenaltyMin,
        totalScore: solvedCount * 100,
      };
    });

    leaderboard.sort(
      (a, b) =>
        b.solvedCount - a.solvedCount ||
        a.totalPenaltyMin - b.totalPenaltyMin ||
        b.rating - a.rating,
    );

    res.json({ success: true, data: { leaderboard } });
  } catch (err) {
    next(err);
  }
});
