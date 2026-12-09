import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { EmptyState, Loader } from './Feedback.jsx';

/** Guards a page: sends guests to /login and, with organizerOnly, keeps students out. */
export default function RequireAuth({ organizerOnly = false, children }) {
  const { isConfigured, loading, session, user, profileError, isOrganizer } = useAuth();
  const location = useLocation();

  if (!isConfigured) {
    return (
      <EmptyState title="Sign-in isn’t set up">
        <p className="muted">Add the Supabase URL and anon key to client/.env to enable accounts.</p>
      </EmptyState>
    );
  }
  if (loading) return <Loader label="Checking your account…" />;
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  if (!user) {
    return (
      <EmptyState title="Couldn’t load your account">
        <p className="muted">{profileError?.message || 'Please try again in a moment.'}</p>
      </EmptyState>
    );
  }

  if (organizerOnly && !isOrganizer) {
    return (
      <EmptyState title="Organizers only">
        <p className="muted">Your account can vote in polls but can’t create or manage them.</p>
        <Link to="/polls" className="btn btn-outline">
          Browse polls
        </Link>
      </EmptyState>
    );
  }

  return children;
}
