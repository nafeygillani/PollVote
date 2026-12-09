import { Router } from 'express';
import mongoose from 'mongoose';
import { Poll, Question, Vote } from '../models/index.js';
import requireDB from '../middleware/requireDB.js';
import { optionalAuth, requireAuth, requireOrganizer, requireVerified } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';
import { parsePollFields, parseQuestions } from '../services/pollInput.js';
import { castVote } from '../services/voting.js';
import { LIST_STATUSES, SORTS, baseFilter, parseListQuery, statusCondition } from '../services/pollQuery.js';

const router = Router();

router.use(requireDB);

// ---------- helpers ----------

const asyncRoute = (fn) => (req, res, next) => fn(req, res, next).catch(next);

async function loadPoll(id) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, 'Invalid poll id');
  const poll = await Poll.findById(id);
  if (!poll) throw new ApiError(404, 'Poll not found');
  return poll;
}

function canManage(poll, user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  const organizerId = poll.organizer?._id ?? poll.organizer;
  return String(organizerId) === String(user._id);
}

function assertCanManage(poll, user) {
  // 404 rather than 403 so other organizers can't probe for draft polls
  if (!canManage(poll, user)) throw new ApiError(404, 'Poll not found');
}

const MIN_DURATION_MS = 5 * 60_000; // 5 minutes
const MAX_DURATION_MS = 366 * 86_400_000; // about a year

/**
 * Closing rules: the poll must run for at least 5 minutes and at most a year,
 * and the closing time must be in the future when the poll goes live.
 */
function checkTimes(opensAt, closesAt, requireFuture) {
  const fail = (closes) => {
    throw new ApiError(400, 'Validation failed', { closesAt: closes });
  };
  if (!closesAt) fail('A closing time is required');
  if (opensAt && closesAt <= opensAt) fail('Closing time must be after the opening time');
  if (opensAt && closesAt - opensAt < MIN_DURATION_MS) fail('The poll must stay open for at least 5 minutes');
  if (opensAt && closesAt - opensAt > MAX_DURATION_MS) fail('A poll can stay open for at most a year');
  if (requireFuture && closesAt <= new Date()) {
    throw new ApiError(400, 'Validation failed', { closesAt: 'Closing time must be in the future' });
  }
}

function toListItem(poll) {
  const json = poll.toJSON();
  json.questionCount = json.questions?.length ?? 0;
  delete json.questions;
  return json;
}

/**
 * One page of polls in `scope` plus per-status counts for the filter tabs.
 * The counts ignore the status filter but respect type and search.
 */
async function listPolls(scope, query, options) {
  const params = parseListQuery(query, options);
  const now = new Date();
  const base = baseFilter(scope, params);
  const filter = params.status ? { ...base, ...statusCondition(params.status, now) } : base;

  const [polls, total, all, ...statusCounts] = await Promise.all([
    Poll.find(filter)
      .sort(SORTS[params.sort])
      .skip((params.page - 1) * params.limit)
      .limit(params.limit)
      .populate('organizer', 'name department')
      // virtual populate needs the foreignField (poll) selected to match docs
      .populate({ path: 'questions', select: '_id poll' }),
    Poll.countDocuments(filter),
    Poll.countDocuments(base),
    ...options.statuses.map((s) => Poll.countDocuments({ ...base, ...statusCondition(s, now) })),
  ]);

  const counts = { all };
  options.statuses.forEach((s, i) => {
    counts[s] = statusCounts[i];
  });

  return {
    data: polls.map(toListItem),
    meta: {
      total,
      page: params.page,
      limit: params.limit,
      pages: Math.max(1, Math.ceil(total / params.limit)),
      counts,
    },
  };
}

/** Full poll for one viewer: adds their vote and hides counts they may not see yet. */
async function serializePoll(pollId, user) {
  const poll = await Poll.findById(pollId).populate('organizer', 'name department').populate('questions');
  const json = poll.toJSON();
  const manage = canManage(poll, user);

  const vote = user ? await Vote.findOne({ poll: poll._id, user: user._id }).lean() : null;
  const resultsVisible =
    manage ||
    poll.status === 'closed' ||
    poll.resultsVisibility === 'always' ||
    (poll.resultsVisibility === 'after_vote' && Boolean(vote));

  if (!resultsVisible) {
    for (const q of json.questions || []) {
      delete q.totalVotes;
      for (const o of q.options) delete o.voteCount;
    }
  }

  return Object.assign(json, {
    canManage: manage,
    resultsVisible,
    hasVoted: Boolean(vote),
    myVote: vote && {
      submittedAt: vote.submittedAt,
      answers: vote.answers.map((a) => ({ question: String(a.question), optionIds: a.optionIds.map(String) })),
    },
  });
}

// ---------- reads ----------

const PUBLIC_STATUSES = LIST_STATUSES.filter((s) => s !== 'draft');

// GET /api/polls?status=&type=&q=&sort=&page=&limit= – published polls
router.get(
  '/',
  asyncRoute(async (req, res) => {
    res.json(await listPolls({ isPublished: true }, req.query, { statuses: PUBLIC_STATUSES }));
  })
);

// GET /api/polls/mine – every poll the signed-in organizer owns, drafts included
router.get(
  '/mine',
  requireAuth,
  requireOrganizer,
  asyncRoute(async (req, res) => {
    // Organizers rarely have many polls, so the dashboard gets up to 100 at once
    const scope = { organizer: req.user._id };
    res.json(await listPolls(scope, req.query, { statuses: LIST_STATUSES, defaultLimit: 100, maxLimit: 100 }));
  })
);

// GET /api/polls/:id – poll with questions; drafts only for their organizer
router.get(
  '/:id',
  optionalAuth,
  asyncRoute(async (req, res) => {
    const poll = await loadPoll(req.params.id);
    if (!poll.isPublished && !canManage(poll, req.user)) throw new ApiError(404, 'Poll not found');
    res.json({ data: await serializePoll(poll._id, req.user) });
  })
);

// ---------- organizer CRUD ----------

// POST /api/polls – create a poll and its questions
router.post(
  '/',
  requireAuth,
  requireOrganizer,
  asyncRoute(async (req, res) => {
    const fields = parsePollFields(req.body || {});
    if (!fields.title) throw new ApiError(400, 'Validation failed', { title: 'Title is required' });
    const questions = parseQuestions(req.body.questions);

    const opensAt = fields.opensAt || new Date();
    checkTimes(opensAt, fields.closesAt, fields.isPublished === true);

    let poll;
    await mongoose.connection.transaction(async (session) => {
      [poll] = await Poll.create([{ ...fields, opensAt, organizer: req.user._id }], { session });
      await Question.insertMany(
        questions.map((q) => ({ ...q, poll: poll._id })),
        { session }
      );
    });

    res.status(201).json({ data: await serializePoll(poll._id, req.user) });
  })
);

// PATCH /api/polls/:id – edit details, timing, publish state or (before any votes) questions
router.patch(
  '/:id',
  requireAuth,
  requireOrganizer,
  asyncRoute(async (req, res) => {
    const poll = await loadPoll(req.params.id);
    assertCanManage(poll, req.user);
    if (poll.status === 'closed') {
      throw new ApiError(409, 'This poll has closed, so it can no longer be edited');
    }

    const body = req.body || {};
    const fields = parsePollFields(body);
    const hasResponses = poll.totalResponses > 0 || Boolean(await Vote.exists({ poll: poll._id }));

    if (hasResponses) {
      if (body.questions !== undefined) {
        throw new ApiError(409, 'Questions can’t be changed once people have responded');
      }
      if (fields.opensAt && fields.opensAt.getTime() !== poll.opensAt.getTime()) {
        throw new ApiError(409, 'The opening time can’t be changed once people have responded');
      }
      if (fields.isPublished === false) {
        throw new ApiError(409, 'A poll with responses can’t be moved back to draft');
      }
    }

    const questions = body.questions !== undefined ? parseQuestions(body.questions) : null;
    const wasPublished = poll.isPublished;
    const closesChanged = fields.closesAt && fields.closesAt.getTime() !== poll.closesAt.getTime();

    poll.set(fields);
    checkTimes(poll.opensAt, poll.closesAt, poll.isPublished && (closesChanged || !wasPublished));

    await mongoose.connection.transaction(async (session) => {
      await poll.save({ session });
      if (questions) {
        await Question.deleteMany({ poll: poll._id }, { session });
        await Question.insertMany(
          questions.map((q) => ({ ...q, poll: poll._id })),
          { session }
        );
      }
    });

    res.json({ data: await serializePoll(poll._id, req.user) });
  })
);

// POST /api/polls/:id/close – end voting now
router.post(
  '/:id/close',
  requireAuth,
  requireOrganizer,
  asyncRoute(async (req, res) => {
    const poll = await loadPoll(req.params.id);
    assertCanManage(poll, req.user);
    if (poll.status !== 'open') throw new ApiError(409, 'Only open polls can be closed early');

    poll.closesAt = new Date();
    await poll.save();
    res.json({ data: await serializePoll(poll._id, req.user) });
  })
);

// DELETE /api/polls/:id – remove the poll, its questions and its votes
router.delete(
  '/:id',
  requireAuth,
  requireOrganizer,
  asyncRoute(async (req, res) => {
    const poll = await loadPoll(req.params.id);
    assertCanManage(poll, req.user);

    await mongoose.connection.transaction(async (session) => {
      await Vote.deleteMany({ poll: poll._id }, { session });
      await Question.deleteMany({ poll: poll._id }, { session });
      await Poll.deleteOne({ _id: poll._id }, { session });
    });

    res.status(204).end();
  })
);

// ---------- voting ----------

// POST /api/polls/:id/votes – submit one response (verified users only)
router.post(
  '/:id/votes',
  requireAuth,
  requireVerified,
  asyncRoute(async (req, res) => {
    const poll = await loadPoll(req.params.id);
    // Drafts are invisible to everyone but their organizer, so don't confirm they exist
    if (!poll.isPublished) throw new ApiError(404, 'Poll not found');
    const vote = await castVote(poll, req.user, req.body?.answers);
    const updated = await serializePoll(poll._id, req.user);
    res.status(201).json({
      data: { submittedAt: vote.submittedAt, resultsVisible: updated.resultsVisible, poll: updated },
    });
  })
);

export default router;
