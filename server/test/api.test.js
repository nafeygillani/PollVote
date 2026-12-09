// API tests for poll CRUD, auth and voting.
// Uses a separate "pollvote_test" database on the same cluster and a fake
// token verifier in place of Supabase. Run with: npm test -w server
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import env from '../src/config/env.js';
import app from '../src/app.js';
import { Poll, Question, User, Vote } from '../src/models/index.js';
import { setTokenVerifier } from '../src/services/authProvider.js';

const confirmed = '2026-01-01T00:00:00Z';
const people = {
  org: { id: 'sb-org', email: 'org@campus.edu', email_confirmed_at: confirmed, user_metadata: { name: 'Olivia Organizer', role: 'organizer' } },
  org2: { id: 'sb-org2', email: 'other@campus.edu', email_confirmed_at: confirmed, user_metadata: { name: 'Other Organizer', role: 'organizer' } },
  stu: { id: 'sb-stu', email: 'sam@campus.edu', email_confirmed_at: confirmed, user_metadata: { name: 'Sam Student' } },
  stu2: { id: 'sb-stu2', email: 'sara@campus.edu', email_confirmed_at: confirmed, user_metadata: { name: 'Sara Student' } },
  unverified: { id: 'sb-unv', email: 'new@campus.edu', email_confirmed_at: null, user_metadata: { name: 'New Student' } },
  outsider: { id: 'sb-out', email: 'guest@gmail.com', email_confirmed_at: confirmed, user_metadata: { name: 'Guest', role: 'student' } },
};

let server;

// The Atlas user may not be allowed to drop databases, so empty each collection instead
const clearAll = () => Promise.all([User, Poll, Question, Vote].map((M) => M.deleteMany({})));
let base;

async function call(method, path, { as, body } = {}) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(as && { Authorization: `Bearer ${as}` }),
    },
    body: body && JSON.stringify(body),
  });
  const json = res.status === 204 ? null : await res.json();
  return { status: res.status, body: json };
}

const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString();

const draftPoll = () => ({
  title: 'Cafeteria survey',
  description: 'Help us improve lunch',
  type: 'survey',
  closesAt: inDays(7),
  resultsVisibility: 'after_vote',
  questions: [
    { text: 'How is the food?', type: 'single', options: ['Good', 'Okay', 'Bad'] },
    { text: 'What should we add?', type: 'multiple', maxSelections: 2, options: ['Salads', 'Pasta', 'Wraps'] },
    { text: 'Would you pay more?', type: 'single', isRequired: false, options: ['Yes', 'No'] },
  ],
});

before(async () => {
  if (!env.mongoUri) throw new Error('MONGODB_URI is required to run the API tests');
  setTokenVerifier(async (token) => people[token] || null);
  await mongoose.connect(env.mongoUri, { dbName: 'pollvote_test', serverSelectionTimeoutMS: 15000 });
  await Promise.all([User.init(), Poll.init(), Question.init(), Vote.init()]);
  await clearAll();
  server = app.listen(0);
  base = `http://localhost:${server.address().port}`;
});

after(async () => {
  await clearAll();
  await mongoose.disconnect();
  server?.close();
});

describe('auth', () => {
  test('rejects requests without a token', async () => {
    const res = await call('POST', '/polls', { body: draftPoll() });
    assert.equal(res.status, 401);
  });

  test('rejects an invalid token', async () => {
    const res = await call('GET', '/auth/me', { as: 'nobody' });
    assert.equal(res.status, 401);
  });

  test('creates a profile from the Supabase user on first request', async () => {
    const res = await call('GET', '/auth/me', { as: 'org' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.role, 'organizer');
    assert.equal(res.body.data.isVerified, true);
    assert.equal(res.body.data.name, 'Olivia Organizer');
  });

  test('students cannot create polls', async () => {
    const res = await call('POST', '/polls', { as: 'stu', body: draftPoll() });
    assert.equal(res.status, 403);
  });
});

describe('poll lifecycle and voting', () => {
  let pollId;
  let q;

  test('rejects a poll without questions or with bad timing', async () => {
    const noQuestions = await call('POST', '/polls', { as: 'org', body: { ...draftPoll(), questions: [] } });
    assert.equal(noQuestions.status, 400);

    const badTiming = await call('POST', '/polls', {
      as: 'org',
      body: { ...draftPoll(), opensAt: inDays(3), closesAt: inDays(1) },
    });
    assert.equal(badTiming.status, 400);
    assert.match(badTiming.body.error.details.closesAt, /after the opening time/);

    const emptyOption = await call('POST', '/polls', {
      as: 'org',
      body: { ...draftPoll(), questions: [{ text: 'Q', options: ['A', ''] }] },
    });
    assert.equal(emptyOption.status, 400);
  });

  test('organizer creates a draft that only they can see', async () => {
    const res = await call('POST', '/polls', { as: 'org', body: draftPoll() });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.status, 'draft');
    assert.equal(res.body.data.questions.length, 3);
    pollId = res.body.data._id;

    const publicList = await call('GET', '/polls');
    assert.ok(!publicList.body.data.some((p) => p._id === pollId));
    assert.equal((await call('GET', `/polls/${pollId}`, { as: 'stu' })).status, 404);
    assert.equal((await call('GET', `/polls/${pollId}`, { as: 'org' })).status, 200);

    const mine = await call('GET', '/polls/mine', { as: 'org' });
    assert.equal(mine.body.data.length, 1);
    assert.equal(mine.body.data[0].questionCount, 3);
  });

  test('other organizers cannot edit or delete it', async () => {
    assert.equal((await call('PATCH', `/polls/${pollId}`, { as: 'org2', body: { title: 'Hijacked' } })).status, 404);
    assert.equal((await call('DELETE', `/polls/${pollId}`, { as: 'org2' })).status, 404);
  });

  test('organizer can replace questions and publish while there are no votes', async () => {
    const body = draftPoll();
    body.questions[0].options.push('Excellent');
    const res = await call('PATCH', `/polls/${pollId}`, {
      as: 'org',
      body: { isPublished: true, questions: body.questions },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'open');
    assert.equal(res.body.data.questions[0].options.length, 4);
    q = res.body.data.questions;
  });

  test('vote counts are hidden before voting when results show after voting', async () => {
    const res = await call('GET', `/polls/${pollId}`, { as: 'stu' });
    assert.equal(res.body.data.resultsVisible, false);
    assert.equal(res.body.data.hasVoted, false);
    assert.equal(res.body.data.questions[0].options[0].voteCount, undefined);
  });

  test('unverified users cannot vote', async () => {
    const res = await call('POST', `/polls/${pollId}/votes`, {
      as: 'unverified',
      body: { answers: [{ question: q[0]._id, optionIds: [q[0].options[0]._id] }] },
    });
    assert.equal(res.status, 403);
  });

  test('ballots are checked against the questions', async () => {
    const twoOnSingle = await call('POST', `/polls/${pollId}/votes`, {
      as: 'stu',
      body: {
        answers: [
          { question: q[0]._id, optionIds: [q[0].options[0]._id, q[0].options[1]._id] },
          { question: q[1]._id, optionIds: [q[1].options[0]._id] },
        ],
      },
    });
    assert.equal(twoOnSingle.status, 400);

    const tooMany = await call('POST', `/polls/${pollId}/votes`, {
      as: 'stu',
      body: {
        answers: [
          { question: q[0]._id, optionIds: [q[0].options[0]._id] },
          { question: q[1]._id, optionIds: q[1].options.map((o) => o._id) },
        ],
      },
    });
    assert.equal(tooMany.status, 400);

    const missingRequired = await call('POST', `/polls/${pollId}/votes`, {
      as: 'stu',
      body: { answers: [{ question: q[0]._id, optionIds: [q[0].options[0]._id] }] },
    });
    assert.equal(missingRequired.status, 400);

    const wrongOption = await call('POST', `/polls/${pollId}/votes`, {
      as: 'stu',
      body: {
        answers: [
          { question: q[0]._id, optionIds: [q[1].options[0]._id] },
          { question: q[1]._id, optionIds: [q[1].options[0]._id] },
        ],
      },
    });
    assert.equal(wrongOption.status, 400);
  });

  test('a valid vote is stored and counted', async () => {
    const res = await call('POST', `/polls/${pollId}/votes`, {
      as: 'stu',
      body: {
        answers: [
          { question: q[0]._id, optionIds: [q[0].options[0]._id] },
          { question: q[1]._id, optionIds: [q[1].options[0]._id, q[1].options[2]._id] },
        ],
      },
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.resultsVisible, true);

    const poll = res.body.data.poll;
    assert.equal(poll.totalResponses, 1);
    assert.equal(poll.hasVoted, true);
    assert.equal(poll.questions[0].options[0].voteCount, 1);
    assert.equal(poll.questions[1].options[0].voteCount, 1);
    assert.equal(poll.questions[1].options[1].voteCount, 0);
    assert.equal(poll.questions[1].options[2].voteCount, 1);
    assert.equal(poll.myVote.answers.length, 2);
  });

  test('a second vote from the same user is refused', async () => {
    const res = await call('POST', `/polls/${pollId}/votes`, {
      as: 'stu',
      body: {
        answers: [
          { question: q[0]._id, optionIds: [q[0].options[1]._id] },
          { question: q[1]._id, optionIds: [q[1].options[1]._id] },
        ],
      },
    });
    assert.equal(res.status, 409);
  });

  test('two ballots sent at the same time only count once', async () => {
    const ballot = {
      answers: [
        { question: q[0]._id, optionIds: [q[0].options[2]._id] },
        { question: q[1]._id, optionIds: [q[1].options[1]._id] },
      ],
    };
    const results = await Promise.all([
      call('POST', `/polls/${pollId}/votes`, { as: 'stu2', body: ballot }),
      call('POST', `/polls/${pollId}/votes`, { as: 'stu2', body: ballot }),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);

    assert.equal(await Vote.countDocuments({ poll: pollId }), 2);
    const poll = await Poll.findById(pollId);
    assert.equal(poll.totalResponses, 2);
    const first = await Question.findById(q[0]._id);
    assert.equal(first.options[2].voteCount, 1);
  });

  test('questions are locked once there are responses, other details are not', async () => {
    const lockedQuestions = await call('PATCH', `/polls/${pollId}`, { as: 'org', body: { questions: draftPoll().questions } });
    assert.equal(lockedQuestions.status, 409);

    const unpublish = await call('PATCH', `/polls/${pollId}`, { as: 'org', body: { isPublished: false } });
    assert.equal(unpublish.status, 409);

    const rename = await call('PATCH', `/polls/${pollId}`, {
      as: 'org',
      body: { title: 'Cafeteria survey 2026', closesAt: inDays(10) },
    });
    assert.equal(rename.status, 200);
    assert.equal(rename.body.data.title, 'Cafeteria survey 2026');

    const pastClose = await call('PATCH', `/polls/${pollId}`, { as: 'org', body: { closesAt: inDays(-1) } });
    assert.equal(pastClose.status, 400);
  });

  test('email domain restrictions are enforced', async () => {
    await call('PATCH', `/polls/${pollId}`, { as: 'org', body: { allowedEmailDomains: ['campus.edu'] } });
    const res = await call('POST', `/polls/${pollId}/votes`, {
      as: 'outsider',
      body: {
        answers: [
          { question: q[0]._id, optionIds: [q[0].options[0]._id] },
          { question: q[1]._id, optionIds: [q[1].options[0]._id] },
        ],
      },
    });
    assert.equal(res.status, 403);
    assert.match(res.body.error.message, /@campus\.edu/);
  });

  test('closing a poll stops voting', async () => {
    const res = await call('POST', `/polls/${pollId}/close`, { as: 'org' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'closed');

    const late = await call('POST', `/polls/${pollId}/votes`, {
      as: 'unverified',
      body: { answers: [] },
    });
    assert.equal(late.status, 403);

    const again = await call('POST', `/polls/${pollId}/close`, { as: 'org' });
    assert.equal(again.status, 409);
  });

  test('deleting a poll removes its questions and votes', async () => {
    const res = await call('DELETE', `/polls/${pollId}`, { as: 'org' });
    assert.equal(res.status, 204);
    assert.equal((await call('GET', `/polls/${pollId}`, { as: 'org' })).status, 404);
    assert.equal(await Question.countDocuments({ poll: pollId }), 0);
    assert.equal(await Vote.countDocuments({ poll: pollId }), 0);
  });
});
