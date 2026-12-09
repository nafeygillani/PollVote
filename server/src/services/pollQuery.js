import { POLL_TYPES } from '../models/Poll.js';
import { ApiError } from '../middleware/errorHandler.js';

export const LIST_STATUSES = ['open', 'upcoming', 'closed', 'draft'];
export const SORTS = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  closing: { closesAt: 1, _id: 1 },
  popular: { totalResponses: -1, createdAt: -1, _id: -1 },
};
const MAX_SEARCH = 100;

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Mongo conditions for a status. Status isn't stored (it's derived from the
 * dates), so each one becomes a date range evaluated at `now`.
 */
export function statusCondition(status, now = new Date()) {
  switch (status) {
    case 'draft':
      return { isPublished: false };
    case 'upcoming':
      return { isPublished: true, opensAt: { $gt: now }, closesAt: { $gt: now } };
    case 'open':
      return { isPublished: true, opensAt: { $lte: now }, closesAt: { $gt: now } };
    case 'closed':
      return { isPublished: true, closesAt: { $lte: now } };
    default:
      return {};
  }
}

const firstValue = (v) => (Array.isArray(v) ? v[0] : v);

/**
 * Reads ?status, ?type, ?q, ?sort, ?page and ?limit from a list request.
 * `statuses` lists the values this endpoint accepts (drafts are owner-only).
 */
export function parseListQuery(query, { statuses, defaultLimit = 12, maxLimit = 50 }) {
  const errors = {};
  const raw = Object.fromEntries(
    ['status', 'type', 'q', 'sort', 'page', 'limit'].map((k) => [k, firstValue(query[k])])
  );

  const status = raw.status && raw.status !== 'all' ? raw.status : null;
  if (status && !statuses.includes(status)) errors.status = `Must be one of: all, ${statuses.join(', ')}`;

  const type = raw.type && raw.type !== 'all' ? raw.type : null;
  if (type && !POLL_TYPES.includes(type)) errors.type = `Must be one of: all, ${POLL_TYPES.join(', ')}`;

  const search = String(raw.q ?? '').trim();
  if (search.length > MAX_SEARCH) errors.q = `Search is limited to ${MAX_SEARCH} characters`;

  const sort = raw.sort || 'newest';
  if (!SORTS[sort]) errors.sort = `Must be one of: ${Object.keys(SORTS).join(', ')}`;

  const page = raw.page === undefined ? 1 : Number(raw.page);
  if (!Number.isInteger(page) || page < 1) errors.page = 'Must be a whole number from 1';

  const limit = raw.limit === undefined ? defaultLimit : Number(raw.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > maxLimit) errors.limit = `Must be a whole number from 1 to ${maxLimit}`;

  if (Object.keys(errors).length) throw new ApiError(400, 'Invalid list filters', errors);
  return { status, type, search, sort, page, limit };
}

/** Filter shared by the result list and the per-status counts (everything except status). */
export function baseFilter(scope, { type, search }) {
  const filter = { ...scope };
  if (type) filter.type = type;
  if (search) {
    // Substring match so partial words work ("elec" finds "Elections")
    const re = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: re }, { description: re }];
  }
  return filter;
}
