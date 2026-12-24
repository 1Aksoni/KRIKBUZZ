# Krikbuzz Live

Two-innings T20 simulation with an India vs Australia demo. Scores are simulated. Use Node 24, npm 11 and Docker Compose.

```sh
npm ci
cp .env.example .env
openssl rand -hex 32
docker compose up -d --wait
```

Paste the random output into JWT_SECRET in .env. Set GEMINI_API_KEY from [Google AI Studio](https://aistudio.google.com/apikey) and restart the API. GEMINI_MODEL defaults to gemini-3.1-flash-lite. The simulator requests one commentary batch per three balls (about ten calls a minute), even without viewers. Chat and questions share the same quota. On HTTP 429, the API pauses commentary for the requested retry interval. The live score line remains visible. Skipped batches are not retried. Monitor your quota and billing. Without a working provider, chat fails closed and the score stream stays available. The model receives message text or candidate reports. Keep secrets out of the web build.

Run `npm run api` and `npm run web` in separate terminals. Open http://localhost:5173. Choose Sign in then Create account. Watch a full over and predict the next one. Login survives refresh in the same tab for the remaining lifetime of the 12-hour token. Sign out to remove it from that tab. If browser storage is blocked, login lasts only until reload. To add a second instance run `PORT=4001 WRITER=off npm run api` with the same environment.

For a first admin, supply ADMIN_EMAIL and ADMIN_PASSWORD via a secret manager or hidden shell input and run `npm run api -- --seed`. Use a new email. The command never promotes an existing user. Clear the variables afterward.

## Verification

Run `npm run lint` and `npm run build`. Install redis-server on PATH for tests, then `npx playwright install webkit` and `npm run verify`. Stop development processes first. See [testing](docs/TESTING.md) for dependencies and scope.

## Hosting

Serve apps/web/dist from a static host and forward /api and WebSocket upgrades on /ws to port 4000 on the same origin. Use HTTPS, origin restrictions, edge rate limits, a private Redis and a managed replica set. Compose only provisions local databases. Keep API clocks synchronized. Monitor disk growth and connection lag. No deployment has been performed.

Read [progress](PROGRESS.md), [walkthrough](docs/WALKTHROUGH.md) and [learning guide](LEARNING_GUIDE.md) before presenting.
