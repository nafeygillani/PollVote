import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import StatusBadge, { TypeBadge } from '../components/StatusBadge.jsx';
import { Loader, ErrorState, DemoNotice } from '../components/Feedback.jsx';
import useAsync from '../hooks/useAsync.js';
import { fetchPoll } from '../services/api.js';
import { formatDate, getPollStatus, timingLabel } from '../utils/poll.js';

export default function PollDetail() {
  const { id } = useParams();
  const { data: poll, isDemo, loading, error } = useAsync(() => fetchPoll(id), [id]);
  const [answers, setAnswers] = useState({}); // { [questionId]: optionId[] }
  const [notice, setNotice] = useState('');

  if (loading) return <Loader label="Loading poll…" />;
  if (error) return <ErrorState error={error} />;

  const status = getPollStatus(poll);
  const canVote = status === 'open';
  const questions = poll.questions || [];

  const toggle = (question, optionId) => {
    setNotice('');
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

  const handleSubmit = (e) => {
    e.preventDefault();
    if (missingRequired) {
      setNotice('Please answer every required question before submitting.');
      return;
    }
    // Vote submission (POST /api/polls/:id/votes) is implemented in Module 2.
    setNotice('Your ballot is ready. Secure vote submission will be enabled once authentication is connected.');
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

      {!canVote && (
        <div className="notice notice-info">
          {status === 'upcoming' && 'This poll has not opened yet. Come back once voting starts.'}
          {status === 'closed' && (
            <>
              Voting for this poll has ended. <Link to={`/polls/${poll._id}/results`}>View the results →</Link>
            </>
          )}
          {status === 'draft' && 'This poll is still a draft.'}
        </div>
      )}

      <form className="ballot" onSubmit={handleSubmit} noValidate>
        {questions.map((q, idx) => {
          const selected = answers[q._id] || [];
          const inputType = q.type === 'multiple' ? 'checkbox' : 'radio';
          return (
            <fieldset key={q._id} className="card question" disabled={!canVote}>
              <legend>
                <span className="q-number">Q{idx + 1}</span> {q.text}
                {q.isRequired !== false && <span className="required" aria-label="required">*</span>}
              </legend>
              {q.type === 'multiple' && (
                <p className="small muted">
                  Select {q.maxSelections ? `up to ${q.maxSelections}` : 'all that apply'}
                </p>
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

        {canVote && (
          <div className="ballot-footer card">
            <span className="muted">
              {answeredCount} of {questions.length} answered
            </span>
            <button type="submit" className="btn btn-primary btn-lg">
              Submit response
            </button>
          </div>
        )}
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
      </form>

      {poll.resultsVisibility === 'always' && status !== 'closed' && (
        <p className="center">
          <Link to={`/polls/${poll._id}/results`} className="link">
            View live results →
          </Link>
        </p>
      )}
    </div>
  );
}
