import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { Loader, ErrorState, DemoNotice } from '../components/Feedback.jsx';
import useAsync from '../hooks/useAsync.js';
import { fetchPolls } from '../services/api.js';
import { formatDate, getPollStatus } from '../utils/poll.js';

export default function Dashboard() {
  // Module 2 will scope this to the signed-in organizer's own polls.
  const { data: polls, isDemo, loading, error } = useAsync(fetchPolls, []);

  if (loading) return <Loader label="Loading dashboard…" />;
  if (error) return <ErrorState error={error} backTo="/" />;

  const list = polls || [];
  const stats = [
    { label: 'Total polls', value: list.length },
    { label: 'Open now', value: list.filter((p) => getPollStatus(p) === 'open').length },
    { label: 'Upcoming', value: list.filter((p) => getPollStatus(p) === 'upcoming').length },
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

      <DemoNotice show={isDemo} />

      <div className="stat-grid">
        {stats.map((s) => (
          <div key={s.label} className="card stat">
            <span className="stat-value">{s.value}</span>
            <span className="muted small">{s.label}</span>
          </div>
        ))}
      </div>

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
              {list.map((p) => (
                <tr key={p._id}>
                  <td data-label="Poll">
                    <Link to={`/polls/${p._id}`} className="table-title">
                      {p.title}
                    </Link>
                    <span className="muted small">{p.type === 'election' ? 'Election' : 'Survey'}</span>
                  </td>
                  <td data-label="Status">
                    <StatusBadge status={getPollStatus(p)} />
                  </td>
                  <td data-label="Closes">{formatDate(p.closesAt)}</td>
                  <td data-label="Responses" className="num">
                    {p.totalResponses ?? 0}
                  </td>
                  <td className="row-actions">
                    <Link to={`/polls/${p._id}/results`} className="btn btn-ghost btn-sm">
                      Results
                    </Link>
                    <button type="button" className="btn btn-ghost btn-sm" disabled title="Available in Module 2">
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
