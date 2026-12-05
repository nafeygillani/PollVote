import { mockPolls } from '../data/mockPolls.js';

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const USE_MOCK = import.meta.env.VITE_USE_MOCK; // 'true' | 'false' | undefined

async function request(path, options = {}) {
  const res = await fetch(`${API_URL}/api${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body?.error?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.fromApi = Boolean(body?.error); // false when a proxy/host answered instead of our API
    throw err;
  }
  return body;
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

export function fetchHealth() {
  return request('/health');
}
