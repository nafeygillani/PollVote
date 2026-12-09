import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import Logo from './Logo.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const links = [
  { to: '/', label: 'Home', end: true },
  { to: '/polls', label: 'Browse polls', end: true },
  { to: '/dashboard', label: 'Dashboard', organizer: true },
  { to: '/polls/new', label: 'Create poll', organizer: true },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { session, user, isOrganizer, signOut } = useAuth();

  useEffect(() => setOpen(false), [pathname]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const visibleLinks = links.filter((l) => !l.organizer || isOrganizer);

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand" aria-label="PollVote home">
          <Logo />
          <span>PollVote</span>
        </Link>

        <button
          type="button"
          className="nav-toggle"
          aria-expanded={open}
          aria-controls="primary-nav"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((o) => !o)}
        >
          <span />
          <span />
          <span />
        </button>

        <nav id="primary-nav" className={`nav ${open ? 'is-open' : ''}`}>
          <ul className="nav-links">
            {visibleLinks.map((l) => (
              <li key={l.to}>
                <NavLink to={l.to} end={l.end} className={({ isActive }) => (isActive ? 'active' : undefined)}>
                  {l.label}
                </NavLink>
              </li>
            ))}
          </ul>
          <div className="nav-actions">
            {session ? (
              <>
                <span className="nav-user" title={user?.email}>
                  {user?.name || session.user.email}
                  {user?.role && user.role !== 'student' && <span className="nav-role">{user.role}</span>}
                </span>
                <button type="button" className="btn btn-ghost" onClick={handleSignOut}>
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost">
                  Log in
                </Link>
                <Link to="/register" className="btn btn-primary">
                  Sign up
                </Link>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
