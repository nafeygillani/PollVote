# PollVote

Secure campus election and survey platform.

Organizers create elections and surveys with multiple questions and a closing time. Verified students vote once per poll, and results are shown as percentages.

Built with React, Node.js, Express, MongoDB Atlas and Supabase Auth.

[![CI](https://github.com/nafeygillani/PollVote/actions/workflows/ci.yml/badge.svg)](https://github.com/nafeygillani/PollVote/actions/workflows/ci.yml)

**Live app:** https://poll-vote-mauve.vercel.app
**API:** https://pollvote-api.onrender.com/api/health

The API is on Render's free plan, so the first request after a quiet spell can take up to a minute while it wakes up.

## Screenshots

| Home | Browse polls |
| --- | --- |
| ![Home](docs/screenshots/home.png) | ![Browse polls](docs/screenshots/polls.png) |

| Voting | Results |
| --- | --- |
| ![Voting](docs/screenshots/vote.png) | ![Results](docs/screenshots/results.png) |

| Create poll | Organizer dashboard |
| --- | --- |
| ![Create poll](docs/screenshots/create-poll.png) | ![Dashboard](docs/screenshots/dashboard.png) |

## Features

- Elections and surveys with single or multiple choice questions
- One response per user per poll
- Opening and closing times for each poll
- Percentage results that update live while a poll is open
- Poll list with status and type filters, search, sorting and pages (shareable through the URL)
- Organizer dashboard to create, edit, publish, close and delete polls, with its own filters and search
- Form checks before saving, with the same rules enforced again by the API
- Accounts with email verification through Supabase Auth
- Responsive layout for mobile and desktop
- Rate limiting, security headers and clear error messages (offline, server waking up, session expired)

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | React, Vite, React Router |
| Backend | Node.js, Express |
| Database | MongoDB Atlas, Mongoose |
| Auth | Supabase Auth |
| Testing | Node test runner (API), Vitest + Testing Library (React), GitHub Actions |
| Hosting | Vercel (frontend), Render (backend) |

## Project structure

```
pollvote/
├── .github/workflows/   CI: runs every test on push and pull request
├── client/              React frontend (+ vercel.json)
│   └── src/
│       ├── components/
│       ├── context/
│       ├── lib/
│       ├── pages/
│       ├── services/
│       ├── hooks/
│       ├── utils/
│       ├── styles/
│       └── test/        Test setup and fixtures (tests sit next to the code)
└── server/              Express API
    ├── src/
    │   ├── config/
    │   ├── models/
    │   ├── routes/
    │   ├── middleware/
    │   ├── services/
    │   └── seed.js
    └── test/            Unit and API integration tests
├── scripts/smoke.mjs    Post-deploy check of a live deployment
├── docs/DEPLOYMENT.md   Step-by-step deployment guide
└── render.yaml          Render Blueprint for the API
```

## Database models

- **User** – profile linked to a Supabase account, with a role (student, organizer or admin)
- **Poll** – title, description, type, organizer, open and close times, results visibility
- **Question** – belongs to a poll, single or multiple choice, list of options
- **Vote** – one per user per poll (unique index on poll and user)

## API

Routes marked with a lock need an `Authorization: Bearer <Supabase access token>` header.

| Method | Route | Description |
| --- | --- | --- |
| GET | `/api/health` | Server and database status |
| GET | `/api/auth/me` 🔒 | Signed-in user's profile |
| PATCH | `/api/auth/me` 🔒 | Update name or department |
| GET | `/api/polls` | List published polls (filters below) |
| GET | `/api/polls/mine` 🔒 | Organizer's own polls, drafts included (same filters, plus `status=draft`) |
| GET | `/api/polls/:id` | Poll with its questions (and your vote, if signed in) |
| POST | `/api/polls` 🔒 | Create a poll with its questions (organizers) |
| PATCH | `/api/polls/:id` 🔒 | Edit, publish or reschedule a poll (owner) |
| POST | `/api/polls/:id/close` 🔒 | Close an open poll early (owner) |
| DELETE | `/api/polls/:id` 🔒 | Delete a poll, its questions and votes (owner) |
| POST | `/api/polls/:id/votes` 🔒 | Submit a response (verified users, once per poll) |

List filters, all optional:

| Parameter | Values |
| --- | --- |
| `status` | `all`, `open`, `upcoming`, `closed` |
| `type` | `all`, `election`, `survey` |
| `q` | Text to find in the title or description (up to 100 characters) |
| `sort` | `newest` (default), `oldest`, `closing`, `popular` |
| `page`, `limit` | Page number and page size (12 by default, 50 at most) |

The response has `data` (the polls) and `meta` with `total`, `page`, `pages` and `counts` per status for the filter tabs. Unknown values return 400.

Rules enforced by the API:

- Only organizers and admins can create polls, and only the owner (or an admin) can change one. Nobody can give themselves the admin role.
- Questions and the opening time are locked once a poll has responses.
- A poll must stay open for at least 5 minutes and at most a year, and its closing time must be in the future when it goes live.
- Once a poll has closed it can't be edited any more (it can still be deleted).
- Votes are only accepted while a poll is open, from users with a confirmed email and, if set, an allowed email domain.
- A unique index on `{poll, user}` and a transaction around each vote mean a user can't be counted twice, even when two requests arrive at once.
- Vote counts stay hidden until the viewer is allowed to see them (`always`, `after_vote` or `after_close`).
- Each user (or IP, for guests) gets 100 writes and 3000 reads per 15 minutes; past that the API answers 429 with `Retry-After`.

## Running locally

Requirements: Node.js 18+ and a MongoDB Atlas cluster.

```bash
git clone https://github.com/nafeygillani/PollVote.git
cd PollVote
npm install
```

Create `server/.env` from `server/.env.example` and `client/.env` from `client/.env.example`. Set `MONGODB_URI`, plus the Supabase project URL and anon (publishable) key in both files, then:

```bash
npm run seed   # sample data
npm run dev    # API on http://localhost:5000, app on http://localhost:5173
```

## Testing

```bash
npm test              # everything
npm run test:server   # API: unit tests + integration tests against MongoDB
npm run test:client   # React: utilities, API client, forms, ballot, results
```

| Suite | What it covers |
| --- | --- |
| `server/test/unit.test.js` | Poll status from dates, input validation, ballot rules (limits, required questions, domains), list filters, rate limiter |
| `server/test/api.test.js` | Auth, poll create/edit/publish/close/delete, ownership, duplicate and concurrent votes, locked questions, listing and search |
| `server/test/rules.test.js` | Roles and admin emails, email verification, expiry (upcoming / auto-closed polls), exact result counts, results visibility, CORS, headers, error responses |
| `client/src/**/*.test.js(x)` | Result maths and filters, form rules, API client errors, poll form, polls page filters, ballot limits and submission, results page |

The API tests need a MongoDB replica set (votes use transactions). Locally they use `MONGODB_URI` with a separate `pollvote_test` database; set `TEST_MONGODB_URI` to use another server. CI starts a throwaway MongoDB in Docker. Supabase is replaced with a fake token checker, so no real accounts are created.

## Deployment

The API is deployed to Render from [`render.yaml`](render.yaml) and the frontend to Vercel from [`client/vercel.json`](client/vercel.json). The full walkthrough (Atlas network access, environment variables, Supabase redirect URLs, troubleshooting) is in **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

After deploying, check everything end to end:

```bash
npm run smoke -- --api https://pollvote-api.onrender.com --web https://poll-vote-mauve.vercel.app
```

### Environment variables

| Where | Variable | Purpose |
| --- | --- | --- |
| API | `MONGODB_URI` | Atlas connection string |
| API | `CLIENT_ORIGIN` | Allowed frontend origins, comma-separated; `*` matches one subdomain label |
| API | `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Used to check access tokens |
| API | `ADMIN_EMAILS` | Optional, emails that get the admin role |
| API | `RATE_LIMIT_READS`, `RATE_LIMIT_WRITES` | Optional, requests per 15 minutes (defaults 3000 / 100) |
| Frontend | `VITE_API_URL` | API base URL (empty in development) |
| Frontend | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Supabase project URL and publishable key |
| Frontend | `VITE_USE_MOCK` | Optional, `true` to run on demo data without an API |

## Roadmap

- [x] Module 1 – Project setup, layout, poll screens, database models
- [x] Module 2 – Poll create/edit/delete, authentication, voting API
- [x] Module 3 – Filters, search, validation, live results
- [x] Module 4 – Testing and deployment

## Author

Muhammad Nafey Mubeen Gillani

## License

MIT
