import { Router } from 'express';
import mongoose from 'mongoose';
import { Poll } from '../models/index.js';
import requireDB from '../middleware/requireDB.js';
import { ApiError } from '../middleware/errorHandler.js';

const router = Router();

router.use(requireDB);

// GET /api/polls – published polls, newest first (read-only in Module 1)
router.get('/', async (req, res, next) => {
  try {
    const polls = await Poll.find({ isPublished: true })
      .sort({ createdAt: -1 })
      .populate('organizer', 'name department')
      // virtual populate needs the foreignField (poll) selected to match docs
      .populate({ path: 'questions', select: '_id poll' });

    res.json({
      data: polls.map((p) => {
        const json = p.toJSON();
        json.questionCount = json.questions?.length ?? 0;
        delete json.questions;
        return json;
      }),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/polls/:id – poll with its questions
router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'Invalid poll id');

    const poll = await Poll.findById(req.params.id)
      .populate('organizer', 'name department')
      .populate('questions');

    if (!poll || !poll.isPublished) throw new ApiError(404, 'Poll not found');
    res.json({ data: poll });
  } catch (err) {
    next(err);
  }
});

// Write routes (create / update / delete / vote) are implemented in Module 2.

export default router;
