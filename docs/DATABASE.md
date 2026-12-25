# Storage
MongoDB 8+ replica set required for multi-collection bulkWrite. See apps/api/store.ts and auth.ts.

|Model|Data|Indexes|
|---|---|---|
|User|lowercase email, name, hidden bcrypt hash, admin boolean|unique email|
|State|demo key, embedded Score, due timestamp, prediction revision|unique key|
|Ball|seq, Score snapshot, outcome, over, cumulative over total, complete flag, time, commentary|unique seq and compound score.cycle, score.innings, seq|
|Pick|cycle, innings, over, user ID, name, bucket, nullable points|unique cycle + innings + over + user|
|Chat|name and approved text|default _id|

All records belong to demo. Adding matches requires scoping the indexes and Redis channel by match. No TTL. Leaderboard sums all settled cycles.

Ball now also stores batRuns, extras and players (batter, nonStriker, bowler, credited). Each score embeds a bounded card for the current innings. Legacy snapshots are readable without a card. No backfill of unknown players.

Ball.commentaryStatus transitions pending → processing → complete or retry. dueAt is the retry or lease deadline in epoch ms. attempts counts claims, commentaryAt timestamps new completions. The worker infers legacy completion from existing commentary and queues empty records without changing player facts. An index covers status, dueAt and seq.

Innings-ending balls also store summaryDue, an internal summaryLease and eventually highlights[3]. The delivery's seq identifies its recap, scoped to score.cycle and score.innings. A sparse summaryDue index handles recovery, and score.ended + seq supports retrieval. Alert stores user, endpoint and subscription keys, with unique indexes on user and endpoint. Never return subscription credentials to other fans.

The worker writes optional commentarySource alongside commentaryAt in the lease-guarded completion update. Existing records retain their text without retroactive provider attribution. Count timed Gemini completions separately from total completed jobs. The isolated replay fixture in tests/backlog.ts inserts synthetic balls only in an empty test replica set.

The scoring transaction batches the State update, delivery insert and three conditional bucket updates into one command. Only over-ending deliveries include the bucket updates. A hidden commentaryBatch identifier lets the worker confirm which rows its lease completed when ownership changes mid-batch. No historical rewrite is required.
