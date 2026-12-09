import { mockPolls } from '../data/mockPolls.js';
import { getAccessToken } from '../lib/supabase.js';

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const USE_MOCK = import.meta.env.VITE_USE_MOCK; // 'true' | 'false' | undefined

async function request(path, { method = 'GET', body } = {}) {
  const token = await getAccessToken();
  const res = await fetch(`${API_URL}/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return {};
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json?.error?.message || `Request failed (${res.status})`);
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
  if (USE_MOCK === 'true') return { data: mockValue(), isDemo: true };
  try {
    const body = await apiCall();
    return { data: body.data, isDemo: false };
  } catch (err) {
    // Network error, proxy error (Vite returns 500 when :5000 is down) or API without a database
    const unreachable = !err.fromApi || [502, 503, 504].includes(err.status);
    if (USE_MOCK !== 'false' && unreachable) return { data: mockValue(), isDemo: true };
    throw err;
  }
}

const live = (apiCall) => apiCall().then((body) => ({ data: body.data, isDemo: false }));

// ---------- polls ----------

export function fetchPolls() {
  return withFallback(
    () => request('/polls'),
    () => mockPolls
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
      return poll;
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
