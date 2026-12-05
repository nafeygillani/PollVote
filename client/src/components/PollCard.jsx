import { Link } from 'react-router-dom';
import StatusBadge, { TypeBadge } from './StatusBadge.jsx';
import { getPollStatus, timingLabel } from '../utils/poll.js';

export default function PollCard({ poll }) {
  const status = getPollStatus(poll);
  const questionCount = poll.questionCount ?? poll.questions?.length ?? 0;

  return (
    <article className="card poll-card">
      <div className="poll-card-head">
        <TypeBadge type={poll.type} />
        <StatusBadge status={status} />
      </div>
      <h3 className="poll-card-title">
        <Link to={`/polls/${poll._id}`}>{poll.title}</Link>
      </h3>
      <p className="muted clamp-2">{poll.description}</p>
      <dl className="poll-meta">
        <div>
          <dt>By</dt>
          <dd>{poll.organizer?.name || 'Organizer'}</dd>
        </div>
        <div>
          <dt>Questions</dt>
          <dd>{questionCount}</dd>
        </div>
        <div>
          <dt>Responses</dt>
          <dd>{poll.totalResponses ?? 0}</dd>
        </div>
      </dl>
      <div className="poll-card-foot">
        <span className="small muted">{timingLabel(poll)}</span>
        {status === 'open' ? (
          <Link to={`/polls/${poll._id}`} className="btn btn-primary btn-sm">
            Vote now
          </Link>
        ) : (
          <Link to={`/polls/${poll._id}${status === 'closed' ? '/results' : ''}`} className="btn btn-outline btn-sm">
            {status === 'closed' ? 'View results' : 'Details'}
          </Link>
        )}
      </div>
    </article>
  );
}
