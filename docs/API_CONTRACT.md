## 5. Mandatory API contracts

Preserve the following endpoints and required request/response shapes.

### Health

```http
GET /api/health
```

Response:

```json
{ "status": "ok" }
```

### Authentication

```http
POST /api/auth/signup
```

Request:

```json
{
  "email": "fan@example.com",
  "password": "password",
  "name": "Fan"
}
```

```http
POST /api/auth/login
```

Request:

```json
{
  "email": "fan@example.com",
  "password": "password"
}
```

Both authentication endpoints return:

```json
{
  "token": "...",
  "user": {}
}
```

Use Bearer token authentication for protected endpoints.

### Matches

```http
GET /api/matches
GET /api/matches/:id/balls?since=<seq>
```

The balls endpoint returns:

```json
{
  "balls": []
}
```

Return all balls after the specified sequence number in ascending order.

### WebSocket

```text
/ws?matchId=<id>&since=<seq>
```

Every ball event must contain:

```json
{
  "type": "ball",
  "seq": 101
}
```

Include the necessary ball and score information while preserving these required fields.

### Predictions

```http
POST /api/matches/:id/predictions
```

Request:

```json
{
  "innings": 1,
  "over": 11,
  "bucket": "6-10"
}
```

Valid buckets:

- 0-5
- 6-10
- 11+

### Leaderboard

```http
GET /api/matches/:id/leaderboard
```

### Chat

```http
POST /api/matches/:id/chat
```

Request:

```json
{
  "text": "What a brilliant six!"
}
```

### AI match questions

```http
POST /api/matches/:id/ask
```

Request:

```json
{
  "question": "Who scored the most runs?"
}
```

Response:

```json
{
  "answer": "..."
}
```

### Admin simulation

```http
POST /api/matches/:id/simulate
```

Only admins can access this endpoint.

Additional endpoints may be introduced when necessary, but never replace mandatory endpoints.

## 6. Mandatory functional requirements

## Implemented details

Only demo is defined. Signup and login, health, match reads, chat history, leaderboard and the socket are public. Other writes require a Bearer token. The simulator additionally checks the admin flag. Successful requests use 200. Input errors use 400, authentication 401, forbidden 403, conflicts 409, blocked messages 422, rate limit 429 and service errors 503.

- GET matches returns an array of {id,score}. Score includes seq, cycle, innings, target, runs, wickets, legal, overRuns, overs (string), rate and ended.
- GET balls and the ball socket event share seq, type, score, outcome, over (one-based), total (runs this over so far), complete, time (epoch ms) and commentary. since is exclusive and defaults to zero. Extras are Wd and Nb. W is a wicket.
- Predictions can include cycle to reject stale UI submissions. Success returns {accepted:true}. The next over is one after the active over. The following over becomes active immediately on the sixth legal ball.
- GET leaderboard returns up to 20 {_id,name,points} entries. POST simulate returns {ball} with null until the next tick is due.
- GET chat returns the latest 50 messages oldest first. POST returns the stored {_id,name,text} record. POST summary accepts {} and returns {answer} for the current innings.
- Additional socket events are {type:"commentary",seq,commentary}, {type:"chat",message} and {type:"leaderboard",rows}. Only balls replay. Re-read chat and leaderboard on reconnect. Replayed balls include any saved commentary.

GET /api/matches/demo/predictions uses Bearer auth and returns {picks:[{cycle,innings,over,bucket}]} for that user from the current cycle onward. POST still accepts the original body. Send optional cycle to reject stale submissions. The upcoming first over opens during the prior innings at 18 overs, eight wickets, or 18 runs left to chase. A fresh database allows 2.5 seconds before the first delivery. A wide or no-ball also closes the window. Between overs, both the imminent unstarted over and the next over may be open.

GET /api/matches/demo/summaries?cycle=N returns {summaries:[{seq,cycle,innings,highlights}]} with exactly three strings per completed report, newest first. Omit cycle for the six latest. Socket type summaries invalidates the list. POST summary remains the on-demand current innings report.

Score.card holds batting and bowling arrays, current striker, partner, next batter and bowler indexes, extras and freeHit. It can be missing in old innings. Delivery.players describes the pre-delivery participants and bowler credit. batRuns and extras split the team increment. Replay includes persisted commentary and its status. Only render an AI label for a nonempty saved line.

Optional Bearer routes under /api/matches/demo/alerts support GET for the public VAPID key or null, POST with a PushSubscription JSON object, and DELETE to remove the signed-in fan’s endpoint. Successful changes return {enabled:true} or {enabled:false}.

### Compatible additions
GET /api/ready returns 200 with status ready when MongoDB and Redis clients are connected, otherwise 503 with status starting. GET /api/health is unchanged. HTTP and WebSocket browser origins must match PUBLIC_ORIGIN when set.

New completed ball records and commentary events can include commentarySource equal to gemini or mock. Missing source means unverified. An empty commentary string uses the local live score until an update arrives.

GET /api/ready keeps its JSON shape. X-Server-Time reports server epoch milliseconds, X-Commentary-Batch-Size the normal batch target and X-Gemini-Cooldown-Ms the remaining locally known provider pause. Live ball payloads may include committedAt (writer clock after commit). History still uses the original generation time. Load acceptance always uses time through receipt.

GET /api/ready includes X-Moderation-Cooldown-Ms for the locally known chat model pause. A zero value does not guarantee provider availability. A chat moderation outage returns 503 with a message explaining that the draft was not sent. Retry-After gives seconds when a provider deadline is known. Abuse remains 422 and the per-user throttle remains 429.
