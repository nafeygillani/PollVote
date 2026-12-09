import { Link, useParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader.jsx';
import PollEditor from '../components/PollEditor.jsx';
import { Loader, ErrorState } from '../components/Feedback.jsx';
import useAsync from '../hooks/useAsync.js';
import { fetchPollForEdit } from '../services/api.js';

export default function EditPoll() {
  const { id } = useParams();
  const { data: poll, loading, error } = useAsync(() => fetchPollForEdit(id), [id]);

  if (loading) return <Loader label="Loading poll…" />;
  if (error) return <ErrorState error={error} backTo="/dashboard" />;
  if (!poll.canManage) return <ErrorState error={{ status: 404, message: 'You can only edit your own polls.' }} backTo="/dashboard" />;

  return (
    <div className="narrow">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/dashboard">Dashboard</Link> <span aria-hidden="true">/</span> <span>Edit</span>
      </nav>
      <PageHeader eyebrow="Organizer" title="Edit poll" subtitle={poll.title} />
      <PollEditor key={poll._id} poll={poll} />
    </div>
  );
}
