import mongoose from 'mongoose';
import { Poll, Question, Vote } from '../models/index.js';
import { ApiError } from '../middleware/errorHandler.js';

const STATUS_MESSAGES = {
  draft: 'This poll has not been published',
  upcoming: 'This poll is not open yet',
  closed: 'This poll has closed',
};

export function emailAllowed(poll, email) {
  const domains = poll.allowedEmailDomains || [];
  if (!domains.length) return true;
  const domain = email.split('@')[1]?.toLowerCase() || '';
  return domains.some((d) => domain === d || domain.endsWith(`.${d}`));
}

/**
 * Checks a ballot against the poll's questions and returns clean answers:
 * [{ question, optionIds }] with ids as strings.
 */
export function validateBallot(questions, rawAnswers) {
  if (!Array.isArray(rawAnswers)) throw new ApiError(400, 'answers must be a list');

  const byId = new Map(questions.map((q) => [String(q._id), q]));
  const seen = new Set();
  const answers = [];

  for (const raw of rawAnswers) {
    const qid = String(raw?.question ?? '');
    const question = byId.get(qid);
    if (!question) throw new ApiError(400, 'An answer refers to a question that is not in this poll');
    if (seen.has(qid)) throw new ApiError(400, 'Each question can only be answered once');
    seen.add(qid);

    const optionIds = [...new Set((Array.isArray(raw.optionIds) ? raw.optionIds : []).map(String))];
    if (!optionIds.length) continue; // an empty answer counts as skipped

    const valid = new Set(question.options.map((o) => String(o._id)));
    if (optionIds.some((id) => !valid.has(id))) {
      throw new ApiError(400, `Invalid option for "${question.text}"`);
    }
    if (question.type === 'single' && optionIds.length > 1) {
      throw new ApiError(400, `"${question.text}" allows only one choice`);
    }
    if (question.type === 'multiple' && question.maxSelections && optionIds.length > question.maxSelections) {
      throw new ApiError(400, `"${question.text}" allows at most ${question.maxSelections} choices`);
    }
    answers.push({ question: qid, optionIds });
  }

  const missing = questions.filter((q) => q.isRequired !== false && !answers.some((a) => a.question === String(q._id)));
  if (missing.length) {
    throw new ApiError(400, 'Please answer every required question', {
      missing: missing.map((q) => String(q._id)),
    });
  }
  return answers;
}

/**
 * Records one response for a user. The vote, the option counters and the
 * poll's response count are written in a single transaction, and the unique
 * {poll, user} index means a second ballot can never be stored.
 */
export async function castVote(poll, user, rawAnswers) {
  const status = poll.status;
  if (status !== 'open') throw new ApiError(403, STATUS_MESSAGES[status] || 'This poll is not accepting votes');
  if (!emailAllowed(poll, user.email)) {
    throw new ApiError(403, `This poll is only open to ${poll.allowedEmailDomains.map((d) => `@${d}`).join(', ')} accounts`);
  }

  const questions = await Question.find({ poll: poll._id });
  const answers = validateBallot(questions, rawAnswers);

  if (await Vote.exists({ poll: poll._id, user: user._id })) {
    throw new ApiError(409, 'You have already responded to this poll');
  }

  let vote;
  try {
    await mongoose.connection.transaction(async (session) => {
      [vote] = await Vote.create([{ poll: poll._id, user: user._id, answers }], { session });
      for (const a of answers) {
        await Question.updateOne(
          { _id: a.question },
          { $inc: { 'options.$[o].voteCount': 1 } },
          { arrayFilters: [{ 'o._id': { $in: a.optionIds.map((id) => new mongoose.Types.ObjectId(id)) } }], session }
        );
      }
      await Poll.updateOne({ _id: poll._id }, { $inc: { totalResponses: 1 } }, { session });
    });
  } catch (err) {
    if (err.code === 11000) throw new ApiError(409, 'You have already responded to this poll');
    throw err;
  }
  return vote;
}
