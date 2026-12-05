import mongoose from 'mongoose';

export const QUESTION_TYPES = ['single', 'multiple'];

const optionSchema = new mongoose.Schema({
  text: { type: String, required: true, trim: true, maxlength: 200 },
  voteCount: { type: Number, default: 0, min: 0 },
});

const questionSchema = new mongoose.Schema(
  {
    poll: { type: mongoose.Schema.Types.ObjectId, ref: 'Poll', required: true, index: true },
    text: { type: String, required: true, trim: true, maxlength: 300 },
    type: { type: String, enum: QUESTION_TYPES, default: 'single' },
    options: {
      type: [optionSchema],
      validate: {
        validator: (opts) => Array.isArray(opts) && opts.length >= 2 && opts.length <= 20,
        message: 'A question needs between 2 and 20 options',
      },
    },
    order: { type: Number, default: 0 },
    isRequired: { type: Boolean, default: true },
    // Only meaningful for "multiple" questions; null = no limit
    maxSelections: { type: Number, min: 1, default: null },
  },
  { timestamps: true }
);

questionSchema.virtual('totalVotes').get(function totalVotes() {
  // options may be absent when a query selects only some fields
  return (this.options || []).reduce((sum, o) => sum + (o.voteCount || 0), 0);
});

questionSchema.set('toJSON', { virtuals: true });
questionSchema.index({ poll: 1, order: 1 });

export default mongoose.model('Question', questionSchema);
