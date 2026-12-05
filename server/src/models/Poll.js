import mongoose from 'mongoose';

export const POLL_TYPES = ['election', 'survey'];
export const RESULTS_VISIBILITY = ['always', 'after_vote', 'after_close'];

const pollSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 140 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    type: { type: String, enum: POLL_TYPES, default: 'survey' },
    organizer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    opensAt: { type: Date, default: Date.now },
    closesAt: {
      type: Date,
      required: true,
      validate: {
        validator(value) {
          return !this.opensAt || value > this.opensAt;
        },
        message: 'closesAt must be after opensAt',
      },
    },
    isPublished: { type: Boolean, default: false },
    resultsVisibility: { type: String, enum: RESULTS_VISIBILITY, default: 'after_vote' },
    // Optional restriction, e.g. ["university.edu"]; empty = any verified user
    allowedEmailDomains: [{ type: String, lowercase: true, trim: true }],
    totalResponses: { type: Number, default: 0, min: 0 },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

/**
 * Status is derived from dates rather than stored, so it can never go stale.
 * draft    – not yet published
 * upcoming – published but opensAt is in the future
 * open     – accepting responses
 * closed   – closesAt has passed
 */
pollSchema.virtual('status').get(function status() {
  const now = new Date();
  if (!this.isPublished) return 'draft';
  if (this.closesAt && now >= this.closesAt) return 'closed';
  if (this.opensAt && now < this.opensAt) return 'upcoming';
  return 'open';
});

pollSchema.virtual('questions', {
  ref: 'Question',
  localField: '_id',
  foreignField: 'poll',
  options: { sort: { order: 1 } },
});

pollSchema.methods.isAcceptingVotes = function isAcceptingVotes() {
  return this.status === 'open';
};

pollSchema.index({ isPublished: 1, closesAt: 1 });
pollSchema.index({ title: 'text', description: 'text' });

export default mongoose.model('Poll', pollSchema);
