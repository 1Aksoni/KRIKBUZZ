# Krikbuzz Live · Final requirement audit

**Local verification passed. Public verification is blocked.** The owner confirmed there is no public URL. No hosting account was accessed, paid resource created, public site deployed or Git remote pushed. A local Caddy test exercised the production proxy configuration. Public network performance is still unknown.

## Contract and mandatory requirements

| Requirement | Classification | Evidence and limitations |
|---|---|---|
| Required HTTP and WebSocket contract | Verified complete | [Auth](apps/api/auth.ts), [match routes](apps/api/routes.ts), [hub](apps/api/hub.ts) and [integration scenario](tests/api.test.ts). All mandatory endpoints are present for demo, the sole supported match. Ball history and socket cursors are exclusive. Extra fields and routes are documented in [the contract](docs/API_CONTRACT.md). |
| M1 · Sign-up, login, fan/admin authorization | Verified complete | bcrypt, 12-hour signed Bearer tokens, database role checks, signup privilege filtering and admin-only simulation. API and browser checks include duplicate login identity, bad password, rejected signature, persistence and logout. Seed entry point exists. The CLI itself has not been run on a production system. |
| M2 · Continuous match, accurate scoring, persistence | Verified complete | [Scoring](packages/shared/index.ts), [players](packages/shared/players.ts), [storage](apps/api/store.ts), [unit tests](tests/core.test.ts). Two-second target, ordered seq, atomic state and ball writes, chase, legal balls, over and innings transitions, cycle reset, competing writers and reconnect to storage. Wides and no-balls are one-run extras. The simulation does not implement all cricket laws. Process restarts can interrupt cadence. |
| Player-level records | Verified complete | Fictional teams of eleven. Pre-delivery identities, strike rotation, wicket replacement, individual runs, balls faced, fours, sixes and bowler credit. No fabricated historical stats. Existing innings without complete tracking explicitly refuse player questions. |
| M3 · Ordered replay and local subsecond delivery | Verified complete | [Socket hub](apps/api/hub.ts) and [client](apps/web/live.ts). Reconnect after two missed balls, increasing live seq and local latency verified below. The database buffers history and each subscriber processes one ordered cursor. No long-duration or extreme slow-client test. |
| M3 · Evaluator's 50-client public test | Blocked | No public endpoint. Run the authorized external test after deployment. Local timings cannot establish public performance. |
| M4 · Predictions and live rankings | Verified complete | First-over window, authenticated restoration after refresh, duplicate and concurrent picks, locking on the first delivery including extras, 10/3/0 points, repeat settlement and cycle separation. [Tests](tests/api.test.ts), [browser checks](tests/browser.spec.ts). Incomplete overs do not settle. Leaderboard aggregates across demo cycles. |
| M5 · Chat and moderation | Verified complete | [Real moderation script](tests/moderation.ts) and [API](apps/api/routes.ts). Confirmed real allow, block, provider failure, persistence, broadcast and throttling. Results below cover selected English examples. Model decisions can vary. |
| M6a · Grounded nonblocking AI commentary | Verified complete | [Jobs](apps/api/jobs.ts), [provider](apps/api/ai.ts), [coverage probe](tests/coverage.ts). Two 100-ball samples each reached 100% actual provider completion. Retry delays, quota limits and outages can temporarily leave score-only lines. No fallback counted as AI. |
| M6b · Grounded Q&A | Verified complete | [Player facts](apps/api/questions.ts) and [real answer checks](tests/answers.ts). All eight required answers agreed with a stored innings. Rules constrain topics and names. Gemini selects verified wording. Unavailable or unsupported queries are refused. Free-form prompts outside the supported patterns are limited. |
| M7 · Mobile layout, interaction and state handling | Verified complete | [React app](apps/web/main.tsx) and [WebKit tests](tests/browser.spec.ts). Tested 320px and 360px widths, desktop score visibility, keyboard focus and wrap, Escape, recovery, live region markup, loading and failure. Important announcements are restricted to wickets, over endings and innings endings. |
| M7 · Physical assistive technology and browser matrix | Implemented but not verified | No manual VoiceOver or TalkBack session. WebKit automation cannot confirm spoken output on every platform. |
| Engineering | Verified complete | Baseline dc893b9 and subsequent local Git commits. Ignore rules, tests, source documentation, lint and build checked. No local secret values found in tracked files or browser build during scan. [CI](.github/workflows/check.yml) exists but has not run on GitHub. |

## Good-to-have and bonus requirements

| Requirement | Classification | Evidence |
|---|---|---|
| G1 · Distributed WebSocket | Verified complete | Two local processes, one active writer and one subscriber-only node sharing MongoDB and Redis. 25 fans on each node. |
| G2 · Automatic three-highlight innings summary | Verified complete | The closing ball carries a durable job. [Worker](apps/api/jobs.ts) generates exactly three validated lines and guards repeated writes. The UI retrieves completed recaps separately from the live summary. Observed real persisted recaps for seq 918 and 1024 spanning two match cycles. Integration tests cover concurrent claims, retention and both innings. |
| Offline PWA scorecard | Verified complete | [Service worker](apps/web/public/sw.js), manifest and public offline page. WebKit reloaded offline with all 11 batting rows and returned online. Native installation prompts were not tested. |
| Voice Ask the Match | Implemented but not verified | [Voice input](apps/web/Voice.tsx) passed simulated recognition, transcript review and editing. Actual microphone capture depends on an available browser recognizer and permission. |
| Wicket push | Implemented but not verified | [API](apps/api/alerts.ts), [browser controls](apps/web/Alerts.tsx) and service worker. Tested authentication, endpoint rejection, opt-in, simulated wicket send and removal. No real push was sent. Requires VAPID configuration and a consenting device. One endpoint per account. A slow previous fan-out can skip another wicket. |
| Deployment readiness | Partially complete | [Runbook](docs/DEPLOYMENT.md), [unit file](deploy/krikbuzz.service), [proxy](deploy/Caddyfile). Production build, TLS, WSS, same-origin checks, MongoDB writable primary and Redis PONG confirmed locally. Public DNS, host, certificates, systemd startup on Linux and external performance remain outstanding. |

## Final measured results

- npm run lint and npm run build passed. Vite emitted dependency directive warnings.
- npm run verify passed with 10 Vitest cases in 3 files, 7 WebKit scenarios and the two-process load test. Test database and Redis were isolated. The suite uses a mock AI branch. The separate Gemini probes below used the configured provider.
- bash tests/proxy.sh passed. Caddy served the production HTML and health response with a locally trusted certificate. Foreign-origin HTTP was denied with 403 and a foreign-origin socket with 401.

| Local test | Clients | Timed deliveries | Median | P95 | Max | Gaps | Duplicates | Replayed |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Two Node instances and Redis | 50 | 250 | 31 ms | 35 ms | 43 ms | 0 | 0 | 100/100 |
| Caddy HTTPS/WSS | 50 | 250 | 39 ms | 61 ms | 63 ms | 0 | 0 | 100/100 |

[Load method](tests/load.ts) measures from server delivery timestamp before commit through Node client receipt. One warmup delivery precedes five timed deliveries per fan. All clients disconnect, miss two deliveries each, replay both, then receive another ball. Browser rendering is outside these measurements.

### Gemini evidence

| Sequence window | Completed | Pending | Failed awaiting retry | Retried | Median | P95 | Max |
|---|---:|---:|---:|---:|---:|---:|---:|
| 862–961 during historical recovery | 100/100 | 0 | 0 | 0 | 122.693 s | 230.683 s | 237.885 s |
| 1030–1129 after backlog clearance | 100/100 | 0 | 0 | 6 | 8.161 s | 21.729 s | 32.266 s |

The metric is elapsed time between the ball timestamp and saved AI result, including batch waits and retries. Each window was checked after processing. A separate local query found all 1,149 deliveries complete at one point. That snapshot is not a guarantee of continuous coverage. Interactive actions, quota pauses and provider outages can increase the wait. Earlier 429 responses indicated 15 requests/minute for this project and model. Six-ball batches normally consume about five per minute. Review the [budget guidance](README.md) before continuous hosting. No daily allowance was inferred.

- **Moderation** — One benign message returned 200, abuse 422 and an invalid credential 503. A fresh fan's six legitimate messages started 1.2 seconds apart returned 200, 200, 200, 200, 200, 429. Exactly the six approved messages across both fans persisted and broadcast. Seven balls arrived during the check. The real provider timed out on earlier trials. The final run recovered one transport timeout within the bounded retry policy.
- **Player and team answers** — 8/8 matched the stored first innings of cycle 5, closing seq 1024. Examples include Ishan Roy with 44 runs, Eli Rose with four wickets and Aarav Sen with 27 off 13 at 207.69. Four answers used model-selected wording. Four fell back to verified facts after timeouts. No free-form model number enters a score.
- **Known limits** — The app uses one demo match, synthetic rosters and constrained natural-language generation. Browser sessions remain accessible to same-origin scripts. Personal data and match history require operational retention controls before broad deployment.

## Remaining release checks

1. Provide a public host and DNS with authorization. Deploy using the production runbook and verify the always-on writer. No deployment was requested against an existing account.
2. Run LOAD_URL=https://your-authorized-host npm run load externally, record the clock offset and results, and repeat the reconnect walkthrough.
3. Check real device speech, notification permission and receipt, and accessibility with an actual screen reader. Run GitHub Actions once the owner publishes the repository.

The public acceptance test remains blocked. This audit does not certify submission readiness.
