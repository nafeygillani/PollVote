import { describe, expect, test } from 'vitest';
import { filterPolls, getPollStatus, leaders, listParams, percent, questionTotal, relativeTime, timingLabel } from './poll.js';

const DAY = 86_400_000;
const at = (days) => new Date(Date.now() + days * DAY).toISOString();

describe('result calculations', () => {
  test('percentages have one decimal and handle zero votes', () => {
    expect(percent(1, 3)).toBe(33.3);
    expect(percent(2, 3)).toBe(66.7);
    expect(percent(5, 5)).toBe(100);
    expect(percent(0, 0)).toBe(0);
  });

  test('question totals add every option', () => {
    expect(questionTotal({ options: [{ voteCount: 2 }, { voteCount: 5 }, {}] })).toBe(7);
  });

  test('leaders: one winner, a tie, or nobody yet', () => {
    const opt = (id, voteCount) => ({ _id: id, voteCount });
    expect(leaders({ options: [opt('a', 3), opt('b', 1)] }).map((o) => o._id)).toEqual(['a']);
    expect(leaders({ options: [opt('a', 2), opt('b', 2), opt('c', 0)] }).map((o) => o._id)).toEqual(['a', 'b']);
    expect(leaders({ options: [opt('a', 0), opt('b', 0)] })).toEqual([]);
  });
});

describe('poll status and timing', () => {
  test('uses the status from the API when present', () => {
    expect(getPollStatus({ status: 'closed', isPublished: true, opensAt: at(-1), closesAt: at(1) })).toBe('closed');
  });

  test('derives status from dates for demo data', () => {
    expect(getPollStatus({ isPublished: false, closesAt: at(1) })).toBe('draft');
    expect(getPollStatus({ isPublished: true, opensAt: at(1), closesAt: at(2) })).toBe('upcoming');
    expect(getPollStatus({ isPublished: true, opensAt: at(-1), closesAt: at(1) })).toBe('open');
    expect(getPollStatus({ isPublished: true, opensAt: at(-2), closesAt: at(-1) })).toBe('closed');
  });

  test('timing labels', () => {
    expect(timingLabel({ isPublished: true, opensAt: at(-1), closesAt: at(3) })).toMatch(/^Closes in 3 days$/);
    expect(timingLabel({ isPublished: true, opensAt: at(2), closesAt: at(3) })).toMatch(/^Opens in 2 days$/);
    expect(timingLabel({ isPublished: false, closesAt: at(3) })).toBe('Not published');
    expect(relativeTime(Date.now() + 90 * 60_000)).toMatch(/2 hours|in 2 hours/);
  });
});

describe('list filters', () => {
  test('only non-default params go in the URL', () => {
    expect(listParams({ status: 'open', type: 'all', q: '', sort: 'newest', page: 1 })).toEqual({ status: 'open' });
    expect(listParams({ q: 'lib', page: 2 })).toEqual({ q: 'lib', page: 2 });
  });

  const polls = [
    { title: 'Council election', type: 'election', isPublished: true, opensAt: at(-1), closesAt: at(1), totalResponses: 4, createdAt: at(-3) },
    { title: 'Cafeteria survey', type: 'survey', description: 'Food', isPublished: true, opensAt: at(-5), closesAt: at(-1), totalResponses: 9, createdAt: at(-6) },
    { title: 'Sports week', type: 'survey', isPublished: true, opensAt: at(2), closesAt: at(4), totalResponses: 0, createdAt: at(-1) },
  ];

  test('counts every status for the tabs and filters by status', () => {
    const all = filterPolls(polls, {});
    expect(all.meta.counts).toEqual({ all: 3, open: 1, upcoming: 1, closed: 1 });
    expect(filterPolls(polls, { status: 'closed' }).data.map((p) => p.title)).toEqual(['Cafeteria survey']);
  });

  test('search, type and sort', () => {
    expect(filterPolls(polls, { q: 'FOOD' }).data).toHaveLength(1);
    expect(filterPolls(polls, { type: 'survey' }).meta.counts.all).toBe(2);
    expect(filterPolls(polls, { sort: 'popular' }).data[0].title).toBe('Cafeteria survey');
    expect(filterPolls(polls, { sort: 'newest' }).data[0].title).toBe('Sports week');
  });

  test('pages', () => {
    const page2 = filterPolls(polls, { page: 2 }, { limit: 2 });
    expect(page2.data).toHaveLength(1);
    expect(page2.meta).toMatchObject({ total: 3, page: 2, pages: 2 });
  });
});
