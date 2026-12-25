# How a delivery reaches a fan

Consider a fan who loses connectivity after delivery 42. The server continues scoring through delivery 50. Delivery 51 arrives while the browser is fetching the missing balls.

## 1. Compute and commit the score

The writer in [main.ts](../apps/api/main.ts) calls [advance](../apps/api/routes.ts). The scoring transaction in [store.ts](../apps/api/store.ts) reads the current state and checks the next delivery deadline. Competing writers contend on the same state document. A transaction retry rechecks the deadline.

[The shared engine](../packages/shared/index.ts) computes the next score. A wide adds one run without advancing the legal ball count. A single on the sixth legal ball ends the over. [Player attribution](../packages/shared/players.ts) records the participants before changing strike or replacing a dismissed batter.

A MongoDB 8 bulk write updates the score, inserts the delivery and settles eligible picks in one transaction. The writer publishes the ball to Redis after commit. If the process stops between those steps, the durable delivery remains available for replay.

## 2. Recover the missing sequence

The [browser](../apps/web/live.ts) reconnects with `/ws?matchId=demo&since=42`. The [hub](../apps/api/hub.ts) registers the socket before it reads history.

1. MongoDB returns deliveries 43–50 in ascending order. Readers requesting the same cursor can share an in-flight query.
2. A Redis notification for 51 marks that socket for another read while replay is running.
3. The hub sends each delivery once and reads again after 50. If the first page already included 51, the cursor has advanced and the next read excludes it.
4. Once caught up, the socket receives consecutive committed events directly from Redis. A sequence gap triggers another history read.

Replay pages contain at most 100 deliveries. The hub checks the latest persisted sequence every 15 seconds while clients are connected. That check can recover a missed final publication. The hub closes slow connections above its send-buffer threshold so the client can resume from its last applied sequence.

## 3. Resolve predictions

A prediction and a new delivery both write the match state. This serializes the lock check with scoring. A unique index allows one pick per fan, match cycle, innings and over. The first delivery locks the over, even when it is an extra.

The sixth legal delivery awards 10, 3 or 0 points for an exact, adjacent or incorrect bucket. Settlement matches only picks with no points yet. An incomplete over awards no points. The leaderboard aggregates settled picks across demo cycles.

## 4. Add commentary without delaying delivery

[The worker](../apps/api/jobs.ts) claims pending deliveries with a time-limited lease. Gemini selects details from server-computed options. The server validates the response, stores the result against the matching sequence and then publishes a commentary update. A late response cannot overwrite another worker's claim.

The browser displays a live score while commentary is pending. It can also buffer a commentary event that arrives before its ball. The last delivery of an innings owns the three-highlight recap, so the next innings can start before the recap is ready.

## 5. Handle questions and chat

[Question handling](../apps/api/questions.ts) recognizes supported topics and players. The server calculates numerical answers from stored scores. If model wording is unavailable, it can still return the verified facts. Incomplete historical player records produce an unavailable response.

Chat follows a stricter path. The API authenticates the fan, checks a rolling Redis limit and requires an explicit moderation approval before storing or broadcasting a message. Moderation and commentary have separate default models. [Quota tracking](../apps/api/quota.ts) shares each model's deadline across instances.

## Scaling considerations

Adding subscriber processes distributes socket traffic. Each process still sends a full score snapshot per connected fan. Reconnection bursts can drive history reads, and leaderboard queries aggregate across a growing number of picks. The [load measurements](../FINAL_AUDIT.md) cover 50 simultaneous clients. Larger deployments need separate bandwidth, reconnect and storage tests.
