# Krikbuzz Live · Completion status

**Local implementation and verification complete. Public test blocked by the absence of a public URL.** See [FINAL_AUDIT.md](FINAL_AUDIT.md) for the current requirement matrix. Earlier entries below record the state at each milestone and have been superseded where applicable.

- M1–M7 implemented and checked locally, including first-over picks, player scores, commentary recovery, real moderation and keyboard navigation. G1 and G2 passed local verification.
- Final run passed lint, build, 10 Vitest cases and 7 WebKit scenarios. Two-instance load at 50 clients recorded 31/35/43 ms median/p95/max. Local TLS proxy recorded 39/61/63 ms. Both had 100/100 replayed deliveries and zero gaps or duplicates.
- Real provider probes confirmed both 100-ball windows eventually complete, 8/8 correct statistics with four model timeouts handled by deterministic fallback, and five allowed chat messages before throttling the sixth.
- Offline reload verified. Real microphone, Web Push subscription and manual assistive technology checks are outstanding. VAPID credentials are optional. No new public infrastructure or remote repository was created.
- Next release action is an authorized public deployment and public load run. Monitor daily Gemini quota, API errors and worker delay. See [deployment](docs/DEPLOYMENT.md).

## Historical baseline and milestones

### Phase 5 · local verification

|Requirement|Implementation and evidence|Remaining work|
|---|---|---|
|M1|auth.ts and main.ts. Signup, password checks, duplicate, privilege filtering and protected/admin requests pass in api.test.ts.|Seed CLI itself untested. Add sign-in throttling before hosting.|
|M2|shared scoring and store.ts. Core rules, chase, cycle, database reconnect and competing ticks tested.|No long soak or forced process crash. Simplified extras.|
|M3|hub.ts and live.ts. Ordered catch-up, duplicate wakes, gap predicate, reconnect and 50-client test.|Slow-consumer threshold unit checked only. Replay overlap timing not deterministically forced.|
|M4|routes.ts and store.ts. Concurrent duplicate, late pick, points bands, cycle key and repeated settlement tested.|No credit on an unfinished over.|
|M5|Redis sliding limit and moderated chat. Mock rejection, failure, persistence, broadcast and limit tested.|Real moderation needs Gemini credentials.|
|M6|ai.ts. Mock commentary, supported and refused questions, delayed invalid response and timeout tested.|Real provider output, latency and quotas unverified. Restricted vocabulary.|
|M7|WebKit 360px mobile fan flow, desktop score visibility, failure retry and reconnect.|Manual keyboard and screen-reader review and other engines outstanding.|
|G1|Two Node processes, one writer and 25 subscribers per process.|Local network only.|
|G2|Current innings score, boundaries and run rate via POST summary. Mock response checked.|Real model review pending.|

## Execution notes
Initial workspace empty. Created docs and contracts, compiled authentication, ran scoring tests, then API integration and UI build. Docker daemon unavailable. Used MongoDB 8.0.12 temporary replica set and local Redis. Docker Compose and GitHub Actions have not run here. Build emits dependency directive warnings. Playwright initially discovered Vitest files. Restricted discovery to browser.spec.ts. A later cycle fixture rewound seq and blocked browser simulation. Corrected the fixture and isolated browser data.

Lint and production build passed. Local WebSocket timings in ms for 250 samples per run, measured before commit to client receipt.

|Run|Median|p95|Maximum|
|---|---:|---:|---:|
|Initial|90|225|244|
|Clean rerun|32|93|96|
|Final isolated run|28|89|95|

Final npm run verify exited 0 with 4 Vitest cases across 3 files, 3 WebKit cases and the two-instance load test. Vite logged ECONNRESET after browser cases closed. No ordering or latency check failed. docker compose config --quiet passed syntax validation.

## Next
Provide GEMINI_API_KEY locally, verify the configured model and review moderation, commentary, Q&A and highlights. Start Compose with Docker running, exercise seed and simulate, then check restart and slow connections under sustained load. No paid infrastructure or bonus features were added.

## Docker follow-up
Started Docker Desktop. The first pull timed out, then docker compose up -d --wait succeeded. MongoDB reported rs0 with a writable primary and Redis returned PONG. Created a local ignored .env with a random JWT secret. Gemini remains unconfigured.

## Gemini migration
Switched the backend and environment templates from Groq to Gemini 3.1 Flash-Lite. Lint, production build and five Vitest cases passed. Gemini HTTP responses were simulated. A live check requires GEMINI_API_KEY and an API restart. The earlier WebKit and load measurements predate this provider change.

## Live Gemini check
Google returned HTTP 200 and STOP for a short test prompt. The running API persisted commentary for deliveries 219–221. Several earlier deliveries lacked commentary. The cause is unconfirmed. Live chat moderation, Q&A and summaries still need separate verification.

## Commentary quota fix
Confirmed HTTP 429 from Gemini with a 15 requests/minute project quota for this model. A separate diagnostic timed out after 12s. The previous loop could issue 30 calls/minute. Batches of three bring this to about ten. First and second deliveries wait for the third before enrichment. The browser displays a score-derived line immediately. Skipped batches stay score-only. Added timeout and quota diagnostics, plus provider cooldown. Lint, build and six Vitest cases passed.
After the retry interval, observed six real Gemini commentary events for seq 328–333 on the live WebSocket. All six matched the saved REST history.

## Session persistence
Zustand now restores the login from same-tab sessionStorage until JWT expiry, logout or an authenticated 401. Build, lint and six Vitest cases passed. The second Vite development server was blocked by the active project lock. All four WebKit tests passed against the production preview with isolated services, including signup and login refresh, protected requests after reload, logout persistence and rejected token cleanup.

## Ask the Match wording
Added singular and numeric boundary aliases and common question forms. Verified “How many six?” against seven sixes in cycle 2, innings 2. The verified report is returned directly if Gemini is unavailable. Six Vitest cases, lint and build passed.

## Completion baseline
Existing implementation on isolated ports. Lint and build passed, 6 Vitest and 4 WebKit cases passed. Two local API instances, 50 clients, 250 measurements, 23 ms median, 27 ms p95 and 35 ms maximum. Verified ignore rules and scanned prospective files for local secrets.

Player scoring and expandable scorecard added. Seven Vitest cases and type checking passed. Legacy records preserved.

Player and team Q&A added. Eight tests passed including database comparisons. Names and questions are intentionally limited to supported roster and stat forms.

Durable worker and coverage probe added. Eight tests passed including recovery, conditional claims and cooldown. Monitoring the live sample starting at delivery 862.

Real moderation isolated test passed sequentially. Benign 200, abuse 422, invalid key 503, one stored and broadcast message, five ball events. Six simultaneous attempts with invalid credentials produced five 503 and one 429. Parallel benign provider attempts timed out twice.

Nine Vitest and four WebKit cases passed, including opening extras, concurrent first picks and refresh restoration. Vite logged socket resets after test teardown.

Nine tests passed. A first test incorrectly expected one summary after a one-run chase completed a second innings. It now checks both transitions. Gemini delivered 100 of 100 lines for seq 862–961 with no pending or failed jobs. During historical recovery median 122693 ms, p95 230683 ms and maximum 237885 ms. Measuring a second window beginning at 1030.

WebKit passed 5 cases on the production build. Checked dialog naming, forward and reverse Tab wrapping, Escape, focus return, status markup and width at 320px. Assistive technology speech not manually audited. Real automatic highlights visible for seq 1024 and 918.

Internal production proxy passed. Caddy WSS 50 clients, 250 samples, median 37 ms, p95 50 ms, max 53 ms, 100 replayed, no gaps or duplicates. Host origin rejection verified. Two-node test 23/29/30 ms. MongoDB writable, Redis PONG. No public URL per user. Post-backlog seq 1030–1129 complete 100/100, pending 0, failed 0, retried 6, median 8161 ms, p95 21729 ms, max 32266 ms. All 1149 records complete at snapshot.

## Live answer probe
All 8 expected answers matched MongoDB at completed innings seq 1024. Four used Gemini choices and four used the verified fallback after timeouts. Run node --import tsx tests/answers.ts with credentials and a completed first innings.

WebKit offline reload passed with 11 batter rows and successful return to live data. The service worker caches only offline static assets. Browser installation prompts are device-specific.

Voice input passed a simulated browser SpeechRecognition result and keyboard editing test. Physical microphone capture and vendor availability are unverified.

Wicket Web Push is optional behind VAPID settings. Auth, endpoint restrictions, subscription lifecycle and mocked wicket delivery passed after correcting the web-push v4 named import. No actual device subscription or alert was sent.

Real staggered send test initially yielded four approvals, one timeout and a 429. After one bounded timeout retry the same check returned five 200 and one 429. Separate benign 200, abusive 422 and invalid provider 503. Six approved messages persisted and broadcast, seven balls delivered throughout. Secret scan found no matching local credentials in tracked files or dist.

## Final browser regression
Service worker control bypassed two Playwright route interceptions. Injected snapshot failure at the fetch boundary and tested actual invalid JWT signature rejection on the API. All seven WebKit scenarios passed with the production build.

## Completion pass
Existing Git baseline dc893b9 retained. Reviewed ignores and captured pending split-host work in ba9e413. Isolated baseline npm test passed 11/11. Real Gemini moderation accepted cricket, blocked abuse, failed closed on invalid credentials and allowed five staggered requests before 429. Six approved records matched six broadcasts while nine deliveries arrived. One transport timeout recovered.

Found that any nonempty commentary was displayed as AI. Persist and broadcast commentarySource for new completions and count only timestamped Gemini lines in provider coverage. Unknown legacy text remains readable. Mock attribution regression and isolated npm test passed. Lint and production build passed.

The isolated 100-ball recovery run reached 100 verified Gemini results with 24 retried deliveries and no outstanding work. Eight of eight questions matched the saved innings with eight Gemini choices. The answer for a single exposed plural wording. Corrected both alternatives in apps/api/questions.ts and added a one-run, one-ball regression. Final isolated npm test passed 12/12. Lint and build passed.

The production proxy test previously depended on a running demo database. tests/proxy.sh now starts a production writer through the disposable test harness with notifications and provider traffic disabled. Docker Desktop initially had no socket. After startup Caddy passed local HTTPS, rejected cross-origin requests and delivered 250 timed WSS samples with 680 ms maximum. Documented both Caddy and split hosting. The initial split test reported an EOF diagnostic after the load run because tests/run.sh changed while executing. Repeated with the final script.

Final npm run verify:split exited cleanly with 12 Vitest and seven WebKit cases plus 50 clients, 21/31/35 ms median/P95/max, 100/100 replay, zero gaps and duplicates. FINAL_AUDIT.md separates current evidence from previous runs. Public verification awaits a target and approval.

## Local API startup recovery

Both Compose containers had exited cleanly. Running `docker compose up -d --wait --no-recreate` restored them with existing data. MongoDB reported a writable primary, Redis returned PONG and /api/ready returned ready during a temporary WRITER=off startup. Isolated npm test passed 12/12 in three files.

## Vercel and Render
Added Render-only Atlas SRV, Redis Cloud TLS and Gemini startup checks and a read-only deployment probe. Local .env and mandatory endpoints are unchanged. npm run lint, npm run build, Vercel-mode build with a sample Render origin and isolated npm test (14/14) passed. Fixed a test-service teardown race and repeated the tests. Local Caddy readiness, CORS and WSS checks passed with 50 clients at 29/45/48 ms median/P95/max and 100/100 replay. No hosted services provisioned or verified. Follow docs/RENDER.md for account setup.

Split verification passed 7/7 WebKit cases and 50 clients across two local processes with 15/25/28 ms median/P95/max, no gaps or duplicates and 100/100 replay.

## GitHub preparation
Render validation now accepts private Key Value endpoints with optional authentication and still requires authenticated TLS for public Redis. Isolated npm test passed 15/15 in four files. Lint and production build passed. Public Render connectivity remains unverified.

## Responsive Ask and Send controls
The shared form now reserves space for the button and lets the input shrink. Isolated npm test passed 15/15. Split WebKit passed 8/8 including mobile submissions and single-line labels at 320, 768, 1024 and 1464 px. Corrected a status selector and a race in the rejected-session test. Lint and production build passed.

## Public latency and commentary recovery
Before optimization the public load test reached 1,653/2,796/3,365 ms median/P95/max. Render DNS indicated US West and Atlas reported AWS AP_SOUTH_1. Neither region was changed. Committed Redis events now reach caught-up viewers without a database read. MongoDB 8 batches transactional scoring writes. A concurrency test exposed a nested driver conflict, fixed by propagating the retryable cause. The worker batches commentary persistence and shares Gemini cooldowns through Redis. No attempt to bypass ongoing provider limits.

Isolated npm test passed 16/16, including dropped and repeated publishes, concurrent writers, provider cooldown and 100 mock completions in five batches. Lint, production build and all eight WebKit tests passed. Two local nodes delivered 250 samples to 50 clients at 17/29/29 ms median/P95/max with zero gaps or duplicates and 100/100 replay.

## Public rollout of a7841cd
The deployed API exposed the new timing headers. Public 50-client runs measured 627/637/1324, 626/635/933 and 631/644/650 ms median/P95/max. Two of three passed the strict one-second gate. All replayed 100/100 with no gaps or duplicates. Mobile WebKit showed consecutive updates. At seq 640 the queue had 322 timed Gemini completions, 313 pending and five retries. The active cooldown survived restart and the next attempt is due around December 26, 2026 at 13:30 IST. Actual post-reset capacity remains unverified. No paid services or region changes.

## Fan chat during commentary cooldown
The public chat read succeeded while the shared model deadline blocked new submissions. Configured Gemini 3.5 Flash-Lite for moderation using the existing API key. The real isolated moderation run with commentary paused returned 200 for cricket, 422 for abuse, 503 for an invalid key and five 200 responses followed by 429. Only the six approved messages persisted and broadcast. Five deliveries arrived. A moderation outage now keeps the draft and displays a retry message. npm test passed 16/16, WebKit 8/8, lint and build passed. Two-node 50-client test measured 12/14/15 ms median/P95/max, no gaps or duplicates and 100/100 replay.
