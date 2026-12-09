/**
 * Turns whatever was pasted into VITE_SUPABASE_URL into the project's API address.
 * Accepts the API URL itself (with or without a path or trailing slash) and also
 * a Supabase dashboard link, which is an easy thing to copy by mistake:
 *   https://supabase.com/dashboard/project/<ref>/settings/api -> https://<ref>.supabase.co
 */
export function supabaseApiUrl(raw) {
  const value = (raw || '').trim();
  if (!value) return '';
  try {
    const url = new URL(value);
    const ref = /(^|\.)supabase\.com$/.test(url.hostname) && url.pathname.match(/\/project\/([a-z0-9]+)/)?.[1];
    if (ref) return `https://${ref}.supabase.co`;
    return url.origin;
  } catch {
    return value;
  }
}
