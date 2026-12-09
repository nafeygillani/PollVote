#!/usr/bin/env node
// Checks a deployment end to end: frontend -> API -> database.
//
//   npm run smoke -- --api https://pollvote-api.onrender.com --web https://pollvote.vercel.app
//
// Either flag can be left out to check only that half. Nothing is written:
// every request is a read, plus one unauthenticated write that must be refused.

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .join(' ')
    .split(/\s*--/)
    .filter(Boolean)
    .map((pair) => pair.trim().split(/[\s=]+/))
);
const api = args.api?.replace(/\/$/, '');
const web = args.web?.replace(/\/$/, '');

if (!api && !web) {
  console.error('Usage: npm run smoke -- --api <API URL> --web <frontend URL>');
  process.exit(2);
}

let failures = 0;
const pass = (msg) => console.log(`  ✔ ${msg}`);
const fail = (msg, detail) => {
  failures += 1;
  console.log(`  ✖ ${msg}${detail ? `\n      ${detail}` : ''}`);
};
const check = (ok, msg, detail) => (ok ? pass(msg) : fail(msg, detail));

async function get(url, init = {}) {
  const res = await fetch(url, { redirect: 'follow', ...init, signal: AbortSignal.timeout(30_000) });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { res, text, json };
}

/** Free Render services sleep when idle; give the first request time to wake it. */
async function wakeApi() {
  const started = Date.now();
  while (Date.now() - started < 120_000) {
    try {
      const r = await get(`${api}/api/health`);
      if (r.res.ok) return r;
    } catch {
      /* still waking up */
    }
    process.stdout.write('    waiting for the API to wake up…\r');
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  return null;
}

async function checkApi() {
  console.log(`\nAPI  ${api}`);
  const health = await wakeApi();
  if (!health) return fail('API answers /api/health', 'No healthy response within 2 minutes');
  pass(`API is up (${health.json?.service || 'unknown service'})`);
  check(health.json?.database === 'connected', 'API is connected to MongoDB', `database: ${health.json?.database}`);

  const list = await get(`${api}/api/polls?limit=5`);
  check(list.res.ok && Array.isArray(list.json?.data), 'Poll list loads from the database', `${list.res.status} ${list.text.slice(0, 120)}`);
  if (list.json?.meta) pass(`${list.json.meta.total} published poll(s); counts ${JSON.stringify(list.json.meta.counts)}`);

  const first = list.json?.data?.[0];
  if (first) {
    const one = await get(`${api}/api/polls/${first._id}`);
    check(one.res.ok && Array.isArray(one.json?.data?.questions), `Poll detail loads ("${first.title}")`);
  }

  const bad = await get(`${api}/api/polls?status=nonsense`);
  check(bad.res.status === 400, 'Invalid filters are rejected (400)', `got ${bad.res.status}`);

  const anon = await get(`${api}/api/polls`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  check(anon.res.status === 401, 'Creating a poll without logging in is refused (401)', `got ${anon.res.status}`);

  const me = await get(`${api}/api/auth/me`, { headers: { Authorization: 'Bearer not-a-real-token' } });
  check(me.res.status === 401, 'Supabase rejects a fake token (401)', `got ${me.res.status} ${me.text.slice(0, 120)}`);

  check(health.res.headers.get('x-content-type-options') === 'nosniff', 'Security headers are set');
  check(!!list.res.headers.get('ratelimit-reads'), 'Rate limiting is active');

  if (web) {
    const origin = new URL(web).origin;
    const cors = await get(`${api}/api/health`, { headers: { Origin: origin } });
    check(
      cors.res.headers.get('access-control-allow-origin') === origin,
      `CORS allows the frontend (${origin})`,
      `Add ${origin} to CLIENT_ORIGIN on Render`
    );
  }
  const evil = await get(`${api}/api/health`, { headers: { Origin: 'https://not-pollvote.example' } });
  check(!evil.res.headers.get('access-control-allow-origin'), 'CORS blocks other websites');
}

async function checkWeb() {
  console.log(`\nWeb  ${web}`);
  const home = await get(web);
  check(home.res.ok && home.text.includes('id="root"'), 'Frontend serves the app');

  const deep = await get(`${web}/polls/some-poll-id/results`);
  check(deep.res.ok && deep.text.includes('id="root"'), 'Deep links work after a refresh (SPA rewrite)', `got ${deep.res.status}`);

  const script = home.text.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  if (!script) return fail('Found the app bundle', 'No /assets/*.js script tag in index.html');
  const bundle = await get(`${web}${script}`);
  check(
    bundle.res.headers.get('cache-control')?.includes('immutable'),
    'Built assets are cached long-term'
  );
  if (api) {
    check(bundle.text.includes(new URL(api).host), 'Frontend is built with VITE_API_URL pointing at the API', 'Set VITE_API_URL on Vercel and redeploy');
  }
  await checkSupabase(bundle.text);
}

/** Finds the Supabase project the frontend was built with and checks it really answers. */
async function checkSupabase(bundle) {
  const apiUrl = bundle.match(/"https:\/\/([a-z0-9]{20})\.supabase\.co\/?"/);
  const dashboard = bundle.match(/"https:\/\/supabase\.com\/dashboard\/project\/([a-z0-9]+)[^"]*"/);
  const ref = apiUrl?.[1] || dashboard?.[1];
  if (!ref) return fail('Frontend is built with a Supabase project URL', 'Set VITE_SUPABASE_URL on Vercel to https://<project>.supabase.co and redeploy');
  if (apiUrl) pass(`Frontend uses Supabase project ${ref}`);
  else console.log(`  ! VITE_SUPABASE_URL is a dashboard link; the app converts it, but set it to https://${ref}.supabase.co`);

  if (/"sb_secret_[A-Za-z0-9_-]+"/.test(bundle)) {
    return fail('No secret Supabase key in the frontend', 'A secret key is in the public bundle: rotate it in Supabase now');
  }
  const key = bundle.match(/"(sb_publishable_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)"/)?.[1];
  if (!key) return fail('Frontend is built with the Supabase publishable key', 'Set VITE_SUPABASE_ANON_KEY on Vercel and redeploy');
  if (key.startsWith('eyJ') && JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role !== 'anon') {
    return fail('The key in the frontend is the anon/publishable key', 'A secret key is in the public bundle: rotate it in Supabase now');
  }
  const settings = await get(`https://${ref}.supabase.co/auth/v1/settings`, { headers: { apikey: key } });
  check(settings.res.ok, 'Supabase Auth answers with the frontend’s URL and key', `got ${settings.res.status} ${settings.text.slice(0, 120)}`);
  if (settings.json) check(settings.json.external?.email !== false, 'Email sign-up is enabled in Supabase');
}

if (api) await checkApi();
if (web) await checkWeb();

console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
