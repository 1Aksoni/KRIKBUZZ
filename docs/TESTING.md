# Testing

Run commands from the repository root with Node.js 24, npm 11, Bash, OpenSSL and `redis-server` on PATH. Install dependencies with `npm ci`. The first run downloads MongoDB 8.0.12. Browser checks require `npx playwright install webkit`.

## Local suites

| Command | Coverage |
|---|---|
| `npm run lint` | TypeScript lint checks |
| `npm run build` | Type checking and production frontend build |
| `npm test` | Scoring, API, authentication, concurrent writes, replay, provider failures and configuration |
| `npm run verify` | Build, Vitest, WebKit and two-process load test through the local preview |
| `npm run verify:split` | Vitest, cross-origin browser checks and two-process load test |
| `bash tests/proxy.sh` | HTTPS, WebSocket upgrades, origin rejection and load through Caddy. Run after the build with Docker Desktop available. |

[The runner](../tests/run.sh) starts a disposable MongoDB replica set and Redis. Run the suites serially. Redis uses port 16390. Browser verification uses 14000, 14001 and 15173. The proxy test also needs 14400 and 15443. CI runs lint, build and Vitest.

The test-only provider accepts ordinary text, blocks `abuse` and simulates an outage for `failure`. [Browser tests](../tests/browser.spec.ts) check mobile submissions, draft retention, keyboard navigation, authentication, reconnection, offline reload, voice input and responsive controls. Simulated speech and push tests cannot verify physical device behavior.

## Reviewer accounts

Run `npm run demo:users` with the local Compose database running. The helper generates new fan and admin credentials, stores only password hashes and prints the login details locally. It never promotes an existing user. The integration test runs the helper in a separate process against disposable MongoDB, verifies both roles via the login endpoint and checks that a remote connection string is rejected.

## Real Gemini checks

These commands consume provider quota. Configure the API credentials locally and keep them out of Git.

- `bash tests/real.sh` uses isolated storage and synthetic chat messages. It checks the HTTP response, stored records, broadcasts, rate limit and continued delivery. When the models differ, the test pauses commentary to verify moderation independently.
- `bash tests/real.sh backlog` inserts 100 synthetic balls into disposable storage and runs recovery for up to three minutes. It uses Redis port 16391 and then checks eight answers against the stored innings. Inspect verified completions, pending work and retries even if the command succeeds.
- `node --import tsx tests/coverage.ts START_SEQ` reads a 100-delivery window from the configured database. Only timed Gemini completions count toward verified coverage. Latency includes batch waits and retries.

## Deployed checks

Use the assigned origins for a deployment you are authorized to test.

```sh
npm run check:cloud -- https://your-api.onrender.com https://your-project.vercel.app
LOAD_URL=https://your-api.onrender.com LOAD_ORIGIN=https://your-project.vercel.app npm run load
```

[The smoke check](../tests/cloud.ts) verifies readiness, HTTP origin handling and two consecutive secure WebSocket events. [The load script](../tests/load.ts) connects 50 clients. After a warm-up, each client records five deliveries, disconnects, replays two missed balls and receives another live ball. A comma-separated pair of API origins divides clients between processes.

Latency runs from delivery generation before commit to receipt in Node.js. Browser paint is outside the measurement. The fastest of three readiness probes estimates clock offset. The script reports raw latency without subtracting the estimate. It fails for gaps, duplicates, missing samples, incomplete replay, negative latency or any timed delivery at or above one second.

See the [verification report](../FINAL_AUDIT.md) for measurements and limitations.
