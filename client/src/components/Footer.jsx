import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <p>
          <strong>PollVote</strong> · Secure campus elections &amp; surveys
        </p>
        <nav className="footer-links" aria-label="Footer">
          <Link to="/polls">Polls</Link>
          <Link to="/dashboard">Organizers</Link>
          <Link to="/login">Log in</Link>
        </nav>
        <p className="muted small">© {new Date().getFullYear()} PollVote</p>
      </div>
    </footer>
  );
}
