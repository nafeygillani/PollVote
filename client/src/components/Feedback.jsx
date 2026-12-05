import { Link } from 'react-router-dom';

export function Loader({ label = 'Loading…' }) {
  return (
    <div className="state" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorState({ error, backTo = '/polls' }) {
  return (
    <div className="state card">
      <h2>{error?.status === 404 ? 'Poll not found' : 'Something went wrong'}</h2>
      <p className="muted">{error?.message || 'Please try again later.'}</p>
      <Link to={backTo} className="btn btn-outline">
        Back to polls
      </Link>
    </div>
  );
}

export function DemoNotice({ show }) {
  if (!show) return null;
  return (
    <div className="notice" role="note">
      Showing demo data — the API isn’t connected yet. Start the server with a MongoDB URI to load real polls.
    </div>
  );
}

export function EmptyState({ title, children }) {
  return (
    <div className="state card">
      <h3>{title}</h3>
      {children}
    </div>
  );
}
