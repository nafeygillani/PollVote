# Deploying PollVote

The API runs on **Render**, the React app on **Vercel**, data in **MongoDB Atlas** and accounts in **Supabase**. All four have free plans that are enough for a campus pilot.

```
Browser ──► Vercel (React app) ──► Render (Express API) ──► MongoDB Atlas
   │                                      │
   └──────────── Supabase Auth ◄──────────┘ (API checks each access token)
```

Do the steps in this order, because each one needs a URL from the one before.

## 1. MongoDB Atlas

1. **Database Access**: use a database user that only has *Read and write to any database* (not Atlas admin), with a long random password.
2. **Network Access** → *Add IP Address* → **Allow access from anywhere** (`0.0.0.0/0`). Render's free plan has no fixed outgoing IP, so it can't be allow-listed one by one. The password is what protects the database.
3. **Connect** → *Drivers* → copy the connection string and put the database name in it:
   `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/pollvote?retryWrites=true&w=majority`

## 2. API on Render

1. Render dashboard → **New** → **Blueprint** → connect GitHub and pick the `PollVote` repository. Render reads [`render.yaml`](../render.yaml).
   - `region` is set to `singapore`; change it in `render.yaml` first if your Atlas cluster is somewhere else (same region = faster requests).
2. Render asks for the secret values:

   | Variable | Value |
   | --- | --- |
   | `MONGODB_URI` | The connection string from step 1 |
   | `CLIENT_ORIGIN` | `https://pollvote.vercel.app` for now; corrected in step 4 |
   | `SUPABASE_URL` | Supabase → Project Settings → Data API → Project URL, like `https://abcdefghijklmnop.supabase.co` (not the address of the dashboard page) |
   | `SUPABASE_ANON_KEY` | The **publishable / anon** key from the same page (never the `service_role` or secret key) |
   | `ADMIN_EMAILS` | Your own email, so you get the admin role. Leave empty if not needed |

3. Click **Apply**. The first deploy takes a few minutes. When it's live, open
   `https://<your-service>.onrender.com/api/health`. It should say `"database": "connected"`.
   If it says `disconnected`, check the Render logs. It is almost always the Atlas IP allow-list or a typo in `MONGODB_URI`. The API keeps retrying the connection by itself, so there's no need to redeploy after fixing Atlas.

## 3. Frontend on Vercel

1. Vercel dashboard → **Add New… → Project** → import the `PollVote` repository.
2. Set **Root Directory** to `client`. Vercel detects Vite, and [`client/vercel.json`](../client/vercel.json) sets the build, the page rewrites and the caching.
3. Add the environment variables:

   | Variable | Value |
   | --- | --- |
   | `VITE_API_URL` | `https://<your-service>.onrender.com` (no trailing slash, no `/api`) |
   | `VITE_SUPABASE_URL` | Same as `SUPABASE_URL` |
   | `VITE_SUPABASE_ANON_KEY` | Same as `SUPABASE_ANON_KEY` |

   These values are built into the JavaScript bundle, so they must be public ones. The anon key is designed for that.
4. **Deploy**. Note the production URL, e.g. `https://pollvote.vercel.app`.

## 4. Connect the pieces

1. **Render** → the service → **Environment** → set `CLIENT_ORIGIN` to the real Vercel URL. Add the preview pattern too, so preview deployments can reach the API:
   `https://pollvote.vercel.app,https://pollvote-*.vercel.app`
   Saving redeploys the API.
2. **Supabase** → **Authentication** → **URL Configuration**
   - **Site URL**: `https://pollvote.vercel.app`
   - **Redirect URLs**: add `https://pollvote.vercel.app/**` (and keep `http://localhost:5173/**` for local development).

   Without this, the link in the confirmation email points to localhost.
3. Supabase's built-in email sender only allows a few emails per hour. For real elections, set up your own SMTP under **Authentication → Emails → SMTP Settings** (e.g. Resend, Brevo or a university mail server).

## 5. Check the deployment

From the project folder:

```bash
npm run smoke -- --api https://<your-service>.onrender.com --web https://pollvote.vercel.app
```

It wakes the API if it is asleep and then checks that:

- the API is up and connected to MongoDB
- polls load
- bad input and logged-out writes are refused, and Supabase rejects a fake token
- the security headers and rate limits are on
- CORS lets your frontend in and blocks other sites
- the frontend serves deep links and was built with the right API and Supabase URLs

Then try the real flows by hand:

- [ ] Sign up as an organizer, open the confirmation email, log in
- [ ] Create a poll with two questions, save it as a draft, then publish it
- [ ] In a private window, sign up as a student and vote; try to vote again (should be refused)
- [ ] Results show the right percentages and update without refreshing
- [ ] Close the poll from the dashboard; the ballot locks and results show "Final results"
- [ ] Refresh on a deep link such as `/polls/<id>/results` (should not 404)
- [ ] Check the main pages on a phone

## Good to know

- **Cold starts**: free Render services sleep after about 15 minutes without traffic. The first request after that takes up to a minute. The app shows a "server may be waking up" message instead of failing.
- **Automatic deploys**: pushing to `main` redeploys both. Render only rebuilds when `server/`, `package-lock.json` or `render.yaml` change, and Vercel only when `client/` changes. GitHub Actions runs all tests on every push and pull request ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)).
- **Rate limits**: per signed-in user (or per IP for guests), each 15 minutes: 3000 reads and 100 writes. Change them with `RATE_LIMIT_READS` / `RATE_LIMIT_WRITES` on Render (`0` turns a limit off).
- **Demo data** is never used in production builds. If the API is down, users see an error with a *Try again* button instead of made-up polls.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| `/api/health` shows `"database": "disconnected"` | Atlas Network Access doesn't allow `0.0.0.0/0`, or `MONGODB_URI` is wrong |
| Browser console: *blocked by CORS policy* | `CLIENT_ORIGIN` on Render doesn't match the Vercel URL exactly (https, no trailing slash) |
| "The server sent an unexpected reply" | `VITE_API_URL` is missing on Vercel, so the app called itself. Set it and redeploy |
| Sign-up says "Failed to fetch" or "Can’t reach the sign-in service" | `VITE_SUPABASE_URL` isn’t the `https://<project>.supabase.co` address. Fix it on Vercel and redeploy |
| Login works but every request says "session has expired" | `SUPABASE_URL` / `SUPABASE_ANON_KEY` on Render belong to a different Supabase project than the frontend's |
| Confirmation email links to localhost | Supabase Site URL / Redirect URLs not updated (step 4.2) |
| 404 when refreshing a page | Vercel Root Directory isn't `client`, so `vercel.json` wasn't used |
