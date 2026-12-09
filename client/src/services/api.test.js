import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('../lib/supabase.js', () => ({ getAccessToken: vi.fn(async () => 'token-123') }));

const { fetchPolls, submitVote, deletePoll, createPoll } = await import('./api.js');

const reply = (status, body, type = 'application/json') =>
  Promise.resolve(
    new Response(body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body), {
      status,
      headers: { 'content-type': type },
    })
  );

describe('API client', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });
  afterEach(() => vi.unstubAllGlobals());

  test('sends the access token and only non-default filters', async () => {
    fetch.mockReturnValue(reply(200, { data: [], meta: { total: 0 } }));
    const res = await fetchPolls({ status: 'open', type: 'all', q: 'lib', page: 1 });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('/api/polls?status=open&q=lib');
    expect(init.headers.Authorization).toBe('Bearer token-123');
    expect(res).toEqual({ data: [], meta: { total: 0 }, isDemo: false });
  });

  test('posts the ballot as JSON', async () => {
    fetch.mockReturnValue(reply(201, { data: { submittedAt: 'now' } }));
    await submitVote('p1', [{ question: 'q1', optionIds: ['o1'] }]);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('/api/polls/p1/votes');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ answers: [{ question: 'q1', optionIds: ['o1'] }] });
  });

  test('surfaces API errors with their status and field details', async () => {
    fetch.mockReturnValue(reply(400, { error: { message: 'Validation failed', details: { title: 'Too short' } } }));
    await expect(createPoll({})).rejects.toMatchObject({ status: 400, message: 'Validation failed', details: { title: 'Too short' } });
  });

  test('handles 204 No Content', async () => {
    fetch.mockReturnValue(reply(204));
    await expect(deletePoll('p1')).resolves.toEqual({});
  });

  test('explains network failures', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(submitVote('p1', [])).rejects.toMatchObject({ network: true, message: expect.stringMatching(/reach the server/) });
  });

  test('flags a non-JSON reply (e.g. the frontend host answering instead of the API)', async () => {
    fetch.mockReturnValue(reply(200, '<!doctype html><html></html>', 'text/html'));
    await expect(submitVote('p1', [])).rejects.toMatchObject({ status: 502, message: expect.stringMatching(/API address/) });
  });

  test('falls back to demo data in development when the API is down', async () => {
    fetch.mockReturnValue(reply(500, 'proxy error', 'text/plain'));
    const res = await fetchPolls({ status: 'closed' });
    expect(res.isDemo).toBe(true);
    expect(res.data.length).toBeGreaterThan(0);
    expect(res.meta.counts.closed).toBe(res.meta.total);
  });
});
