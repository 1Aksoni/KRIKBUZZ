# Learn by tracing one over

Start with [the walkthrough](docs/WALKTHROUGH.md). Run npm run verify before changing a rule. The integration test uses one continuous scenario so you can follow one fan from signup to settlement.

## Identity and access
Read apps/api/auth.ts, then apps/api/main.ts. Signup parses a small allowed set of fields, hashes the password with bcrypt and signs a 12-hour JWT. Try adding admin to signup in tests/api.test.ts. Zod strips it. Only the seed passes the second argument to register. Each protected request reloads the user so a role change applies immediately. Embedding the role in the token would save a read but leave stale permissions. Interview prompt — What happens if a token leaks? It remains valid until expiry unless the account is removed or the signing key rotates. There is no per-token revocation.

## Scoring and storage
Read packages/shared/index.ts and tests/core.test.ts before apps/api/store.ts. Delivery copies the previous state. At 0.5 overs a wide adds a run and leaves legal at five. A single then finishes the over. The display reads 1.0 and the rate uses runs times six divided by legal balls. Decimal arithmetic on the display would give wrong results. A snapshot avoids replaying every ball on restart. Mongo transactions keep history consistent with that snapshot. Interview prompt — Why keep seq across cycles? A reconnecting fan can use one cursor forever. The simulator handles single-run extras and simple wickets. It has no player or free-hit model.

## Delivery and recovery
Read apps/api/hub.ts and apps/web/live.ts together. Imagine losing the network at 42 and reconnecting at 50. The client requests since=42. Mongo supplies 43 through 50. A Redis signal for 51 during the read sets dirty so the loop checks again. An in-memory queue per fan would grow during long catch-up. Interview prompt — Can Redis lose a signal? Yes. The next wake or heartbeat checks Mongo. The tradeoff is a query per subscriber. See tests/api.test.ts and tests/load.ts. The load test checks strict order across two processes.

## Predictions
Trace POST predictions in apps/api/routes.ts to settle in apps/api/store.ts. A revision write forces the prediction and scoring transactions to contend on the same document. A plain read followed by a separate insert could admit a late pick. The unique index covers repeat requests and includes cycle so a future match can reuse over numbers. Interview prompt — Why store points on each pick? Repeating settlement matches only null points and summing rows avoids double credit. tests/api.test.ts retries settlement and checks the total. Summing the whole history will eventually become expensive.

## Chat
Follow the chat handler in apps/api/routes.ts, then Panel in apps/web/main.tsx. Redis removes attempts older than ten seconds and atomically checks the remaining count across processes. A fixed window could allow ten attempts around a boundary. Rejected attempts consume quota too. Moderation runs before insertion. Approved records trigger a socket notification and a query refresh. Interview prompt — What if the provider fails? The handler returns 503 and stores nothing. tests/api.test.ts checks this and abusive input with the test provider. Model classification quality still needs real examples.

## AI
Read apps/api/ai.ts. The scorer publishes first. Commentary then combines approved clauses and saves by seq even when jobs finish out of order. A question such as “How many sixes?” selects a known statistic. Application code counts deliveries and sends verified wording options to the model. Unsupported questions never become queries. Free-form generation would require stronger fact checking. Interview prompt — What stops a slow model exhausting memory? Eight in-flight slots and a timeout, with no waiting queue. Dropped reports are not retried. See tests/provider.test.ts for abort and tests/api.test.ts for delayed and invalid output.

## Browser
Read apps/web/main.tsx and apps/web/live.ts. TanStack Query loads the initial score and refreshes server-owned lists. Zustand holds the token, socket status and a bounded recent feed. A full refetch per delivery would redraw a growing history. Interview prompt — How does refresh preserve a login? The store restores the name and JWT from sessionStorage in the same tab. It clears them on sign-out, expiry or an authenticated 401. The browser reads exp for display timing. Express verifies the token on protected requests. Same-origin scripts can read sessionStorage, so avoid unsafe HTML and third-party scripts. tests/browser.spec.ts covers a mobile signup, prediction, chat, snapshot retry and socket reconnect. The current browser matrix covers WebKit only.

## Who faced this ball?
Read packages/shared/players.ts and tests/core.test.ts. Fictional XI lists swap between innings. The delivery saves the actors before rotation and the snapshot after rotation. A no-ball counts as faced, a wide does not, and neither advances the over. Both add one extra. A free-hit wicket represents a striker run-out with no bowler credit. Other wickets credit the bowler. Five bowlers rotate. Odd runs and an over end cancel each other for strike. Why copy the card? Mutating the previous snapshot would rewrite replay history. Legacy innings remain without a card until the next innings. Multi-run extras are outside this simulator.

## Questions about players
Read apps/api/questions.ts and report in apps/api/ai.ts. Match leaders compare cards from this cycle, including the first innings during a chase. Named players can be looked up by full name or unique name component. Score and pace default to the current innings. Why use verified alternatives? Gemini interprets an allowed question and chooses a natural sentence, but its output can never supply a number or a database expression. Refuse ambiguous or incomplete data. tests/core.test.ts covers ties, rate, unsupported instructions and missing data. tests/api.test.ts compares HTTP answers with saved scores.

## Repairing commentary
In apps/api/jobs.ts, follow hydrate, processBatch and startJobs. A 45-second lease lets another writer recover interrupted jobs. A successful completion requires the same lease. A timed-out API request may still have consumed quota. Retry delay grows exponentially up to one hour, with provider retry instructions taking precedence. Why use the ball as the queue? There is no gap between inserting the ball and scheduling its job. Only completed lines get the AI label. A web client can always show a score line while waiting. See tests/api.test.ts for competing claims and reconnection, and tests/coverage.ts for measurement.

## First-over prediction
Trace predictionTargets in packages/shared/index.ts. Opening the next innings before the current one ends preserves the delivery cadence. A submitted cycle is checked against the allowed targets, so even a next-cycle opener can be stored safely. At a legal-ball boundary overRuns distinguishes an unstarted over from an opening extra. Why restore via GET? The server has the authoritative pick even on refresh and across tabs. Pick in apps/web/main.tsx only requests the signed-in fan’s picks.

## End of innings
Read processSummary in apps/api/jobs.ts. The terminal ball has the final score and a unique seq. Setting summaryDue as part of its insert avoids losing work on restart. Workers claim by deadline, compute two grounded three-line recaps and let Gemini select the wording. Why attach the result to the last ball? A second worker cannot create a duplicate innings record. Historical innings can use team totals even when player identity is unknown. GET summaries survives subsequent innings. Tests include a zero-run innings followed by a one-run chase.
