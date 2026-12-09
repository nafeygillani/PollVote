// Integration tests for roles, expiry, results calculations and request handling.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import env from '../src/config/env.js';
import { Poll, User } from '../src/models/index.js';
import { ballot, call, draftPoll, inDays, people, publishedPoll, useTestServer } from './helpers.js';

useTestServer();

describe('accounts and roles', () => {
  test('nobody can pick the admin role at sign-up', async () => {
    const res = await call('GET', '/auth/me', { as: 'sneaky' });
    assert.equal(res.body.data.role, 'student');
  });

  test('emails in ADMIN_EMAILS become admins', async () => {
    env.adminEmails.push('dean@campus.edu');
    try {
      const res = await call('GET', '/auth/me', { as: 'boss' });
      assert.equal(res.body.data.role, 'admin');
    } finally {
      env.adminEmails.pop();
    }
  });

  test('admins can manage any organizer’s poll', async () => {
    const poll = await publishedPoll({ title: 'Owned by Olivia' });
    const res = await call('PATCH', `/polls/${poll._id}`, { as: 'boss', body: { title: 'Fixed by the dean' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.title, 'Fixed by the dean');
  });

  test('profile updates cannot change role, email or verification', async () => {
    const res = await call('PATCH', '/auth/me', {
      as: 'stu',
      body: { name: 'Sam S.', department: 'Physics', role: 'admin', email: 'x@y.z', isVerified: true },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.name, 'Sam S.');
    assert.equal(res.body.data.department, 'Physics');
    assert.equal(res.body.data.role, 'student');
    assert.equal(res.body.data.email, 'sam@campus.edu');

    assert.equal((await call('PATCH', '/auth/me', { as: 'stu', body: { name: '  ' } })).status, 400);
    assert.equal((await call('PATCH', '/auth/me', { as: 'stu', body: { name: 'x'.repeat(81) } })).status, 400);
  });

  test('confirming the email later unlocks voting', async () => {
    const poll = await publishedPoll({ title: 'Verification poll' });
    const vote = () => call('POST', `/polls/${poll._id}/votes`, { as: 'unverified', body: ballot(poll, [[0], [0]]) });
    assert.equal((await vote()).status, 403);

    people.unverified.email_confirmed_at = new Date().toISOString();
    try {
      const res = await vote();
      assert.equal(res.status, 201);
      const me = await User.findOne({ supabaseId: 'sb-unv' });
      assert.equal(me.isVerified, true);
    } finally {
      people.unverified.email_confirmed_at = null;
    }
  });
});

describe('poll timing and expiry', () => {
  test('upcoming polls do not accept votes yet', async () => {
    const poll = await publishedPoll({ title: 'Starts later', opensAt: inDays(1), closesAt: inDays(3) });
    assert.equal(poll.status, 'upcoming');
    const res = await call('POST', `/polls/${poll._id}/votes`, { as: 'stu', body: ballot(poll, [[0], [0]]) });
    assert.equal(res.status, 403);
    assert.match(res.body.error.message, /not open yet/);
  });

  test('polls close by themselves when the closing time passes', async () => {
    const poll = await publishedPoll({ title: 'Runs out' });
    // Move the dates into the past directly, as if the time had passed
    await Poll.updateOne({ _id: poll._id }, { opensAt: new Date(Date.now() - 2 * 86_400_000), closesAt: new Date(Date.now() - 1000) });

    const fetched = await call('GET', `/polls/${poll._id}`, { as: 'stu' });
    assert.equal(fetched.body.data.status, 'closed');
    assert.equal(fetched.body.data.resultsVisible, true, 'results open up once closed');

    const res = await call('POST', `/polls/${poll._id}/votes`, { as: 'stu', body: ballot(poll, [[0], [0]]) });
    assert.equal(res.status, 403);
    assert.match(res.body.error.message, /closed/);

    assert.equal((await call('POST', `/polls/${poll._id}/close`, { as: 'org' })).status, 409);
    assert.equal((await call('PATCH', `/polls/${poll._id}`, { as: 'org', body: { title: 'Too late' } })).status, 409);
  });

  test('drafts cannot be voted on or discovered through the vote route', async () => {
    const draft = await call('POST', '/polls', { as: 'org', body: draftPoll() });
    const res = await call('POST', `/polls/${draft.body.data._id}/votes`, { as: 'stu', body: { answers: [] } });
    assert.equal(res.status, 404);
  });

  test('publishing needs a closing time in the future', async () => {
    const draft = await call('POST', '/polls', {
      as: 'org',
      body: { ...draftPoll(), opensAt: inDays(-5), closesAt: inDays(-1) },
    });
    assert.equal(draft.status, 201, 'past dates are fine on a draft');
    const publish = await call('PATCH', `/polls/${draft.body.data._id}`, { as: 'org', body: { isPublished: true } });
    assert.equal(publish.status, 400);
    assert.match(publish.body.error.details.closesAt, /future/);
  });

  test('polls can run for at most a year', async () => {
    const res = await call('POST', '/polls', { as: 'org', body: { ...draftPoll(), closesAt: inDays(400) } });
    assert.equal(res.status, 400);
  });
});

describe('results', () => {
  test('counts, totals and per-question numbers are exact', async () => {
    const poll = await publishedPoll({ title: 'Count check', resultsVisibility: 'always' });
    const votes = [
      ['stu', [[0], [0, 1], [1]]],
      ['stu2', [[0], [1], []]],
      ['stu3', [[2], [1, 2], [0]]],
    ];
    for (const [who, picks] of votes) {
      const res = await call('POST', `/polls/${poll._id}/votes`, { as: who, body: ballot(poll, picks) });
      assert.equal(res.status, 201, `${who} should be able to vote`);
    }

    const { body } = await call('GET', `/polls/${poll._id}`);
    const [q1, q2, q3] = body.data.questions;
    assert.equal(body.data.totalResponses, 3);
    assert.deepEqual(q1.options.map((o) => o.voteCount), [2, 0, 1]);
    assert.deepEqual(q2.options.map((o) => o.voteCount), [1, 3, 1]);
    assert.deepEqual(q3.options.map((o) => o.voteCount), [1, 1]);
    assert.equal(q1.totalVotes, 3);
    assert.equal(q2.totalVotes, 5, 'multiple choice counts every selection');
    assert.equal(q3.totalVotes, 2, 'the skipped optional question is not counted');
  });

  test('"after_close" keeps counts sealed for voters until the poll closes', async () => {
    const poll = await publishedPoll({ title: 'Sealed', resultsVisibility: 'after_close' });
    const vote = await call('POST', `/polls/${poll._id}/votes`, { as: 'stu', body: ballot(poll, [[1], [0]]) });
    assert.equal(vote.status, 201);
    assert.equal(vote.body.data.resultsVisible, false);
    assert.equal(vote.body.data.poll.questions[0].options[1].voteCount, undefined);

    const owner = await call('GET', `/polls/${poll._id}`, { as: 'org' });
    assert.equal(owner.body.data.questions[0].options[1].voteCount, 1, 'organizers always see counts');

    await call('POST', `/polls/${poll._id}/close`, { as: 'org' });
    const after = await call('GET', `/polls/${poll._id}`);
    assert.equal(after.body.data.resultsVisible, true);
    assert.equal(after.body.data.questions[0].options[1].voteCount, 1);
  });

  test('"always" shows live counts to guests', async () => {
    const poll = await publishedPoll({ title: 'Open book', resultsVisibility: 'always' });
    const res = await call('GET', `/polls/${poll._id}`);
    assert.equal(res.body.data.resultsVisible, true);
    assert.equal(res.body.data.questions[0].options[0].voteCount, 0);
  });

  test('list views never include option counts', async () => {
    const res = await call('GET', '/polls?limit=50');
    for (const p of res.body.data) {
      assert.equal(p.questions, undefined);
      assert.equal(typeof p.questionCount, 'number');
    }
  });
});

describe('request handling', () => {
  test('health check reports the database', async () => {
    const res = await call('GET', '/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.database, 'connected');
  });

  test('bad ids, unknown routes and broken JSON get clear errors', async () => {
    assert.equal((await call('GET', '/polls/not-an-id')).status, 400);
    assert.equal((await call('GET', '/polls/64b000000000000000000000')).status, 404);
    assert.equal((await call('GET', '/nope')).status, 404);

    const broken = await call('POST', '/polls', { as: 'org', body: '{"title": ' });
    assert.equal(broken.status, 400);
    assert.equal(broken.body.error.message, 'Request body is not valid JSON');
  });

  test('client errors come back without stack traces', async () => {
    const res = await call('GET', '/polls/not-an-id');
    assert.equal(res.body.error.stack, undefined);
  });

  test('CORS only answers allowed origins', async () => {
    const allowed = await call('GET', '/health', { headers: { Origin: env.clientOrigins[0] } });
    assert.equal(allowed.headers.get('access-control-allow-origin'), env.clientOrigins[0]);

    const blocked = await call('GET', '/health', { headers: { Origin: 'https://evil.example' } });
    assert.equal(blocked.status, 200);
    assert.equal(blocked.headers.get('access-control-allow-origin'), null);
  });

  test('responses carry rate limit and security headers', async () => {
    const res = await call('GET', '/polls');
    assert.match(res.headers.get('ratelimit-reads'), /limit=\d+/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-powered-by'), null);
  });
});
