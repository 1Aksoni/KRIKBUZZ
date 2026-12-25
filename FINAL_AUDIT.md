# Krikbuzz Live · Final requirement audit

## Public verification on December 25, 2026

[Live site](https://krikbuzz-gamma.vercel.app/) and [Render API](https://krikbuzz-api-x8o4.onrender.com/api/ready) verified after deployment of a7841cd. Readiness, exact browser origin and WSS passed for seq 620–622. Mobile WebKit received seq 656–658 and displayed 87/0. Before optimization the Ask and Send labels were also checked on the public site at 320, 390, 1024 and 1464 px. No public sign-in or chat submission was performed.

Each [load run](tests/load.ts) used 50 clients, 250 timed samples, a warm-up delivery and two missed balls per client. Times in milliseconds run from generation before database commit to client receipt. The acceptance gate fails on any timed delivery of 1,000 ms or more. Clock estimates are reported separately and never deducted.

| Public run | Median | P95 | Maximum | Gaps | Duplicates | Replay | Result |
|---|---:|---:|---:|---:|---:|---:|---|
| Before changes | 1,653 | 2,796 | 3,365 | 0 | 0 | 100/100 | Failed |
| After deployment 1 | 627 | 637 | 1,324 | 0 | 0 | 100/100 | Failed |
| After deployment 2 | 626 | 635 | 933 | 0 | 0 | 100/100 | Passed |
| After deployment 3 | 631 | 644 | 650 | 0 | 0 | 100/100 | Passed |

Server minus client midpoint estimates were +11, +24 and +5.5 ms with fastest HTTP round trips of 252, 272 and 253 ms respectively. The earlier baseline lacked a clock estimate. Server-side generation through commit was 469–473 ms after the change. DNS indicated Render in US West and the Atlas handshake identified AWS AP_SOUTH_1. Co-locating services would reduce network distance. No region or tier was changed. Redis's exact physical region was not independently established.

**Provider blocker.** The initial public seq 242–341 sample contained 81 verified Gemini completions, 14 pending and five retries. After rollout at seq 640, full history showed 322 Gemini completions, 313 pending and five retries. All 100 most recent deliveries in that snapshot were pending. The preserved provider cooldown expires around 08:00 UTC on December 26 (13:30 IST). This matches the timing of the [daily reset](https://ai.google.dev/gemini-api/docs/rate-limits). The actual project allowance and reason for the previous 429 were not independently confirmed. Model calls pause during cooldown. Chat fails closed, verified facts remain available for questions and score lines stay labeled separately. Check real recovery and throughput after the provider allows calls. At two-second cadence, plan for about 3,600 steady commentary calls per day at the new default of 12, plus recovery, summaries, moderation and Q&A. See [budget guidance](README.md#provider-budget).

Local lint and build passed. The isolated suite passed 16/16 including a 100-ball mock recovery, with eight WebKit checks and a two-node load test at 17/29/29 ms, zero gaps or duplicates and 100/100 replay. The historical Gemini results below predate the larger batches.

## Contract and mandatory requirements

| Requirement | Classification | Evidence and limitations |
|---|---|---|
| Required HTTP and WebSocket contract | Verified complete | [Auth](apps/api/auth.ts), [match routes](apps/api/routes.ts), [hub](apps/api/hub.ts) and [integration scenario](tests/api.test.ts). All mandatory endpoints are present for demo, the sole supported match. Ball history and socket cursors are exclusive. Extra fields and routes are documented in [the contract](docs/API_CONTRACT.md). |
| M1 · Sign-up, login, fan/admin authorization | Verified complete | bcrypt, 12-hour signed Bearer tokens, database role checks, signup privilege filtering and admin-only simulation. API and browser checks include duplicate login identity, bad password, rejected signature, persistence and logout. Seed entry point exists. The CLI itself has not been run on a production system. |
| M2 · Continuous match, accurate scoring, persistence | Verified complete | [Scoring](packages/shared/index.ts), [players](packages/shared/players.ts), [storage](apps/api/store.ts), [unit tests](tests/core.test.ts). Two-second target, ordered seq, atomic state and ball writes, chase, legal balls, over and innings transitions, cycle reset, competing writers and reconnect to storage. Wides and no-balls are one-run extras. The simulation does not implement all cricket laws. Process restarts can interrupt cadence. |
| Player-level records | Verified complete | Fictional teams of eleven. Pre-delivery identities, strike rotation, wicket replacement, individual runs, balls faced, fours, sixes and bowler credit. No fabricated historical stats. Existing innings without complete tracking explicitly refuse player questions. |
| M3 · Ordered replay and local subsecond delivery | Verified complete | [Socket hub](apps/api/hub.ts) and [client](apps/web/live.ts). Reconnect after two missed balls, increasing live seq and local latency verified below. The database buffers history and each subscriber processes one ordered cursor. No long-duration or extreme slow-client test. |
| M3 · Public load | Partially complete | All ordering and replay checks passed. Two of three post-deploy samples stayed under one second throughout. |
| M4 · Predictions and live rankings | Verified complete | First-over window, authenticated restoration after refresh, duplicate and concurrent picks, locking on the first delivery including extras, 10/3/0 points, repeat settlement and cycle separation. [Tests](tests/api.test.ts), [browser checks](tests/browser.spec.ts). Incomplete overs do not settle. Leaderboard aggregates across demo cycles. |
| M5 · Chat and moderation | Verified complete | [Real moderation script](tests/moderation.ts) and [API](apps/api/routes.ts). Confirmed real allow, block, provider failure, persistence, broadcast and throttling. Results below cover selected English examples. Model decisions can vary. |
| M6a · Commentary | Partially complete | Public provider cooldown. Latest 100 pending at seq 640. Earlier isolated recovery reached 100/100. |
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
| Deployment readiness | Partially complete | Public HTTPS and WSS confirmed. Continuous uptime and signed-in public flows remain unverified. |

## Earlier local completion pass

No changes to docs/REQUIREMENTS.md. Git already contained the original baseline. Commit ba9e413 preserves the split-host work present at handoff. The isolated baseline passed 11 tests. After e65cb6b and 660385f, npm test passed 12/12 across three files. Lint, production build and Vercel-mode build with an example HTTPS origin passed. No exact local JWT secret or Gemini key appeared in tracked files or either local browser build checked. Vite warned about dependency directives.

npm run verify passed seven WebKit cases and the two-node load check before the singular wording fix. The final npm run verify:split passed all 12 Vitest cases, seven WebKit cases and the two-node load check. The rerun cleared a shell diagnostic from editing the runner during its first execution. Browser tests include authentication focus, Escape, keyboard wrap and small screens. The isolated tests/proxy.sh passed after starting Docker Desktop, including HTTPS health, HTTP 403 and denied socket 401. These are local results.

| Path | Clients | Samples | Median | P95 | Max | Gaps | Duplicates | Replay |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Two processes with Redis | 50 | 250 | 21 ms | 27 ms | 29 ms | 0 | 0 | 100/100 |
| Split browser and API origins, two processes | 50 | 250 | 21 ms | 31 ms | 35 ms | 0 | 0 | 100/100 |
| Production writer behind Caddy WSS | 50 | 250 | 76 ms | 679 ms | 680 ms | 0 | 0 | 100/100 |

### Current Gemini checks

- bash tests/real.sh backlog used [100 synthetic deliveries](tests/backlog.ts) inserted together. All 100 had timestamped Gemini results, 0 pending, 0 failed awaiting retry, 24 deliveries retried. Median 62.105 s, P95 82.629 s, maximum 86.232 s including queue time. Three transport timeouts triggered backoff. This sample measures recovery throughput, about 70 balls per minute. A continuous feed needs 30 balls per minute. Sustained daily quota remains unverified. Budget roughly five six-ball calls per minute plus retries, moderation, summaries and questions. See [provider sizing](README.md#provider-budget).
- [Stored-answer checks](tests/answers.ts) passed 8/8 with eight model selections against cycle 1, seq 100. Three batters tied on 33 runs, two sixes and three fours each. Ben Parks took three wickets. Aarav Sen scored one off two at 50.00. Score 190/10, run rate 14.25. The subsequent singular wording fix passed a new unit test. Live prompts were not repeated for that text-only change.
- bash tests/real.sh returned 200 for cricket, 422 for abuse, 503 for an invalid credential, then five 200 responses and one 429 for a fresh fan. Six approved messages exactly matched six stored and six broadcast. Nine balls arrived. One provider timeout recovered.
- Legacy commentary retains its text without a verified source. Earlier reports below predate source tracking. Only new timed Gemini results count toward verifiedGemini. Static and API hosting instructions are in [deployment](docs/DEPLOYMENT.md). This earlier pass preceded the public checks above. Physical device checks remain outstanding.

## Earlier recorded results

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

Recheck the commentary queue after quota recovery and repeat latency tests under sustained traffic. Check authenticated flows and physical devices before submission.
