import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import PageHeader from '../components/PageHeader.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { Loader, ErrorState, EmptyState } from '../components/Feedback.jsx';
import useAsync from '../hooks/useAsync.js';
import { closePoll, deletePoll, fetchMyPolls, updatePoll } from '../services/api.js';
import { formatDate, getPollStatus } from '../utils/poll.js';

export default function Dashboard() {
  const { data: polls, loading, error, reload } = useAsync(fetchMyPolls, []);
  const location = useLocation();
  const navigate = useNavigate();
  const [flash, setFlash] = useState(location.state?.flash || '');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);

  // Clear the router state so the flash message doesn't come back on refresh
  useEffect(() => {
    if (location.state?.flash) navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);

  if (loading && !polls) return <Loader label="Loading dashboard…" />;
  if (error) return <ErrorState error={error} backTo="/" />;

  const run = async (poll, action, message) => {
    setBusyId(poll._id);
    setActionError('');
    setFlash('');
    try {
      await action();
      setFlash(message);
      reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handlePublish = (poll) => run(poll, () => updatePoll(poll._id, { isPublished: true }), `“${poll.title}” is now published.`);

  const handleClose = (poll) => {
    if (!window.confirm(`Close “${poll.title}” now? No more responses will be accepted.`)) return;
    run(poll, () => closePoll(poll._id), `“${poll.title}” is closed.`);
  };

  const handleDelete = (poll) => {
    const warning = poll.totalResponses
      ? `Delete “${poll.title}” and its ${poll.totalResponses} responses? This can’t be undone.`
      : `Delete “${poll.title}”? This can’t be undone.`;
    if (!window.confirm(warning)) return;
    run(poll, () => deletePoll(poll._id), `“${poll.title}” was deleted.`);
  };

  const list = polls || [];
  const stats = [
    { label: 'Your polls', value: list.length },
    { label: 'Open now', value: list.filter((p) => getPollStatus(p) === 'open').length },
    { label: 'Drafts', value: list.filter((p) => getPollStatus(p) === 'draft').length },
    { label: 'Total responses', value: list.reduce((s, p) => s + (p.totalResponses || 0), 0) },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Organizer"
        title="Dashboard"
        subtitle="Manage your elections and surveys."
        actions={
          <Link to="/polls/new" className="btn btn-primary">
            + New poll
          </Link>
        }
      />

      {flash && (
        <p className="notice notice-success" role="status">
          {flash}
        </p>
      )}
      {actionError && (
        <p className="notice notice-error" role="alert">
          {actionError}
        </p>
      )}

      <div className="stat-grid">
        {stats.map((s) => (
          <div key={s.label} className="card stat">
            <span className="stat-value">{s.value}</span>
            <span className="muted small">{s.label}</span>
          </div>
        ))}
      </div>

      {list.length === 0 ? (
        <EmptyState title="No polls yet">
          <p className="muted">Create your first election or survey to see it here.</p>
          <Link to="/polls/new" className="btn btn-primary">
            Create a poll
          </Link>
        </EmptyState>
      ) : (
        <div className="card table-card">
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Poll</th>
                  <th scope="col">Status</th>
                  <th scope="col">Closes</th>
                  <th scope="col" className="num">
                    Responses
                  </th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((p) => {
                  const status = getPollStatus(p);
                  const busy = busyId === p._id;
                  return (
                    <tr key={p._id}>
                      <td data-label="Poll">
                        <Link to={`/polls/${p._id}`} className="table-title">
                          {p.title}
                        </Link>
                        <span className="muted small">
                          {p.type === 'election' ? 'Election' : 'Survey'} · {p.questionCount} question
                          {p.questionCount === 1 ? '' : 's'}
                        </span>
                      </td>
                      <td data-label="Status">
                        <StatusBadge status={status} />
                      </td>
                      <td data-label="Closes">{formatDate(p.closesAt)}</td>
                      <td data-label="Responses" className="num">
                        {p.totalResponses ?? 0}
                      </td>
                      <td className="row-actions">
                        {status === 'draft' ? (
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => handlePublish(p)} disabled={busy}>
                            Publish
                          </button>
                        ) : (
                          <Link to={`/polls/${p._id}/results`} className="btn btn-ghost btn-sm">
                            Results
                          </Link>
                        )}
                        <Link to={`/polls/${p._id}/edit`} className="btn btn-ghost btn-sm">
                          Edit
                        </Link>
                        {status === 'open' && (
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleClose(p)} disabled={busy}>
                            Close
                          </button>
                        )}
                        <button type="button" className="btn btn-ghost btn-sm danger" onClick={() => handleDelete(p)} disabled={busy}>
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
