export const STATUS_LABELS = {
  draft: 'Draft',
  upcoming: 'Upcoming',
  open: 'Open',
  closed: 'Closed',
};

/** Mirrors the server's Poll "status" virtual. */
export function getPollStatus(poll, now = new Date()) {
  if (poll.status) return poll.status;
  if (!poll.isPublished) return 'draft';
  if (now >= new Date(poll.closesAt)) return 'closed';
  if (now < new Date(poll.opensAt)) return 'upcoming';
  return 'open';
}

export function questionTotal(question) {
  return question.options.reduce((sum, o) => sum + (o.voteCount || 0), 0);
}

export function percent(part, total) {
  if (!total) return 0;
  return Math.round((part / total) * 1000) / 10; // one decimal place
}

export function formatDate(value) {
  return new Date(value).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "closes in 3 days", "opened 2 hours ago", etc. */
export function relativeTime(value, now = Date.now()) {
  const diff = new Date(value).getTime() - now;
  const abs = Math.abs(diff);
  const units = [
    ['day', 86_400_000],
    ['hour', 3_600_000],
    ['minute', 60_000],
  ];
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  for (const [unit, ms] of units) {
    if (abs >= ms || unit === 'minute') return rtf.format(Math.round(diff / ms), unit);
  }
  return '';
}

export function timingLabel(poll) {
  const status = getPollStatus(poll);
  if (status === 'upcoming') return `Opens ${relativeTime(poll.opensAt)}`;
  if (status === 'open') return `Closes ${relativeTime(poll.closesAt)}`;
  if (status === 'closed') return `Closed ${relativeTime(poll.closesAt)}`;
  return 'Not published';
}

// ---------- list filters (mirrors GET /api/polls) ----------

export const LIST_DEFAULTS = { status: 'all', type: 'all', q: '', sort: 'newest', page: 1 };
export const PAGE_SIZE = 12;

/** Only the params that differ from the defaults, ready for a query string. */
export function listParams(filters) {
  return Object.fromEntries(
    Object.entries({ ...LIST_DEFAULTS, ...filters }).filter(
      ([key, value]) => value !== '' && String(value) !== String(LIST_DEFAULTS[key])
    )
  );
}

const SORTERS = {
  newest: (a, b) => new Date(b.createdAt || b.opensAt) - new Date(a.createdAt || a.opensAt),
  oldest: (a, b) => new Date(a.createdAt || a.opensAt) - new Date(b.createdAt || b.opensAt),
  closing: (a, b) => new Date(a.closesAt) - new Date(b.closesAt),
  popular: (a, b) => (b.totalResponses || 0) - (a.totalResponses || 0),
};

/** Applies list filters in the browser, for demo data and the organizer dashboard. */
export function filterPolls(polls, filters, { limit = PAGE_SIZE, statuses = ['open', 'upcoming', 'closed'] } = {}) {
  const f = { ...LIST_DEFAULTS, ...filters };
  const q = f.q.trim().toLowerCase();
  const matching = polls.filter(
    (p) =>
      (f.type === 'all' || p.type === f.type) &&
      (!q || `${p.title} ${p.description || ''}`.toLowerCase().includes(q))
  );

  const counts = { all: matching.length };
  statuses.forEach((s) => {
    counts[s] = matching.filter((p) => getPollStatus(p) === s).length;
  });

  const filtered = matching
    .filter((p) => f.status === 'all' || getPollStatus(p) === f.status)
    .sort(SORTERS[f.sort] || SORTERS.newest);
  const page = Math.max(1, Number(f.page) || 1);
  return {
    data: filtered.slice((page - 1) * limit, page * limit),
    meta: { total: filtered.length, page, limit, pages: Math.max(1, Math.ceil(filtered.length / limit)), counts },
  };
}

/** Leading option(s) of a question; more than one means a tie. */
export function leaders(question) {
  const max = Math.max(0, ...question.options.map((o) => o.voteCount || 0));
  if (max === 0) return [];
  return question.options.filter((o) => (o.voteCount || 0) === max);
}
