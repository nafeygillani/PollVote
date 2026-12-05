import { useState } from 'react';
import { Link } from 'react-router-dom';
import Logo from '../components/Logo.jsx';

/** Shared layout for Login / Register. Supabase Auth is wired in Module 2. */
export default function AuthForm({ mode }) {
  const isRegister = mode === 'register';
  const [values, setValues] = useState({ name: '', email: '', password: '', role: 'student' });
  const [message, setMessage] = useState('');

  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }));

  const handleSubmit = (e) => {
    e.preventDefault();
    setMessage('Authentication UI is ready. Supabase sign-in and email verification arrive in Module 2.');
  };

  return (
    <div className="auth-wrap">
      <div className="card auth-card">
        <div className="auth-head">
          <Logo size={40} />
          <h1 className="h2">{isRegister ? 'Create your account' : 'Welcome back'}</h1>
          <p className="muted">
            {isRegister ? 'Use your campus email so we can verify you.' : 'Log in to vote and manage your polls.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {isRegister && (
            <div className="field">
              <label htmlFor="name">Full name</label>
              <input id="name" autoComplete="name" value={values.name} onChange={set('name')} required />
            </div>
          )}
          <div className="field">
            <label htmlFor="email">Campus email</label>
            <input id="email" type="email" autoComplete="email" value={values.email} onChange={set('email')} placeholder="you@university.edu" required />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              value={values.password}
              onChange={set('password')}
              minLength={8}
              required
            />
          </div>
          {isRegister && (
            <div className="field">
              <label htmlFor="role">I am a…</label>
              <select id="role" value={values.role} onChange={set('role')}>
                <option value="student">Student / participant</option>
                <option value="organizer">Organizer</option>
              </select>
            </div>
          )}
          <button type="submit" className="btn btn-primary btn-block btn-lg">
            {isRegister ? 'Create account' : 'Log in'}
          </button>
        </form>

        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}

        <p className="center small muted">
          {isRegister ? (
            <>
              Already have an account? <Link to="/login">Log in</Link>
            </>
          ) : (
            <>
              New to PollVote? <Link to="/register">Create an account</Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
