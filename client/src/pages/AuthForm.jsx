import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Logo from '../components/Logo.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const FRIENDLY_ERRORS = {
  'Invalid login credentials': 'That email and password don’t match an account.',
  'Email not confirmed': 'Please confirm your email first. Check your inbox for the link.',
  'User already registered': 'An account with this email already exists. Try logging in.',
};

/** Shared form for Login / Register, backed by Supabase Auth. */
export default function AuthForm({ mode }) {
  const isRegister = mode === 'register';
  const { isConfigured, session, signIn, signUp, resendVerification } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const redirectTo = location.state?.from || '/polls';

  const [values, setValues] = useState({ name: '', email: '', password: '', role: 'student' });
  const [status, setStatus] = useState({ type: '', text: '' });
  const [busy, setBusy] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);

  useEffect(() => {
    if (params.get('verified')) setStatus({ type: 'info', text: 'Your email is confirmed. You can log in now.' });
  }, [params]);

  if (session && !needsVerification) return <Navigate to={redirectTo} replace />;

  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setStatus({ type: '', text: '' });
    try {
      if (isRegister) {
        const result = await signUp(values);
        if (result.needsVerification) {
          setNeedsVerification(true);
          setStatus({
            type: 'info',
            text: `We sent a confirmation link to ${values.email}. Open it to activate your account, then log in.`,
          });
        } else {
          navigate(redirectTo, { replace: true });
        }
      } else {
        await signIn(values);
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      if (err.message === 'Email not confirmed') setNeedsVerification(true);
      setStatus({ type: 'error', text: FRIENDLY_ERRORS[err.message] || err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    try {
      await resendVerification(values.email);
      setStatus({ type: 'info', text: `A new confirmation link is on its way to ${values.email}.` });
    } catch (err) {
      setStatus({ type: 'error', text: err.message });
    }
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

        {!isConfigured && (
          <p className="notice" role="note">
            Accounts aren’t available yet: the Supabase keys are missing from client/.env.
          </p>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          {isRegister && (
            <div className="field">
              <label htmlFor="name">Full name</label>
              <input id="name" autoComplete="name" value={values.name} onChange={set('name')} maxLength={80} required />
            </div>
          )}
          <div className="field">
            <label htmlFor="email">Campus email</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={values.email}
              onChange={set('email')}
              placeholder="you@university.edu"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              value={values.password}
              onChange={set('password')}
              minLength={isRegister ? 8 : undefined}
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
          <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy || !isConfigured}>
            {busy ? 'Please wait…' : isRegister ? 'Create account' : 'Log in'}
          </button>
        </form>

        {status.text && (
          <p className={`notice ${status.type === 'info' ? 'notice-info' : 'notice-error'}`} role="status">
            {status.text}
          </p>
        )}

        {needsVerification && values.email && (
          <p className="center small">
            Didn’t get the email?{' '}
            <button type="button" className="link-button" onClick={handleResend}>
              Send it again
            </button>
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
