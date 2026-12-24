# Verification
npm test runs tests/run.sh with Vitest. npm run verify also starts two API instances, a Vite proxy, WebKit and tests/load.ts. Requires bash, openssl, redis-server, free ports 16390, 4000, 4001 and 5173 and the first-run MongoDB binary download. A disposable single-member replica set isolates the tests. CI covers lint, build and Vitest.

The test provider accepts ordinary input, blocks the literal abuse and throws for failure. Never use NODE_ENV=test on a public server. Real provider checks require manual review of abusive, benign and ambiguous chat plus commentary and summary output. Check quota errors too.

Load clients alternate between ports, skip one warmup delivery and record five each. The clock starts before Mongo commit and ends on receipt on the same machine. This includes persistence and excludes browser paint. Run with tsx tests/load.ts against running local APIs or use npm run verify.
