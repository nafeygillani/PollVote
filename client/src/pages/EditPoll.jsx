import { Link, useParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader.jsx';
import PollEditor from '../components/PollEditor.jsx';
import { Loader, ErrorState } from '../components/Feedback.jsx';
import useAsync from '../hooks/useAsync.js';
import { fetchPollForEdit } from '../services/api.js';
import { formatDate, getPollStatus } from '../utils/poll.js';

export default function EditPoll() {
  const { id } = useParams();
  const { data: poll, loading, error, reload } = useAsync(() => fetchPollForEdit(id), [id]);

  if (loading) return <Loader label="Loading poll…" />;
  if (error) return <ErrorState error={error} onRetry={reload} backTo="/dashboard" backLabel="Back to dashboard" />;
  if (!poll.canManage) {
    return (
      <ErrorState
        error={{ status: 403, message: 'You can only edit polls you created.' }}
        backTo="/dashboard"
        backLabel="Back to dashboard"
      />
    );
  }

  const closed = getPollStatus(poll) === 'closed';

  return (
    <div className="narrow">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/dashboard">Dashboard</Link> <span aria-hidden="true">/</span> <span>Edit</span>
      </nav>
      <PageHeader eyebrow="Organizer" title="Edit poll" subtitle={poll.title} />
      {closed ? (
        <div className="state card">
          <h2>This poll has closed</h2>
          <p className="muted">
            Voting ended on {formatDate(poll.closesAt)}. Closed polls can’t be edited, so the results stay exactly as
            people voted.
          </p>
          <div className="icon-actions">
            <Link to={`/polls/${poll._id}/results`} className="btn btn-primary">
              View results
            </Link>
            <Link to="/dashboard" className="btn btn-outline">
              Back to dashboard
            </Link>
          </div>
        </div>
      ) : (
        <PollEditor key={poll._id} poll={poll} />
      )}
    </div>
  );
}
