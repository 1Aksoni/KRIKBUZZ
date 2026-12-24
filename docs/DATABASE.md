# Storage
MongoDB replica set required. See apps/api/store.ts and auth.ts.

|Model|Data|Indexes|
|---|---|---|
|User|lowercase email, name, hidden bcrypt hash, admin boolean|unique email|
|State|demo key, embedded Score, due timestamp, prediction revision|unique key|
|Ball|seq, Score snapshot, outcome, over, cumulative over total, complete flag, time, commentary|unique seq and compound score.cycle, score.innings, seq|
|Pick|cycle, innings, over, user ID, name, bucket, nullable points|unique cycle + innings + over + user|
|Chat|name and approved text|default _id|

All records belong to demo. Adding matches requires scoping the indexes and Redis channel by match. No TTL. Leaderboard sums all settled cycles.
