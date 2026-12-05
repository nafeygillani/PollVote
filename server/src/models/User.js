import mongoose from 'mongoose';

export const ROLES = ['student', 'organizer', 'admin'];

const userSchema = new mongoose.Schema(
  {
    // Links the MongoDB profile to the Supabase Auth user (auth.users.id)
    supabaseId: { type: String, required: true, unique: true, index: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email address'],
    },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    role: { type: String, enum: ROLES, default: 'student' },
    isVerified: { type: Boolean, default: false },
    department: { type: String, trim: true, maxlength: 80 },
    avatarUrl: { type: String, trim: true },
  },
  { timestamps: true }
);

userSchema.methods.canManagePolls = function canManagePolls() {
  return this.role === 'organizer' || this.role === 'admin';
};

export default mongoose.model('User', userSchema);
