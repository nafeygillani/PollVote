# PollVote

Secure campus election and survey platform.

Organizers create elections and surveys with multiple questions and a closing time. Verified students vote once per poll, and results are shown as percentages.

Built with React, Node.js, Express, MongoDB Atlas and Supabase Auth.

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
- Percentage based results
- Poll list with status filters (open, upcoming, closed) and search
- Organizer dashboard to create, edit, publish, close and delete polls
- Accounts with email verification through Supabase Auth
- Responsive layout for mobile and desktop

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | React, Vite, React Router |
| Backend | Node.js, Express |
| Database | MongoDB Atlas, Mongoose |
| Auth | Supabase Auth |
| Hosting | Vercel (frontend), Render (backend) |

## Project structure

```
pollvote/
├── client/              React frontend
│   └── src/
│       ├── components/
│       ├── context/
│       ├── lib/
│       ├── pages/
│       ├── services/
│       ├── hooks/
│       ├── utils/
│       └── styles/
└── server/              Express API
    ├── src/
    │   ├── config/
    │   ├── models/
    │   ├── routes/
    │   ├── middleware/
    │   ├── services/
    │   └── seed.js
    └── test/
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
| GET | `/api/polls` | List published polls |
| GET | `/api/polls/mine` 🔒 | Organizer's own polls, drafts included |
| GET | `/api/polls/:id` | Poll with its questions (and your vote, if signed in) |
| POST | `/api/polls` 🔒 | Create a poll with its questions (organizers) |
| PATCH | `/api/polls/:id` 🔒 | Edit, publish or reschedule a poll (owner) |
| POST | `/api/polls/:id/close` 🔒 | Close an open poll early (owner) |
| DELETE | `/api/polls/:id` 🔒 | Delete a poll, its questions and votes (owner) |
| POST | `/api/polls/:id/votes` 🔒 | Submit a response (verified users, once per poll) |

Rules enforced by the API:

- Only organizers and admins can create polls, and only the owner can change one.
- Questions and the opening time are locked once a poll has responses.
- The closing time must be after the opening time, and in the future when a poll goes live.
- Votes are only accepted while a poll is open, from users with a confirmed email and, if set, an allowed email domain.
- A unique index on `{poll, user}` and a transaction around each vote mean a user can't be counted twice, even when two requests arrive at once.
- Vote counts stay hidden until the viewer is allowed to see them (`always`, `after_vote` or `after_close`).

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
npm test -w server   # API tests (use a separate pollvote_test database)
```

## Roadmap

- [x] Module 1 – Project setup, layout, poll screens, database models
- [x] Module 2 – Poll create/edit/delete, authentication, voting API
- [ ] Module 3 – Filters, search, validation, live results
- [ ] Module 4 – Testing and deployment

## Author

Muhammad Nafey Mubeen Gillani

## License

MIT
