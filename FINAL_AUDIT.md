# Engineering verification report

[Live demo](https://krikbuzz-gamma.vercel.app/) · [Requirements](docs/REQUIREMENTS.md) · [Test procedure](docs/TESTING.md)

**December 25, 2026.** The deployed demo delivered ordered updates and complete replay in every measured public run. Two of three runs after optimization met the one-second maximum. Public commentary coverage remained incomplete during a Gemini cooldown.

## Public WebSocket performance

The [load test](tests/load.ts) used 50 simultaneous clients, one warm-up delivery and 250 timed samples per run. Each client then disconnected and recovered two missed deliveries. Times are milliseconds from delivery generation through database commit to client receipt.

| Public run | Median | P95 | Maximum | Gaps | Duplicates | Replay | Result |
|---|---:|---:|---:|---:|---:|---:|---|
| Before changes | 1,653 | 2,796 | 3,365 | 0 | 0 | 100/100 | Failed |
| After deployment 1 | 627 | 637 | 1,324 | 0 | 0 | 100/100 | Failed |
| After deployment 2 | 626 | 635 | 933 | 0 | 0 | 100/100 | Passed |
| After deployment 3 | 631 | 644 | 650 | 0 | 0 | 100/100 | Passed |

The change in `a7841cd` removed per-viewer database reads for consecutive live balls and batched scoring writes. Generation through commit took 469–473 ms in the post-change samples. The first post-change run still exceeded the limit. Render and Atlas were in different regions during these tests.

The three post-change clock offset estimates were +11, +24 and +5.5 ms, with fastest round trips of 252, 272 and 253 ms. No clock correction was applied. The baseline had no independent offset estimate. These short runs do not establish sustained availability.

## Functional coverage

| Requirement | Assessment | Evidence |
|---|---|---|
| HTTP and WebSocket contracts | Verified complete | [API integration](tests/api.test.ts) checks the demo endpoints, authentication, origin handling and exclusive history cursors. |
| M1 · Authentication | Verified complete | Signup, login, duplicate accounts, admin restrictions, invalid tokens and logout were tested. |
| M2 · Scoring | Verified complete | [Engine tests](tests/core.test.ts) cover legal balls, extras, individual runs, strike, wickets, innings and cycles. Integration tests include storage reconnect and competing writers. |
| M3 · Real-time delivery | Partially complete | Replay and ordering passed. One post-change public run exceeded the latency target. |
| M4 · Predictions | Verified complete | First-over picks, concurrent submissions, locking, restoration, settlement and cycle isolation passed. |
| M5 · Fan chat | Verified complete in isolated tests | Real moderation, rate limiting and broadcast checks passed. Public chat history loaded. No synthetic messages were posted to the public room. |
| M6 · Commentary | Partially complete | Public history contained pending work during quota exhaustion. See below. |
| M6 · Match questions | Verified complete for supported questions | [Eight stored-answer checks](tests/answers.ts) passed for leaders, individual score, strike rate, score and run rate. Unsupported topics are refused. |
| M7 · Interface | Verified in WebKit | [Browser scenarios](tests/browser.spec.ts) cover mobile and desktop layouts, keyboard focus, reconnection and error recovery. Physical screen-reader output remains unverified. |
| G1 · Distributed delivery | Verified complete locally | Two processes sharing MongoDB and Redis delivered ordered events to 25 clients each. |
| G2 · Innings summaries | Verified complete | Tests cover concurrent claims and retained reports. Three public recaps each contained three highlights. |
| Optional features | Partially verified | WebKit reloaded the scorecard offline. Speech recognition and push delivery used test doubles. Physical devices remain unverified. |

## AI availability

At public sequence 640, **322 deliveries had Gemini commentary, 313 were pending and five awaited retry**. All 100 most recent deliveries in that snapshot were pending. The score feed continued. An earlier isolated real-provider backlog test completed 100 of 100, including 24 retried deliveries. That test preceded the larger batch configuration. The current 100-ball automated recovery test uses a mock provider.

After the chat change in `7a09614`, a real Gemini moderation test ran with commentary paused in isolated storage. A cricket message returned 200, abuse returned 422 and an invalid credential returned 503. A fresh fan received five approvals and then 429. The six approved messages exactly matched the stored messages and broadcasts. Five balls arrived during the check. The public API subsequently showed zero moderation cooldown while commentary remained paused.

## Local verification

Lint and production build passed. The split-host suite passed 16 automated tests and eight WebKit scenarios. Its 50-client run recorded 12 ms median, 14 ms P95 and 15 ms maximum, with zero gaps, zero duplicates and 100 of 100 replayed deliveries. The submission check passed 17/17 isolated tests, including login with both generated reviewer roles and rejection of a remote database by the local account helper.

## Submission checks

- A clean WebKit context with empty cookies and storage loaded the [live site](https://krikbuzz-gamma.vercel.app/) over HTTPS with status 200. The signed-out view received ordered sequences 5278–5280, including two new live deliveries.
- The [required routes](docs/API_CONTRACT.md) match the API section of the original repository specification. The supported match ID is `demo`.
- Gitleaks reported no findings in the scanned Git history. A separate exact-value check found no matches for local application secrets in reachable Git objects. Scans cannot guarantee that every possible credential format was detected.

## Remaining checks

- Verify sustained public latency across longer runs and different client locations.
- Measure real commentary recovery after quota renewal and compare arrival rate with processing capacity.
- Verify signed-in production workflows, screen-reader output, microphone input and push receipt on consenting devices.
