# Dedicated leaderboard server

This project now includes a dependency-free Node server backed by SQLite.

## Run locally

```powershell
npm start
```

Then open `http://127.0.0.1:8787`.

## Endpoints

- `GET /health`
- `GET /api/leaderboard?date=YYYY-MM-DD&limit=10`
- `POST /api/scores`

Score submissions accept only a sanitized display name, a run time between 0 and 60 seconds, and at least three allow-listed memory values. The server calculates the score instead of trusting a client-provided score, limits request size, adds rate limiting, uses SQLite constraints, and sends security headers.

## Deployment note

The server currently binds to loopback for safety. For public deployment, place it behind a platform proxy or container service and explicitly set `PUBLIC_ORIGIN` to the game’s exact HTTPS origin. Do not expose the SQLite file publicly. A production deployment should also use HTTPS and a persistent volume.

The client-side local leaderboard remains available as a fallback until the public API URL is configured.

## Vercel deployment

Vercel uses the files in `api/` as serverless functions. Connect a Neon or other Postgres Marketplace integration and set `DATABASE_URL` for Production and Preview. The API creates the table automatically on its first request; `schema.sql` is also provided for manual initialization.

The local `server.js` remains the SQLite development server. Do not deploy SQLite as the production Vercel database.
