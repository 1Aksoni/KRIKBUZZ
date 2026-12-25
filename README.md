# Krikbuzz Live

For Vercel, Render, MongoDB Atlas, Render Key Value and Gemini follow the [cloud setup guide](docs/RENDER.md).

Two-innings T20 simulation with an India vs Australia demo. Scores are simulated. Use Node 24, npm 11 and Docker Compose.

```sh
npm ci
cp .env.example .env
openssl rand -hex 32
docker compose up -d --wait
```

Paste the random output into JWT_SECRET in .env. Set GEMINI_API_KEY from [Google AI Studio](https://aistudio.google.com/apikey) and restart the API. GEMINI_MODEL defaults to gemini-3.1-flash-lite. The commentary worker normally requests twelve balls at once and up to twenty-four during recovery, even without viewers. Chat uses GEMINI_MODERATION_MODEL (default gemini-3.5-flash-lite) with the same key. Questions and commentary use GEMINI_MODEL. On HTTP 429, the API shares the requested cooldown across processes for that model. The live score line remains visible. Failed batches remain in MongoDB for retry. Monitor your quota and billing. Without a working provider, chat fails closed and the score stream stays available. The model receives submitted chat text for moderation, supported questions and verified reports, or delivery facts. Keep secrets out of the web build.

Run `npm run api` and `npm run web` in separate terminals. Open http://localhost:5173. Choose Sign in then Create account. Watch a full over and predict the next one. Login survives refresh in the same tab for the remaining lifetime of the 12-hour token. Sign out to remove it from that tab. If browser storage is blocked, login lasts only until reload. To add a second instance run `PORT=4001 WRITER=off npm run api` with the same environment.

For a first admin, supply ADMIN_EMAIL and ADMIN_PASSWORD via a secret manager or hidden shell input and run `npm run api -- --seed`. Use a new email. The command never promotes an existing user. Clear the variables afterward.

## Verification

Run `npm run lint` and `npm run build`. Install redis-server on PATH for tests, then `npx playwright install webkit` and `npm run verify`. The verification suite uses separate ports and builds a production preview. See [testing](docs/TESTING.md) for dependencies and scope.

## Exploring the match

Expand Scorecard to find the fictional squads and current batter. Try “Who is the top scorer?”, “Who took the most wickets?” or “What is Aarav Sen’s strike rate?”. A match with legacy records may need a new innings or cycle before player answers become available. Look under Completed innings for retained reports. The first over of the next innings opens during the closing stages of this one. A saved pick appears again on refresh.

## Optional browser features

- Visit the production build online once over HTTPS or localhost. A service worker caches a separate offline view of the latest public batting card. Only the score and delivery time go into localStorage. No private API responses are cached. Development mode intentionally skips service worker registration.
- Voice input appears in browsers offering speech recognition. It may use the browser vendor’s network service. Review the transcript and press Ask to submit.
- Wicket alerts are off unless configured. Generate one VAPID pair locally with `npx web-push generate-vapid-keys` and store VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT (a real mailto contact or HTTPS URL) outside Git. Never paste private key output in a report. Restart the API. In a supported browser sign in on the production build and explicitly enable notifications. Disable before leaving a shared device. One active endpoint per user. Delivery is best effort and a slow prior fan-out can skip a subsequent wicket.

## Provider budget

Set COMMENTARY_BATCH_SIZE on the API from 6 to 48 (default 12). At one ball every two seconds, twelve per request costs about 3,600 calls per day before retries, summaries and interactive use. At 48 per request that drops to 900 calls per day, with a longer wait for commentary. A partial batch flushes after 2.5 seconds per configured slot. Recovery processes up to twice the configured batch size, capped at 48. The server never marks deterministic score lines as Gemini.

Check [project limits](https://aistudio.google.com/rate-limit) and [Gemini quota dimensions](https://ai.google.dev/gemini-api/docs/rate-limits). If sustained demand exceeds quota, delayed jobs will accumulate. Inspect X-Gemini-Cooldown-Ms, X-Moderation-Cooldown-Ms and X-Commentary-Batch-Size on GET /api/ready. During a commentary cooldown player answers use verified facts. Chat requires a working moderation model and an explicit approval for every message. Setting both model names to the same value shares their cooldown. Project-wide limits can still affect both models.

## Hosting

See [the production runbook](docs/DEPLOYMENT.md) and [final audit](FINAL_AUDIT.md).

Serve apps/web/dist from a static host and forward /api and WebSocket upgrades on /ws to port 4000 on the same origin. Use HTTPS, origin restrictions, edge rate limits, a private Redis and a managed replica set. Compose provisions local databases. The provided Caddy and systemd files target an always-on Linux VM. Keep API clocks synchronized. Monitor disk growth and connection lag. No deployment has been performed.

Read [progress](PROGRESS.md), [walkthrough](docs/WALKTHROUGH.md) and [learning guide](LEARNING_GUIDE.md) before presenting.

For separate hosting, follow [the split deployment instructions](docs/DEPLOYMENT.md#separate-frontend-and-api). Run `npm run verify:split` to check the cross-origin client locally. Only VITE_API_ORIGIN belongs in the static build. The API requires a continuously running writer.

For a repeatable real-provider check, run `bash tests/real.sh backlog` with a configured Gemini key. This spends provider quota on 100 synthetic deliveries in batches and eight questions. The UI identifies verified provider commentary, test output and local score lines separately. Older commentary without a recorded source retains a neutral label.
