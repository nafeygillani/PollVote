import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

// Always load server/.env, whatever directory the process was started from
dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.env') });

const list = (value) =>
  (value || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

/** Project API URL from SUPABASE_URL, also accepting a dashboard link pasted by mistake. */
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

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI || '',
  clientOrigins: list(process.env.CLIENT_ORIGIN || 'http://localhost:5173'),
  supabaseUrl: supabaseApiUrl(process.env.SUPABASE_URL),
  // anon / publishable key: only used to ask Supabase who a token belongs to
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
  // Emails that always get the admin role (comma-separated)
  adminEmails: list(process.env.ADMIN_EMAILS).map((e) => e.toLowerCase()),
  // Requests allowed per 15 minutes for each signed-in user (or IP for guests); 0 turns a limit off
  rateLimit: {
    reads: Number(process.env.RATE_LIMIT_READS ?? 3000),
    writes: Number(process.env.RATE_LIMIT_WRITES ?? 100),
  },
};

env.isProd = env.nodeEnv === 'production';
env.isTest = env.nodeEnv === 'test';

const escapeRegex = (s) => s.replace(/[.+?^${}()|[\]\\]/g, (ch) => `\\${ch}`);

/**
 * Allowed browser origins. A "*" matches one subdomain label, e.g.
 * https://pollvote-*.vercel.app for Vercel preview deployments.
 */
const originPatterns = env.clientOrigins.map(
  (origin) => new RegExp(`^${escapeRegex(origin.replace(/\/$/, '')).replace(/\*/g, '[a-z0-9-]+')}$`, 'i')
);
env.isAllowedOrigin = (origin) => originPatterns.some((re) => re.test(origin));

export default env;
