import { createClient } from '@supabase/supabase-js';
import env from '../config/env.js';

const CACHE_TTL_MS = 60_000;
const cache = new Map(); // access token -> { user, expires }

const supabase =
  env.supabaseUrl && env.supabaseAnonKey
    ? createClient(env.supabaseUrl, env.supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

/**
 * Asks Supabase which user an access token belongs to.
 * Returns the Supabase user object, or null if the token is invalid or expired.
 */
async function verifyWithSupabase(token) {
  const hit = cache.get(token);
  if (hit && hit.expires > Date.now()) return hit.user;

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    cache.delete(token);
    return null;
  }

  cache.set(token, { user: data.user, expires: Date.now() + CACHE_TTL_MS });
  if (cache.size > 1000) cache.delete(cache.keys().next().value);
  return data.user;
}

let verifier = supabase ? verifyWithSupabase : null;

export function isAuthConfigured() {
  return Boolean(verifier);
}

export function verifyAccessToken(token) {
  return verifier(token);
}

/** Lets tests swap Supabase for a fake verifier. */
export function setTokenVerifier(fn) {
  verifier = fn;
  cache.clear();
}
