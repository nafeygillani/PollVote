import { createClient } from '@supabase/supabase-js';
import { supabaseApiUrl } from './supabaseUrl.js';

const rawUrl = import.meta.env.VITE_SUPABASE_URL;
const url = supabaseApiUrl(rawUrl);
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (rawUrl && url !== rawUrl.trim().replace(/\/+$/, '')) {
  console.warn(`VITE_SUPABASE_URL should be the project API URL (${url}). Using that instead of "${rawUrl}".`);
}

/** null when the Supabase env vars are missing, so the app can still show public pages. */
export const supabase = url && anonKey ? createClient(url, anonKey) : null;

export async function getAccessToken() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
