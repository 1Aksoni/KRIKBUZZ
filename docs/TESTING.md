# Verification
npm test runs tests/run.sh with Vitest. npm run verify also starts two API instances, a Vite proxy, WebKit and tests/load.ts. Requires bash, openssl, redis-server, free ports 16390, 4000, 4001 and 5173 and the first-run MongoDB binary download. A disposable single-member replica set isolates the tests. CI covers lint, build and Vitest.

The test provider accepts ordinary input, blocks the literal abuse and throws for failure. Never use NODE_ENV=test on a public server. Real provider checks require manual review of abusive, benign and ambiguous chat plus commentary and summary output. Check quota errors too.

Load clients alternate between ports, skip one warmup delivery and record five each. The clock starts before Mongo commit and ends on receipt on the same machine. This includes persistence and excludes browser paint. Run with tsx tests/load.ts against running local APIs or use npm run verify.

Run bash tests/real.sh separately with the local Gemini key. It starts a disposable replica set and Redis, checks the actual HTTP chat route, counts inserts and socket events, then uses an invalid credential for fail-closed and simultaneous limit checks. This consumes Gemini quota. The first parallel trials returned 503 for benign input after 4.5 and 10 seconds. Sequential live prompts returned 200 and 422. Transient failures remain possible. Run node --import tsx tests/coverage.ts START_SEQ for a read-only 100-ball window. Latency is generation timestamp through saved AI completion including retries.
