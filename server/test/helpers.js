// Shared setup for the API tests.
// They run against a real MongoDB with transactions (a replica set):
//   TEST_MONGODB_URI if set (CI starts a local replica set), otherwise
//   MONGODB_URI from server/.env with a separate "pollvote_test" database.
// Supabase is replaced by a fake token verifier: the bearer token is a key of `people`.
import { after, before } from 'node:test';
import mongoose from 'mongoose';
import env from '../src/config/env.js';
import app from '../src/app.js';
import { Poll, Question, User, Vote } from '../src/models/index.js';
import { setTokenVerifier } from '../src/services/authProvider.js';

const confirmed = '2026-01-01T00:00:00Z';
const person = (id, email, name, role, extra = {}) => ({
  id,
  email,
  email_confirmed_at: confirmed,
  user_metadata: { name, ...(role && { role }) },
  ...extra,
});

export const people = {
  org: person('sb-org', 'org@campus.edu', 'Olivia Organizer', 'organizer'),
  org2: person('sb-org2', 'other@campus.edu', 'Other Organizer', 'organizer'),
  stu: person('sb-stu', 'sam@campus.edu', 'Sam Student'),
  stu2: person('sb-stu2', 'sara@campus.edu', 'Sara Student'),
  stu3: person('sb-stu3', 'sana@campus.edu', 'Sana Student', 'student'),
  unverified: person('sb-unv', 'new@campus.edu', 'New Student', null, { email_confirmed_at: null }),
  outsider: person('sb-out', 'guest@gmail.com', 'Guest', 'student'),
  sneaky: person('sb-sneaky', 'sneaky@campus.edu', 'Sneaky', 'admin'),
  boss: person('sb-boss', 'dean@campus.edu', 'The Dean', 'student'),
};

// The Atlas user may not be allowed to drop databases, so empty each collection instead
export const clearAll = () => Promise.all([User, Poll, Question, Vote].map((M) => M.deleteMany({})));

let server;
let base;

/** Starts the API on a free port against the test database; call once per test file. */
export function useTestServer() {
  before(async () => {
    const uri = process.env.TEST_MONGODB_URI || env.mongoUri;
    if (!uri) throw new Error('Set TEST_MONGODB_URI or MONGODB_URI to run the API tests');
    setTokenVerifier(async (token) => people[token] || null);
    await mongoose.connect(uri, { dbName: 'pollvote_test', serverSelectionTimeoutMS: 15000 });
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
}

export async function call(method, path, { as, body, headers } = {}) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(as && { Authorization: `Bearer ${as}` }),
      ...headers,
    },
    body: typeof body === 'string' ? body : body && JSON.stringify(body),
  });
  const json = res.status === 204 ? null : await res.json();
  return { status: res.status, body: json, headers: res.headers };
}

export const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString();

export const draftPoll = () => ({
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

/** Creates and publishes a poll as `as`; returns the poll JSON. */
export async function publishedPoll(overrides = {}, as = 'org') {
  const res = await call('POST', '/polls', { as, body: { ...draftPoll(), isPublished: true, ...overrides } });
  if (res.status !== 201) throw new Error(`Could not create poll: ${JSON.stringify(res.body)}`);
  return res.body.data;
}

/** Ballot picking option indexes per question, e.g. ballot(poll, [[0], [0, 2]]) */
export const ballot = (poll, picks) => ({
  answers: picks
    .map((idx, qi) => ({ question: poll.questions[qi]._id, optionIds: idx.map((i) => poll.questions[qi].options[i]._id) }))
    .filter((a) => a.optionIds.length),
});
