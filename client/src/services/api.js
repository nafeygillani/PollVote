import { mockPolls } from '../data/mockPolls.js';
import { filterPolls, listParams } from '../utils/poll.js';
import { getAccessToken } from '../lib/supabase.js';

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
// 'true' = always demo data, 'false' = never. Unset: fall back to demo data only in
// development, so a production site never shows made-up polls when the API is asleep.
const USE_MOCK = import.meta.env.VITE_USE_MOCK || (import.meta.env.PROD ? 'false' : '');

async function request(path, { method = 'GET', body } = {}) {
  const token = await getAccessToken();
  let res;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    const err = new Error('Can’t reach the server. Check your connection and try again.');
    err.status = 0;
    err.network = true;
    throw err;
  }
  if (res.status === 204) return {};
  const fallback = res.status >= 500 ? 'The server ran into a problem. Please try again.' : `Request failed (${res.status})`;

  // Anything but JSON means something other than our API answered (a proxy page, or the
  // frontend host itself when VITE_API_URL is missing)
  if (!(res.headers.get('content-type') || '').includes('application/json')) {
    const err = new Error(res.ok ? 'The server sent an unexpected reply. The API address may be set up incorrectly.' : fallback);
    err.status = res.ok ? 502 : res.status;
    err.fromApi = false;
    throw err;
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json?.error?.message || fallback);
    err.status = res.status;
    err.details = json?.error?.details;
    err.fromApi = Boolean(json?.error); // false when a proxy/host answered instead of our API
    throw err;
  }
  return json;
}

/**
 * Calls the API; if it is unreachable (and mock mode isn't disabled) falls back to demo data.
 * Returns { data, isDemo }.
 */
async function withFallback(apiCall, mockValue) {
  const demo = () => ({ data: null, meta: undefined, ...mockValue(), isDemo: true });
  if (USE_MOCK === 'true') return demo();
  try {
    const body = await apiCall();
    return { data: body.data, meta: body.meta, isDemo: false };
  } catch (err) {
    // Network error, proxy error (Vite returns 500 when :5000 is down) or API without a database
    const unreachable = !err.fromApi || [502, 503, 504].includes(err.status);
    if (USE_MOCK !== 'false' && unreachable) return demo();
    throw err;
  }
}

const live = (apiCall) => apiCall().then((body) => ({ data: body.data, meta: body.meta, isDemo: false }));

// ---------- polls ----------

/** filters: { status, type, q, sort, page } – see LIST_DEFAULTS in utils/poll.js */
export function fetchPolls(filters = {}) {
  const query = new URLSearchParams(listParams(filters)).toString();
  return withFallback(
    () => request(`/polls${query ? `?${query}` : ''}`),
    () => filterPolls(mockPolls, filters)
  );
}

export function fetchPoll(id) {
  return withFallback(
    () => request(`/polls/${id}`),
    () => {
      const poll = mockPolls.find((p) => p._id === id);
      if (!poll) {
        const err = new Error('Poll not found');
        err.status = 404;
        throw err;
      }
      return { data: poll };
    }
  );
}

export const fetchMyPolls = () => live(() => request('/polls/mine'));
export const fetchPollForEdit = (id) => live(() => request(`/polls/${id}`));

export const createPoll = (poll) => request('/polls', { method: 'POST', body: poll }).then((r) => r.data);
export const updatePoll = (id, changes) => request(`/polls/${id}`, { method: 'PATCH', body: changes }).then((r) => r.data);
export const closePoll = (id) => request(`/polls/${id}/close`, { method: 'POST' }).then((r) => r.data);
export const deletePoll = (id) => request(`/polls/${id}`, { method: 'DELETE' });

/** answers: [{ question, optionIds }] */
export const submitVote = (id, answers) =>
  request(`/polls/${id}/votes`, { method: 'POST', body: { answers } }).then((r) => r.data);

// ---------- account ----------

export const fetchMe = () => request('/auth/me').then((r) => r.data);

export function fetchHealth() {
  return request('/health');
}
