# PollVote — Secure Campus Election & Survey

PollVote gives campus organizers a reliable place to create and manage elections and surveys, while
verified students submit their responses securely. It supports multi-question polls, one response per
user per poll, configurable closing times and percentage-based results.

**Stack:** React (Vite) · Node.js · Express · MongoDB Atlas (Mongoose) · Supabase Auth · Vercel (web) · Render (API)

---

## Module status

| Module | Scope | Status |
| --- | --- | --- |
| 1 — Foundation & UI | Repo setup, React + Express structure, responsive layout & navigation, poll screens, MongoDB schemas | ✅ Done |
| 2 — Core Logic & Data | Poll CRUD, questions & expiry, Supabase auth, vote API with duplicate checks | ⏳ Dec 07 – Dec 13 |
| 3 — Secondary Features | Listing filters & search, validation, closing rules, live result bars | ⏳ Dec 14 – Dec 20 |
| 4 — Testing & Release | E2E tests, Vercel + Render deploy, docs | ⏳ Dec 21 – Dec 27 |

## Project structure

```
pollvote/
├── client/                     React frontend (Vite)
│   ├── src/
│   │   ├── components/         Layout, Navbar, Footer, PollCard, ResultBar, StatusBadge …
│   │   ├── pages/              Home, Polls, PollDetail, PollResults, CreatePoll, Dashboard, Login, Register, NotFound
│   │   ├── data/mockPolls.js   Sample data used until the API is wired in Module 2
│   │   ├── services/api.js     Fetch wrapper for the Express API
│   │   ├── utils/poll.js       Status / time / percentage helpers
│   │   └── styles/global.css   Design tokens + responsive styles
│   └── vite.config.js          Dev proxy /api → http://localhost:5000
└── server/                     Express API
    └── src/
        ├── config/             env + MongoDB connection
        ├── models/             User, Poll, Question, Vote (Mongoose)
        ├── routes/             /api/health, /api/polls (read-only in Module 1)
        ├── middleware/         404 + error handler
        ├── app.js              Express app (helmet, cors, morgan, json)
        ├── index.js            Entry point
        └── seed.js             Seeds a demo organizer + polls
```

## Data model (MongoDB)

- **User** — `supabaseId` (unique, links to Supabase Auth), `email`, `name`, `role` (`student` | `organizer` | `admin`), `isVerified`, `department`.
- **Poll** — `title`, `description`, `type` (`election` | `survey`), `organizer` → User, `opensAt`, `closesAt`, `isPublished`, `resultsVisibility`, `allowedEmailDomains`. Status (`draft` / `upcoming` / `open` / `closed`) is a **virtual** computed from the dates so it can never go stale.
- **Question** — `poll` → Poll, `text`, `type` (`single` | `multiple`), `options[]` (`text`, `voteCount`), `order`, `isRequired`, `maxSelections`.
- **Vote** — `poll` → Poll, `user` → User, `answers[]` (`question`, `optionIds[]`). A **unique compound index on `{ poll, user }`** enforces one response per user per poll at the database level.

## Getting started

Requires **Node.js 18+** and a MongoDB Atlas connection string.

```bash
npm install                     # installs client + server (npm workspaces)
cp server/.env.example server/.env
cp client/.env.example client/.env
# put your MONGODB_URI in server/.env
npm run seed                    # optional: demo data
npm run dev                     # API on :5000, web on :5173
```

The frontend runs on mock data out of the box, so the UI works even before MongoDB is configured.

## API (Module 1)

| Method | Route | Description |
| --- | --- | --- |
| GET | `/api/health` | Service + database status |
| GET | `/api/polls` | List published polls (with computed status) |
| GET | `/api/polls/:id` | Poll with its questions |
