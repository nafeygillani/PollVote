import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

const SLOW_AFTER_MS = 6000;

export function Loader({ label = 'Loading…' }) {
  // The free API host sleeps when idle; explain the wait instead of spinning silently
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="state" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
      {slow && (
        <span className="small muted">The server may be waking up after a quiet spell. This can take up to a minute.</span>
      )}
    </div>
  );
}

function errorTitle(error) {
  if (error?.network) return 'You seem to be offline';
  if (error?.status === 404) return 'Not found';
  if (error?.status === 401) return 'Please log in again';
  if (error?.status === 403) return 'You don’t have access to this';
  return 'Something went wrong';
}

export function ErrorState({ error, backTo = '/polls', backLabel = 'Back to polls', onRetry, title }) {
  const canRetry = onRetry && (error?.network || !error?.status || error.status >= 500);
  return (
    <div className="state card" role="alert">
      <h2>{title || errorTitle(error)}</h2>
      <p className="muted">{error?.message || 'Please try again later.'}</p>
      <div className="icon-actions">
        {canRetry && (
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            Try again
          </button>
        )}
        <Link to={backTo} className="btn btn-outline">
          {backLabel}
        </Link>
      </div>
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
