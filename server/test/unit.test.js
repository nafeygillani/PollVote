// Unit tests for the rules that don't need a database: input parsing, ballot
// checks, list filters, poll status and rate limiting.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Poll, Question } from '../src/models/index.js';
import { parsePollFields, parseQuestions } from '../src/services/pollInput.js';
import { emailAllowed, validateBallot } from '../src/services/voting.js';
import { baseFilter, parseListQuery, statusCondition } from '../src/services/pollQuery.js';
import rateLimit from '../src/middleware/rateLimit.js';
import { supabaseApiUrl } from '../src/config/env.js';

const fails = (fn, status, detailKey) => {
  try {
    fn();
  } catch (err) {
    assert.equal(err.status, status);
    if (detailKey) assert.ok(err.details?.[detailKey], `expected an error for ${detailKey}, got ${JSON.stringify(err.details)}`);
    return err;
  }
  assert.fail('expected an error');
};

const day = 86_400_000;

describe('poll status (derived from dates)', () => {
  const poll = (fields) => new Poll({ title: 'Status test', organizer: new mongoose.Types.ObjectId(), ...fields });

  test('draft, upcoming, open and closed', () => {
    const now = Date.now();
    assert.equal(poll({ isPublished: false, closesAt: new Date(now + day) }).status, 'draft');
    assert.equal(poll({ isPublished: true, opensAt: new Date(now + day), closesAt: new Date(now + 2 * day) }).status, 'upcoming');
    assert.equal(poll({ isPublished: true, opensAt: new Date(now - day), closesAt: new Date(now + day) }).status, 'open');
    assert.equal(poll({ isPublished: true, opensAt: new Date(now - 2 * day), closesAt: new Date(now - 1) }).status, 'closed');
  });

  test('a poll closes exactly at its closing time', () => {
    const closesAt = new Date(Date.now() - 1);
    assert.equal(poll({ isPublished: true, opensAt: new Date(Date.now() - day), closesAt }).isAcceptingVotes(), false);
  });

  test('the model refuses a closing time before the opening time', () => {
    const err = poll({ opensAt: new Date(Date.now() + day), closesAt: new Date() }).validateSync();
    assert.ok(err?.errors?.closesAt);
  });

  test('question totals add up every option', () => {
    const q = new Question({
      poll: new mongoose.Types.ObjectId(),
      text: 'Q',
      options: [{ text: 'A', voteCount: 3 }, { text: 'B', voteCount: 4 }, { text: 'C' }],
    });
    assert.equal(q.totalVotes, 7);
  });
});

describe('poll input', () => {
  test('trims and keeps only known fields', () => {
    const out = parsePollFields({ title: '  Hello  ', type: 'election', isPublished: true, organizer: 'x', totalResponses: 99 });
    assert.deepEqual(out, { title: 'Hello', type: 'election', isPublished: true });
  });

  test('rejects bad titles, types, visibility and dates', () => {
    fails(() => parsePollFields({ title: 'ab' }), 400, 'title');
    fails(() => parsePollFields({ title: 'x'.repeat(141) }), 400, 'title');
    fails(() => parsePollFields({ type: 'referendum' }), 400, 'type');
    fails(() => parsePollFields({ resultsVisibility: 'never' }), 400, 'resultsVisibility');
    fails(() => parsePollFields({ isPublished: 'yes' }), 400, 'isPublished');
    fails(() => parsePollFields({ closesAt: 'tomorrow-ish' }), 400, 'closesAt');
    fails(() => parsePollFields({ opensAt: null }), 400, 'opensAt');
  });

  test('normalises email domains', () => {
    assert.deepEqual(parsePollFields({ allowedEmailDomains: '@Uni.edu, uni.edu, cs.uni.edu' }).allowedEmailDomains, [
      'uni.edu',
      'cs.uni.edu',
    ]);
    fails(() => parsePollFields({ allowedEmailDomains: ['not a domain'] }), 400, 'allowedEmailDomains');
  });

  test('questions need text and 2–20 distinct options', () => {
    fails(() => parseQuestions([]), 400, 'questions');
    fails(() => parseQuestions('nope'), 400, 'questions');
    fails(() => parseQuestions([{ text: '', options: ['A', 'B'] }]), 400, 'questions[0].text');
    fails(() => parseQuestions([{ text: 'Q', options: ['A'] }]), 400, 'questions[0].options');
    fails(() => parseQuestions([{ text: 'Q', options: ['A', ' a '] }]), 400, 'questions[0].options');
    fails(() => parseQuestions([{ text: 'Q', options: Array.from({ length: 21 }, (_, i) => `O${i}`) }]), 400, 'questions[0].options');
    fails(() => parseQuestions(Array.from({ length: 51 }, () => ({ text: 'Q', options: ['A', 'B'] }))), 400, 'questions');
  });

  test('maxSelections must fit the number of options', () => {
    fails(() => parseQuestions([{ text: 'Q', type: 'multiple', maxSelections: 3, options: ['A', 'B'] }]), 400, 'questions[0].maxSelections');
    fails(() => parseQuestions([{ text: 'Q', type: 'multiple', maxSelections: 1.5, options: ['A', 'B'] }]), 400, 'questions[0].maxSelections');
    const [q] = parseQuestions([{ text: 'Q', type: 'single', maxSelections: 2, options: ['A', 'B'] }]);
    assert.equal(q.maxSelections, null, 'ignored for single choice');
  });

  test('keeps order, required flag and option objects', () => {
    const qs = parseQuestions([
      { text: 'First', options: [{ text: 'A' }, 'B'] },
      { text: 'Second', isRequired: false, type: 'multiple', maxSelections: '2', options: ['X', 'Y', 'Z'] },
    ]);
    assert.deepEqual(
      qs.map((q) => [q.order, q.isRequired, q.maxSelections, q.options.map((o) => o.text)]),
      [
        [0, true, null, ['A', 'B']],
        [1, false, 2, ['X', 'Y', 'Z']],
      ]
    );
  });
});

describe('ballot checks', () => {
  const id = () => new mongoose.Types.ObjectId();
  const single = { _id: id(), text: 'Single', type: 'single', isRequired: true, options: [{ _id: id() }, { _id: id() }] };
  const multi = {
    _id: id(),
    text: 'Multi',
    type: 'multiple',
    maxSelections: 2,
    isRequired: true,
    options: [{ _id: id() }, { _id: id() }, { _id: id() }],
  };
  const optional = { _id: id(), text: 'Optional', type: 'single', isRequired: false, options: [{ _id: id() }, { _id: id() }] };
  const questions = [single, multi, optional];
  const ans = (q, ...idx) => ({ question: String(q._id), optionIds: idx.map((i) => String(q.options[i]._id)) });

  test('accepts a valid ballot and skips empty optional answers', () => {
    const out = validateBallot(questions, [ans(single, 0), ans(multi, 0, 2), ans(optional)]);
    assert.equal(out.length, 2);
  });

  test('removes repeated option ids', () => {
    const out = validateBallot(questions, [ans(single, 1, 1), ans(multi, 0)]);
    assert.deepEqual(out[0].optionIds, [String(single.options[1]._id)]);
  });

  test('enforces voting limits', () => {
    fails(() => validateBallot(questions, 'all of them'), 400);
    fails(() => validateBallot(questions, [ans(single, 0, 1), ans(multi, 0)]), 400);
    fails(() => validateBallot(questions, [ans(single, 0), ans(multi, 0, 1, 2)]), 400);
    fails(() => validateBallot(questions, [ans(single, 0), ans(single, 1), ans(multi, 0)]), 400);
    fails(() => validateBallot(questions, [ans(single, 0), { question: String(id()), optionIds: [] }]), 400);
    fails(() => validateBallot(questions, [ans(single, 0), { question: String(multi._id), optionIds: ['not-an-id'] }]), 400);
  });

  test('lists missing required questions', () => {
    const err = fails(() => validateBallot(questions, [ans(single, 0)]), 400, 'missing');
    assert.deepEqual(err.details.missing, [String(multi._id)]);
  });

  test('email domains match exactly or as a subdomain', () => {
    const poll = { allowedEmailDomains: ['uni.edu'] };
    assert.equal(emailAllowed(poll, 'a@uni.edu'), true);
    assert.equal(emailAllowed(poll, 'a@cs.uni.edu'), true);
    assert.equal(emailAllowed(poll, 'a@notuni.edu'), false);
    assert.equal(emailAllowed(poll, 'a@uni.edu.evil.com'), false);
    assert.equal(emailAllowed({ allowedEmailDomains: [] }, 'anyone@gmail.com'), true);
  });
});

describe('list filters', () => {
  const opts = { statuses: ['open', 'upcoming', 'closed'] };

  test('defaults', () => {
    assert.deepEqual(parseListQuery({}, opts), { status: null, type: null, search: '', sort: 'newest', page: 1, limit: 12 });
    assert.equal(parseListQuery({ status: 'all', type: 'all' }, opts).status, null);
  });

  test('rejects unknown values', () => {
    fails(() => parseListQuery({ status: 'draft' }, opts), 400, 'status');
    fails(() => parseListQuery({ type: 'quiz' }, opts), 400, 'type');
    fails(() => parseListQuery({ sort: 'random' }, opts), 400, 'sort');
    fails(() => parseListQuery({ page: '0' }, opts), 400, 'page');
    fails(() => parseListQuery({ limit: '51' }, opts), 400, 'limit');
    fails(() => parseListQuery({ q: 'x'.repeat(101) }, opts), 400, 'q');
  });

  test('uses the first value when a parameter is repeated', () => {
    assert.equal(parseListQuery({ status: ['open', 'closed'] }, opts).status, 'open');
  });

  test('status conditions match the status virtual', () => {
    const now = new Date('2026-06-01T12:00:00Z');
    assert.deepEqual(statusCondition('open', now), { isPublished: true, opensAt: { $lte: now }, closesAt: { $gt: now } });
    assert.deepEqual(statusCondition('closed', now), { isPublished: true, closesAt: { $lte: now } });
    assert.deepEqual(statusCondition('draft', now), { isPublished: false });
  });

  test('search is escaped so it is matched literally', () => {
    const filter = baseFilter({ isPublished: true }, { type: 'survey', search: 'a+b (c)' });
    const re = filter.$or[0].title;
    assert.ok(re.test('Is A+B (C) right?'));
    assert.ok(!re.test('aab c'));
    assert.equal(filter.type, 'survey');
  });
});

describe('rate limiting', () => {
  const run = (limiter, req) =>
    new Promise((resolve) => {
      const headers = {};
      const res = { set: (k, v) => (headers[k] = v) };
      limiter({ method: 'POST', ip: '1.2.3.4', get: () => '', ...req }, res, (err) => resolve({ err, headers }));
    });

  test('allows up to the limit, then answers 429 with Retry-After', async () => {
    const limiter = rateLimit({ name: 'Test', windowMs: 60_000, max: 2 });
    assert.equal((await run(limiter)).err, undefined);
    assert.equal((await run(limiter)).err, undefined);
    const third = await run(limiter);
    assert.equal(third.err.status, 429);
    assert.ok(Number(third.headers['Retry-After']) > 0);
  });

  test('counts signed-in users separately from their shared IP', async () => {
    const limiter = rateLimit({ name: 'Test', windowMs: 60_000, max: 1 });
    const as = (token) => ({ get: () => `Bearer ${token}` });
    assert.equal((await run(limiter, as('alice'))).err, undefined);
    assert.equal((await run(limiter, as('bob'))).err, undefined);
    assert.equal((await run(limiter, as('alice'))).err.status, 429);
  });

  test('only counts the listed methods', async () => {
    const limiter = rateLimit({ name: 'Test', windowMs: 60_000, max: 1, methods: ['POST'] });
    for (let i = 0; i < 3; i += 1) assert.equal((await run(limiter, { method: 'GET' })).err, undefined);
  });
});

describe('SUPABASE_URL', () => {
  test('accepts the API URL, with or without a path', () => {
    assert.equal(supabaseApiUrl('https://abcd1234.supabase.co'), 'https://abcd1234.supabase.co');
    assert.equal(supabaseApiUrl(' https://abcd1234.supabase.co/auth/v1/ '), 'https://abcd1234.supabase.co');
  });

  test('turns a dashboard link into the API URL', () => {
    assert.equal(
      supabaseApiUrl('https://supabase.com/dashboard/project/abcd1234/settings/api-keys'),
      'https://abcd1234.supabase.co'
    );
  });

  test('leaves empty values empty', () => {
    assert.equal(supabaseApiUrl(''), '');
    assert.equal(supabaseApiUrl(undefined), '');
  });
});
