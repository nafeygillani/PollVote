import { Link, useParams } from 'react-router-dom';
import ResultBar from '../components/ResultBar.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { Loader, ErrorState, DemoNotice } from '../components/Feedback.jsx';
import useAsync from '../hooks/useAsync.js';
import { fetchPoll } from '../services/api.js';
import { getPollStatus, percent, questionTotal, timingLabel } from '../utils/poll.js';

export default function PollResults() {
  const { id } = useParams();
  const { data: poll, isDemo, loading, error } = useAsync(() => fetchPoll(id), [id]);

  if (loading) return <Loader label="Loading results…" />;
  if (error) return <ErrorState error={error} />;

  const status = getPollStatus(poll);
  // The API says whether this viewer may see counts; demo data falls back to the poll setting
  const hidden =
    poll.resultsVisible !== undefined
      ? !poll.resultsVisible
      : poll.resultsVisibility === 'after_close' && status !== 'closed';
  const voteFirst = hidden && poll.resultsVisibility === 'after_vote' && status === 'open';

  return (
    <div className="poll-detail">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/polls">Polls</Link> <span aria-hidden="true">/</span>{' '}
        <Link to={`/polls/${poll._id}`}>{poll.title}</Link> <span aria-hidden="true">/</span> <span>Results</span>
      </nav>

      <DemoNotice show={isDemo} />

      <header className="page-header">
        <div>
          <p className="eyebrow">Results</p>
          <h1>{poll.title}</h1>
          <p className="muted">
            <StatusBadge status={status} /> · {poll.totalResponses ?? 0} responses · {timingLabel(poll)}
          </p>
        </div>
      </header>

      {hidden ? (
        <div className="state card">
          <h2>{voteFirst ? 'Vote to see the results' : 'Results are sealed'}</h2>
          <p className="muted">
            {voteFirst
              ? 'Results for this poll are shown once you have submitted your response.'
              : 'Results will be shown once this poll closes.'}
          </p>
          <Link to={`/polls/${poll._id}`} className="btn btn-outline">
            {voteFirst ? 'Go to the ballot' : 'Back to poll'}
          </Link>
        </div>
      ) : (
        (poll.questions || []).map((q, idx) => {
          const total = questionTotal(q);
          const max = Math.max(0, ...q.options.map((o) => o.voteCount || 0));
          return (
            <section key={q._id} className="card question">
              <h2 className="h3">
                <span className="q-number">Q{idx + 1}</span> {q.text}
              </h2>
              <p className="small muted">
                {total} {q.type === 'multiple' ? 'selections' : 'votes'}
              </p>
              <div className="results">
                {q.options.map((o) => (
                  <ResultBar
                    key={o._id}
                    label={o.text}
                    votes={o.voteCount || 0}
                    pct={percent(o.voteCount || 0, total)}
                    leading={total > 0 && o.voteCount === max}
                  />
                ))}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
