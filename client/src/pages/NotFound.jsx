import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="state card">
      <p className="eyebrow">404</p>
      <h1>Page not found</h1>
      <p className="muted">The page you’re looking for doesn’t exist or has moved.</p>
      <Link to="/" className="btn btn-primary">
        Go home
      </Link>
    </div>
  );
}
