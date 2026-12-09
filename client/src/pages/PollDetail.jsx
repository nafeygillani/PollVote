import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import StatusBadge, { TypeBadge } from '../components/StatusBadge.jsx';
import { Loader, ErrorState, DemoNotice } from '../components/Feedback.jsx';
import useAsync from '../hooks/useAsync.js';
import useRefreshAt from '../hooks/useRefreshAt.js';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchPoll, submitVote } from '../services/api.js';
import { formatDate, getPollStatus, timingLabel } from '../utils/poll.js';

/** { [questionId]: optionId[] } from the user's stored vote */
const answersFromVote = (vote) =>
  Object.fromEntries((vote?.answers || []).map((a) => [a.question, a.optionIds]));

export default function PollDetail() {
  const { id } = useParams();
  const location = useLocation();
  const { session, user, loading: authLoading } = useAuth();
  const { data: poll, isDemo, loading, error, setData, reload } = useAsync(() => fetchPoll(id), [id, session?.user?.id]);
  const [answers, setAnswers] = useState({});
  const [notice, setNotice] = useState({ type: '', text: '' });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setAnswers(answersFromVote(poll?.myVote));
  }, [poll?.myVote]);

  // Closing rule in the UI: lock the ballot the moment the poll closes (or open it when it starts)
  useRefreshAt(poll && !isDemo ? [poll.opensAt, poll.closesAt] : [], reload);

  if (loading && !poll) return <Loader label="Loading poll…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const status = getPollStatus(poll);
  const questions = poll.questions || [];
  const hasVoted = Boolean(poll.hasVoted);
  const canVote = status === 'open' && !hasVoted && !isDemo;
  const needsLogin = canVote && !session && !authLoading;
  const needsVerification = canVote && user && !user.isVerified;

  const toggle = (question, optionId) => {
    setNotice({ type: '', text: '' });
    setAnswers((prev) => {
      const current = prev[question._id] || [];
      if (question.type === 'single') return { ...prev, [question._id]: [optionId] };
      if (current.includes(optionId)) return { ...prev, [question._id]: current.filter((o) => o !== optionId) };
      if (question.maxSelections && current.length >= question.maxSelections) return prev;
      return { ...prev, [question._id]: [...current, optionId] };
    });
  };

  const answeredCount = questions.filter((q) => (answers[q._id] || []).length > 0).length;
  const missingRequired = questions.some((q) => q.isRequired !== false && !(answers[q._id] || []).length);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (missingRequired) {
      const first = questions.find((q) => q.isRequired !== false && !(answers[q._id] || []).length);
      setNotice({ type: 'error', text: 'Please answer every required question before submitting.' });
      document.getElementById(`q-${first._id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    setSubmitting(true);
    try {
      const ballot = Object.entries(answers)
        .filter(([, optionIds]) => optionIds.length)
        .map(([question, optionIds]) => ({ question, optionIds }));
      const result = await submitVote(poll._id, ballot);
      setData(result.poll);
      setNotice({ type: 'success', text: 'Thanks, your response has been recorded.' });
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
      // Closed in the meantime, or already answered in another tab: show the poll as it is now
      if (err.status === 403 || err.status === 409) reload();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="poll-detail">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/polls">Polls</Link> <span aria-hidden="true">/</span> <span>{poll.title}</span>
      </nav>

      <DemoNotice show={isDemo} />

      <header className="card poll-hero">
        <div className="poll-card-head">
          <TypeBadge type={poll.type} />
          <StatusBadge status={status} />
          {poll.canManage && (
            <Link to={`/polls/${poll._id}/edit`} className="btn btn-outline btn-sm push-right">
              Edit poll
            </Link>
          )}
        </div>
        <h1>{poll.title}</h1>
        <p className="muted lead">{poll.description}</p>
        <dl className="poll-meta poll-meta-wide">
          <div>
            <dt>Organizer</dt>
            <dd>{poll.organizer?.name}</dd>
          </div>
          <div>
            <dt>Opens</dt>
            <dd>{formatDate(poll.opensAt)}</dd>
          </div>
          <div>
            <dt>Closes</dt>
            <dd>{formatDate(poll.closesAt)}</dd>
          </div>
          <div>
            <dt>Responses</dt>
            <dd>{poll.totalResponses ?? 0}</dd>
          </div>
        </dl>
        <p className="small timing">{timingLabel(poll)}</p>
      </header>

      {notice.text && (
        <p className={`notice notice-${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>
          {notice.text}
          {notice.type === 'success' && poll.resultsVisible && (
            <>
              {' '}
              <Link to={`/polls/${poll._id}/results`}>See the results →</Link>
            </>
          )}
        </p>
      )}

      {hasVoted && !notice.text && (
        <div className="notice notice-success">
          You responded on {formatDate(poll.myVote.submittedAt)}. Each person can respond once.
          {poll.resultsVisible && (
            <>
              {' '}
              <Link to={`/polls/${poll._id}/results`}>See the results →</Link>
            </>
          )}
        </div>
      )}

      {status !== 'open' && (
        <div className="notice notice-info">
          {status === 'upcoming' && 'This poll has not opened yet. Come back once voting starts.'}
          {status === 'closed' && (
            <>
              Voting for this poll has ended. <Link to={`/polls/${poll._id}/results`}>View the results →</Link>
            </>
          )}
          {status === 'draft' && 'This poll is still a draft. Only you can see it.'}
        </div>
      )}

      {needsLogin && (
        <div className="notice notice-info">
          <Link to="/login" state={{ from: location.pathname }}>
            Log in
          </Link>{' '}
          or{' '}
          <Link to="/register" state={{ from: location.pathname }}>
            create an account
          </Link>{' '}
          to respond to this poll.
        </div>
      )}

      {needsVerification && (
        <div className="notice">Confirm your email address to vote. Check your inbox for the link from PollVote.</div>
      )}

      <form className="ballot" onSubmit={handleSubmit} noValidate>
        {questions.map((q, idx) => {
          const selected = answers[q._id] || [];
          const inputType = q.type === 'multiple' ? 'checkbox' : 'radio';
          return (
            <fieldset
              key={q._id}
              id={`q-${q._id}`}
              className={`card question ${notice.type === 'error' && missingRequired && q.isRequired !== false && !selected.length ? 'is-missing' : ''}`}
              disabled={!canVote || needsLogin || submitting}
            >
              <legend>
                <span className="q-number">Q{idx + 1}</span> {q.text}
                {q.isRequired !== false && (
                  <span className="required" aria-label="required">
                    *
                  </span>
                )}
              </legend>
              {q.type === 'multiple' && (
                <p className="small muted">Select {q.maxSelections ? `up to ${q.maxSelections}` : 'all that apply'}</p>
              )}
              <div className="options">
                {q.options.map((o) => (
                  <label key={o._id} className={`option ${selected.includes(o._id) ? 'is-selected' : ''}`}>
                    <input
                      type={inputType}
                      name={q._id}
                      value={o._id}
                      checked={selected.includes(o._id)}
                      onChange={() => toggle(q, o._id)}
                    />
                    <span>{o.text}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          );
        })}

        {canVote && !needsLogin && (
          <div className="ballot-footer card">
            <span className="muted">
              {answeredCount} of {questions.length} answered
            </span>
            <button type="submit" className="btn btn-primary btn-lg" disabled={submitting || needsVerification}>
              {submitting ? 'Submitting…' : 'Submit response'}
            </button>
          </div>
        )}
      </form>

      {poll.resultsVisibility === 'always' && status === 'open' && !hasVoted && (
        <p className="center">
          <Link to={`/polls/${poll._id}/results`} className="link">
            View live results →
          </Link>
        </p>
      )}
    </div>
  );
}
