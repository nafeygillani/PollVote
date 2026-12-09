import { Router } from 'express';
import mongoose from 'mongoose';
import { Poll, Question, Vote } from '../models/index.js';
import requireDB from '../middleware/requireDB.js';
import { optionalAuth, requireAuth, requireOrganizer, requireVerified } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';
import { parsePollFields, parseQuestions } from '../services/pollInput.js';
import { castVote } from '../services/voting.js';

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

/** Closing time must follow the opening time, and be in the future when going live. */
function checkTimes(opensAt, closesAt, requireFuture) {
  if (!closesAt) throw new ApiError(400, 'Validation failed', { closesAt: 'A closing time is required' });
  if (opensAt && closesAt <= opensAt) {
    throw new ApiError(400, 'Validation failed', { closesAt: 'Closing time must be after the opening time' });
  }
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

function listQuery(filter) {
  return (
    Poll.find(filter)
      .sort({ createdAt: -1 })
      .populate('organizer', 'name department')
      // virtual populate needs the foreignField (poll) selected to match docs
      .populate({ path: 'questions', select: '_id poll' })
  );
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

// GET /api/polls – published polls, newest first
router.get(
  '/',
  asyncRoute(async (req, res) => {
    const polls = await listQuery({ isPublished: true });
    res.json({ data: polls.map(toListItem) });
  })
);

// GET /api/polls/mine – every poll the signed-in organizer owns, drafts included
router.get(
  '/mine',
  requireAuth,
  requireOrganizer,
  asyncRoute(async (req, res) => {
    const polls = await listQuery({ organizer: req.user._id });
    res.json({ data: polls.map(toListItem) });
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
    const vote = await castVote(poll, req.user, req.body?.answers);
    const updated = await serializePoll(poll._id, req.user);
    res.status(201).json({
      data: { submittedAt: vote.submittedAt, resultsVisible: updated.resultsVisible, poll: updated },
    });
  })
);

export default router;
