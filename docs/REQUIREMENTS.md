# Krikbuzz Live requirements

The demo simulates a two-innings T20 match between India and Australia. Visitors can follow the score without an account. Fans sign in to predict an over, ask questions or join the conversation.

## 1. Scope

- Serve a single match with ID `demo`, fictional players and repeating match cycles.
- Keep the delivery sequence increasing across innings, cycles and process restarts.
- Preserve the public HTTP and WebSocket contracts in section 5. See [API details](API_CONTRACT.md) for optional fields and additional routes.
- Keep credentials on the server. Use the mock provider only in automated tests.

## 2. Technology

| Layer | Components |
|---|---|
| Browser | React, TypeScript, Vite, Tailwind CSS, TanStack Query and Zustand |
| API | Node.js, Express, ws, Zod, bcrypt and JWT |
| Storage | MongoDB 8 replica set, Mongoose and Redis-compatible pub/sub |
| AI | Gemini with bounded requests, validated responses and retry deadlines |
| Tests | Vitest, Supertest and Playwright |

## 3. Project structure

The npm workspace contains the browser in `apps/web`, the API and simulator in `apps/api`, shared scoring rules in `packages/shared` and verification scripts in `tests`.

## 4. Engineering documentation

[Architecture](ARCHITECTURE.md) · [Database](DATABASE.md) · [Decisions](DECISIONS.md) · [Verification](../FINAL_AUDIT.md) · [Deployment](RENDER.md)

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

### M1 — Authentication and authorization

- Secure signup and login.
- Hash passwords using bcrypt.
- Implement fan and admin roles.
- Enforce authorization on the backend.
- Public signup must not allow privilege escalation.
- Never expose password hashes.
- Provide a secure, documented admin seed mechanism.

### M2 — Live cricket match

- Create an always-live demo match with ID `demo`.
- Generate at least one delivery every three seconds.
- Automatically loop the demo match forever.
- Persist every delivery.
- Assign strictly increasing sequence numbers.
- Do not reset sequence numbers when the demo match loops.
- Correctly calculate runs, wickets, overs and run rate.
- Count only legal deliveries toward over completion.
- Handle wides and no-balls correctly.
- Persist authoritative match state and ball events consistently.
- Recover match state after server restart.
- Prevent multiple simulator instances from generating conflicting deliveries.

Use a two-second simulation interval as the initial default.

### M3 — Real-time communication

- Broadcast every persisted ball to connected match subscribers.
- Deliver live updates within one second under the assignment's 50-client test.
- Persist before broadcasting.
- Do not wait for AI commentary before broadcasting.
- Maintain the client's last successfully processed sequence number.
- Support reconnecting with `since=<seq>`.
- Replay missed balls in ascending order.
- Buffer new live events during replay.
- Prevent race conditions between subscription and replay.
- Deduplicate overlapping replay and live events.
- Detect sequence gaps.
- Implement heartbeat and stale connection cleanup.
- Ensure bounded buffering and handle slow consumers.

Do not assume WebSocket automatically provides reconnection or missed-event recovery.

### M4 — Predictions and leaderboard

- Allow authenticated fans to predict runs in the next over.
- Accept only the three required prediction buckets.
- Allow one prediction per fan per over.
- Lock predictions when the target over starts.
- Enforce locking on the backend.
- Prevent concurrent requests from bypassing locking or uniqueness.
- Award 10 points for a correct bucket.
- Award 3 points for an adjacent bucket.
- Award 0 points otherwise.
- Settle predictions after the over completes.
- Make settlement idempotent.
- Update and broadcast leaderboard changes.
- Handle repeated demo match cycles without prediction collisions.

### M5 — Fan chat

- Require authentication.
- Validate message content.
- Limit each user to five messages per ten seconds.
- Moderate messages using the configured LLM provider.
- Reject abusive messages with HTTP 422.
- Persist approved messages before broadcasting.
- Broadcast approved messages to connected match subscribers.
- Handle moderation provider failures safely.
- Prevent unsafe HTML rendering.

### M6 — AI features

Ball commentary:

- Generate one line of AI commentary per ball.
- Ground commentary exclusively in available ball and match data.
- Never block the live ball feed while generating commentary.
- Persist commentary associated with the correct ball.
- Broadcast commentary asynchronously.
- Handle provider timeouts and failures gracefully.
- Use bounded concurrency and avoid unbounded AI job accumulation.

Ask the match:

- Answer questions using stored match data only.
- Compute numerical statistics deterministically using database queries or application logic.
- Supply verified facts to the LLM.
- Never allow the LLM to invent match statistics.
- Refuse questions that cannot be answered using available data.
- Protect against prompt injection.
- Do not allow the LLM to execute arbitrary database queries.

### M7 — User experience

- Mobile-first responsive interface.
- Loading, empty, and error states.
- Accessible keyboard navigation.
- Screen-reader-friendly labels.
- Visible connection and reconnection status.
- Clear prediction locking status.
- Graceful AI failure states.
- No horizontal overflow on mobile screens.

## 7. Match centre layout

The scoreboard shows the batting side, total, wickets, overs, run rate, chase target and recent deliveries. The page also provides the scorecard, ball feed, prediction form, leaderboard, chat, match questions, authentication and connection status.

Desktop uses a multi-column layout. Mobile puts the score first and provides links to each section. The design uses dark surfaces, contrasting text and a green live indicator. Connection state must be readable without relying on colour.

## 8. Additional requirements

### G1 — Distributed WebSocket broadcasting

- Implement Redis pub/sub.
- Support at least two API instances.
- Broadcast events to fans connected to either instance.
- Use a single authoritative simulator writer or safe distributed coordination.
- Test cross-instance event delivery.

### G2 — AI innings summary

Generate a grounded innings summary containing three meaningful highlights based on stored innings data.

### Optional browser features

- Wicket push notifications
- Offline PWA scorecard
- Voice input for match questions

## 9. Verification

Run the [test suites](TESTING.md) against isolated services. Cover the following areas.

Authentication

- Signup and login
- Invalid credentials
- Duplicate email
- Protected routes
- Admin authorization
- Privilege escalation prevention

Cricket scoring

- Dot balls
- Boundaries
- Wickets
- Wides
- No-balls
- Legal ball counting
- Over completion
- Run rate
- Match reset and restart recovery

WebSocket

- Live delivery
- Sequence ordering
- Disconnection
- Missed event replay
- New live events during replay
- Duplicate prevention
- Sequence gaps
- Slow consumers
- Cross-instance Redis broadcasting

Predictions

- Valid submissions
- Invalid buckets
- Duplicate submissions
- Late submissions
- Concurrent submissions
- Correct, adjacent and incorrect scoring
- Idempotent settlement
- Demo cycle isolation

Chat

- Authentication
- Rate limiting
- Abusive message rejection
- Persistence
- Real-time delivery
- Moderation failure

AI

- Grounded commentary
- Grounded question answering
- Unsupported questions
- Provider timeout
- Non-blocking ball feed

Frontend

- Authentication flow
- Live scoreboard
- Predictions
- Chat
- Reconnection
- Mobile responsiveness
- Loading and error states

Measure delivery latency, ordering and replay using at least 50 concurrent clients. Record observed results and limitations in the [verification report](../FINAL_AUDIT.md).

## 10. Acceptance criteria

- Mandatory endpoints exist and preserve their contracts.
- The demo match runs continuously.
- Live scores update without manual refresh.
- Missed balls are recovered in order.
- Predictions and leaderboard work.
- Fan chat and moderation work.
- AI commentary and grounded Q&A work with a configured real provider.
- Mobile and desktop interfaces are usable.
- Setup instructions are reproducible.
- Tests have been executed and results documented.
- Remaining limitations are explicitly reported.
