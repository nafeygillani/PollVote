import { Link, useParams } from 'react-router-dom';
import ResultBar from '../components/ResultBar.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { Loader, ErrorState, DemoNotice } from '../components/Feedback.jsx';
import useAsync from '../hooks/useAsync.js';
import useLiveData from '../hooks/useLiveData.js';
import useRefreshAt from '../hooks/useRefreshAt.js';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchPoll } from '../services/api.js';
import { getPollStatus, leaders, percent, questionTotal, timingLabel } from '../utils/poll.js';

const LIVE_INTERVAL = 5000;

function LiveIndicator({ status, live, updatedAt, failed }) {
  if (status === 'closed') return <span className="live-pill is-final">Final results</span>;
  if (!live) return null;
  return (
    <span className={`live-pill ${failed ? 'is-stale' : ''}`}>
      <span className="live-dot" aria-hidden="true" />
      {failed
        ? 'Reconnecting…'
        : `Live · updated ${updatedAt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`}
    </span>
  );
}

export default function PollResults() {
  const { id } = useParams();
  const { session } = useAuth();
  const { data: poll, isDemo, loading, error, reload, setData } = useAsync(() => fetchPoll(id), [id, session?.user?.id]);

  const status = poll ? getPollStatus(poll) : null;
  // The API says whether this viewer may see counts; demo data falls back to the poll setting
  const hidden = poll
    ? poll.resultsVisible !== undefined
      ? !poll.resultsVisible
      : poll.resultsVisibility === 'after_close' && status !== 'closed'
    : true;
  const live = Boolean(poll) && !isDemo && !hidden && status === 'open';

  const { updatedAt, failed } = useLiveData(
    () => fetchPoll(id),
    (result) => setData(result.data),
    { enabled: live, interval: LIVE_INTERVAL }
  );
  // Pick up the switch to "open" or "closed" (and sealed results unlocking) as it happens
  useRefreshAt(poll && !isDemo ? [poll.opensAt, poll.closesAt] : [], reload);

  if (loading && !poll) return <Loader label="Loading results…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const voteFirst = hidden && poll.resultsVisibility === 'after_vote' && status === 'open';
  const myChoices = new Set((poll.myVote?.answers || []).flatMap((a) => a.optionIds));
  const isElection = poll.type === 'election';

  return (
    <div className="poll-detail">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/polls">Polls</Link> <span aria-hidden="true">/</span>{' '}
        <Link to={`/polls/${poll._id}`}>{poll.title}</Link> <span aria-hidden="true">/</span> <span>Results</span>
      </nav>

      <DemoNotice show={isDemo} />

      <header className="page-header results-header">
        <div>
          <p className="eyebrow">Results</p>
          <h1>{poll.title}</h1>
          <p className="muted results-meta">
            <StatusBadge status={status} /> <span>{poll.totalResponses ?? 0} responses</span> <span>{timingLabel(poll)}</span>
          </p>
        </div>
        <LiveIndicator status={status} live={live} updatedAt={updatedAt} failed={failed} />
      </header>

      {hidden ? (
        <div className="state card">
          <h2>{voteFirst ? 'Vote to see the results' : status === 'draft' ? 'Not published yet' : 'Results are sealed'}</h2>
          <p className="muted">
            {voteFirst
              ? 'Results for this poll are shown once you have submitted your response.'
              : status === 'upcoming'
                ? 'This poll hasn’t opened yet.'
                : 'Results will be shown once this poll closes. This page updates by itself when it does.'}
          </p>
          <Link to={`/polls/${poll._id}`} className="btn btn-outline">
            {voteFirst ? 'Go to the ballot' : 'Back to poll'}
          </Link>
        </div>
      ) : (
        <>
          {(poll.questions || []).length > 0 && (
            <section className="card summary-card" aria-label="Summary">
              <h2 className="h3">{status === 'closed' ? (isElection ? 'Winners' : 'Top answers') : 'Currently leading'}</h2>
              <ul className="summary-list">
                {poll.questions.map((q, idx) => {
                  const top = leaders(q);
                  return (
                    <li key={q._id}>
                      <span className="q-number">Q{idx + 1}</span>
                      <span className="summary-q">{q.text}</span>
                      <strong className="summary-a">
                        {top.length === 0 ? 'No votes yet' : top.length > 1 ? `Tie: ${top.map((o) => o.text).join(', ')}` : top[0].text}
                      </strong>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {(poll.questions || []).map((q, idx) => {
            const total = questionTotal(q);
            const top = leaders(q);
            const topIds = new Set(top.map((o) => o._id));
            return (
              <section key={q._id} className="card question">
                <h2 className="h3">
                  <span className="q-number">Q{idx + 1}</span> {q.text}
                </h2>
                <p className="small muted">
                  {total} {q.type === 'multiple' ? 'selections (people could pick more than one)' : `vote${total === 1 ? '' : 's'}`}
                </p>
                <div className="results">
                  {q.options.map((o) => (
                    <ResultBar
                      key={o._id}
                      label={o.text}
                      votes={o.voteCount || 0}
                      pct={percent(o.voteCount || 0, total)}
                      leading={topIds.has(o._id)}
                      tied={top.length > 1}
                      mine={myChoices.has(o._id)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
