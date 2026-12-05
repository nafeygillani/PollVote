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
