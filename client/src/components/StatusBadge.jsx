import { STATUS_LABELS } from '../utils/poll.js';

export default function StatusBadge({ status }) {
  return <span className={`badge badge-${status}`}>{STATUS_LABELS[status] || status}</span>;
}

export function TypeBadge({ type }) {
  return <span className={`badge badge-type`}>{type === 'election' ? 'Election' : 'Survey'}</span>;
}
