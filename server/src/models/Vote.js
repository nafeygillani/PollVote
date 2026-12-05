import mongoose from 'mongoose';

const answerSchema = new mongoose.Schema(
  {
    question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
    optionIds: {
      type: [mongoose.Schema.Types.ObjectId],
      validate: {
        validator: (ids) => Array.isArray(ids) && ids.length > 0,
        message: 'Each answer must select at least one option',
      },
    },
  },
  { _id: false }
);

const voteSchema = new mongoose.Schema(
  {
    poll: { type: mongoose.Schema.Types.ObjectId, ref: 'Poll', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    answers: { type: [answerSchema], default: [] },
  },
  { timestamps: { createdAt: 'submittedAt', updatedAt: false } }
);

// One response per user per poll, enforced by MongoDB itself.
voteSchema.index({ poll: 1, user: 1 }, { unique: true });

export default mongoose.model('Vote', voteSchema);
