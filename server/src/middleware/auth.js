import env from '../config/env.js';
import { User } from '../models/index.js';
import { isAuthConfigured, verifyAccessToken } from '../services/authProvider.js';
import { ApiError } from './errorHandler.js';

const SELF_SERVICE_ROLES = ['student', 'organizer'];

function readBearer(req) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

/**
 * Finds or creates the MongoDB profile for a Supabase user and keeps
 * email, verification status and admin role in sync.
 */
async function syncUser(authUser) {
  const email = authUser.email.toLowerCase();
  const meta = authUser.user_metadata || {};
  const isVerified = Boolean(authUser.email_confirmed_at || authUser.confirmed_at);
  const isAdmin = env.adminEmails.includes(email);

  let user = await User.findOne({ supabaseId: authUser.id });

  if (!user) {
    // The role picked at sign-up is only read once, when the profile is created.
    const role = isAdmin ? 'admin' : SELF_SERVICE_ROLES.includes(meta.role) ? meta.role : 'student';
    try {
      user = await User.create({
        supabaseId: authUser.id,
        email,
        name: (meta.name || email.split('@')[0]).slice(0, 80),
        role,
        isVerified,
      });
    } catch (err) {
      // Two requests can race to create the same profile; use the winner's.
      if (err.code !== 11000) throw err;
      user = await User.findOne({ supabaseId: authUser.id });
      if (!user) throw new ApiError(409, 'An account with this email already exists');
    }
    return user;
  }

  let changed = false;
  if (user.email !== email) (user.email = email), (changed = true);
  if (user.isVerified !== isVerified) (user.isVerified = isVerified), (changed = true);
  if (isAdmin && user.role !== 'admin') (user.role = 'admin'), (changed = true);
  if (changed) await user.save();
  return user;
}

async function resolveUser(req, required) {
  const token = readBearer(req);
  if (!token) {
    if (required) throw new ApiError(401, 'Please log in to continue');
    return null;
  }
  if (!isAuthConfigured()) throw new ApiError(503, 'Authentication is not configured on the server');

  const authUser = await verifyAccessToken(token);
  if (!authUser) throw new ApiError(401, 'Your session has expired, please log in again');
  return syncUser(authUser);
}

/** Attaches req.user when a valid token is sent; anonymous requests pass through. */
export async function optionalAuth(req, res, next) {
  try {
    req.user = await resolveUser(req, false);
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAuth(req, res, next) {
  try {
    req.user = await resolveUser(req, true);
    next();
  } catch (err) {
    next(err);
  }
}

export function requireVerified(req, res, next) {
  if (!req.user?.isVerified) {
    return next(new ApiError(403, 'Please verify your email address before voting'));
  }
  next();
}

export function requireOrganizer(req, res, next) {
  if (!req.user?.canManagePolls()) {
    return next(new ApiError(403, 'Only organizers can manage polls'));
  }
  next();
}
