import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { fetchMe } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState(null);
  const [sessionReady, setSessionReady] = useState(!supabase);
  const [profileLoading, setProfileLoading] = useState(false);

  useEffect(() => {
    if (!supabase) return undefined;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id;
  const confirmedAt = session?.user?.email_confirmed_at;

  const loadProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      setProfileError(null);
      return;
    }
    setProfileLoading(true);
    try {
      setProfile(await fetchMe());
      setProfileError(null);
    } catch (err) {
      setProfile(null);
      setProfileError(err);
    } finally {
      setProfileLoading(false);
    }
  }, [userId]);

  // Reload the MongoDB profile when the signed-in user (or their verification) changes
  useEffect(() => {
    loadProfile();
  }, [loadProfile, confirmedAt]);

  const value = useMemo(() => {
    const role = profile?.role;
    return {
      isConfigured: Boolean(supabase),
      loading: !sessionReady || profileLoading || (Boolean(userId) && !profile && !profileError),
      session,
      user: profile,
      profileError,
      isOrganizer: role === 'organizer' || role === 'admin',
      refreshProfile: loadProfile,

      async signUp({ name, email, password, role }) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { name, role },
            emailRedirectTo: `${window.location.origin}/login?verified=1`,
          },
        });
        if (error) throw authError(error);
        // With email confirmation on, Supabase returns no session until the link is clicked
        return { needsVerification: !data.session };
      },

      async signIn({ email, password }) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw authError(error);
      },

      async resendVerification(email) {
        const { error } = await supabase.auth.resend({
          type: 'signup',
          email,
          options: { emailRedirectTo: `${window.location.origin}/login?verified=1` },
        });
        if (error) throw authError(error);
      },

      async signOut() {
        await supabase.auth.signOut();
        setProfile(null);
      },
    };
  }, [session, profile, profileError, sessionReady, profileLoading, userId, loadProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Supabase reports an unreachable server as "Failed to fetch"; say what that means. */
export function authError(error) {
  const offline = error?.name === 'AuthRetryableFetchError' || /failed to fetch|networkerror|load failed/i.test(error?.message || '');
  if (!offline) return error;
  const friendly = new Error(
    navigator.onLine === false
      ? 'You seem to be offline. Check your connection and try again.'
      : 'Can’t reach the sign-in service right now. Please try again in a moment.'
  );
  friendly.cause = error;
  return friendly;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
