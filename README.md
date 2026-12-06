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
- Organizer dashboard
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
│       ├── pages/
│       ├── services/
│       ├── hooks/
│       ├── utils/
│       └── styles/
└── server/              Express API
    └── src/
        ├── config/
        ├── models/
        ├── routes/
        ├── middleware/
        └── seed.js
```

## Database models

- **User** – profile linked to a Supabase account, with a role (student, organizer or admin)
- **Poll** – title, description, type, organizer, open and close times, results visibility
- **Question** – belongs to a poll, single or multiple choice, list of options
- **Vote** – one per user per poll (unique index on poll and user)

## API

| Method | Route | Description |
| --- | --- | --- |
| GET | `/api/health` | Server and database status |
| GET | `/api/polls` | List published polls |
| GET | `/api/polls/:id` | Get a poll with its questions |

## Running locally

Requirements: Node.js 18+ and a MongoDB Atlas cluster.

```bash
git clone https://github.com/nafeygillani/PollVote.git
cd PollVote
npm install
```

Create `server/.env` from `server/.env.example` and set `MONGODB_URI`, then:

```bash
npm run seed   # sample data
npm run dev    # API on http://localhost:5000, app on http://localhost:5173
```

## Roadmap

- [x] Module 1 – Project setup, layout, poll screens, database models
- [ ] Module 2 – Poll create/edit/delete, authentication, voting API
- [ ] Module 3 – Filters, search, validation, live results
- [ ] Module 4 – Testing and deployment

## Author

Muhammad Nafey Mubeen Gillani

## License

MIT
