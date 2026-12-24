# Krikbuzz Live — Full-Stack Development Assignment

Act as a Senior Full-Stack Engineer, Software Architect, UI/UX Designer, QA Engineer, and technical mentor.

Build a production-minded, submission-ready application called **Krikbuzz Live — A Real-Time Cricket Match Centre with AI**.

I am a MERN developer with 2–3 years of experience. I have only three days to complete this assignment. I also need to understand the architecture, implementation, design decisions, and internal workings for a technical walkthrough.

Do not merely generate a plan or explain how to implement the application. Create the actual project files, implement the features, execute tests, and fix discovered issues.

## 1. Development principles

- Prioritize mandatory assignment requirements over bonus features.
- Use clean, maintainable, modular, strongly typed code.
- Avoid unnecessary abstractions and overengineering.
- Do not silently change the required API contracts.
- Implement features in logical phases.
- Run relevant tests after every phase.
- Continue autonomously between phases unless genuinely blocked.
- Do not stop after creating documentation or scaffolding.
- Do not claim a feature works unless it has been verified.
- Document assumptions, limitations, failed tests, and unresolved issues.
- Never hardcode credentials or expose API keys.
- Do not perform destructive operations or deploy paid infrastructure without approval.
- If an external credential is unavailable, continue implementing independent features and document the blocker.

## 2. Technology stack

Frontend:

- React
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui where useful
- TanStack Query
- Zustand where shared client state is needed

Backend:

- Node.js
- Express.js
- TypeScript
- MongoDB
- Mongoose
- Native WebSocket using the `ws` package
- Redis for distributed pub/sub and rate limiting
- JWT authentication
- bcrypt password hashing
- Zod input validation

AI:

- Configurable LLM provider abstraction
- Support at least one real provider such as Gemini or Groq
- Environment-based provider selection
- Timeouts and graceful failure handling
- Mock provider for automated testing only, clearly distinguished from real AI functionality

Testing and infrastructure:

- Vitest
- Supertest
- Playwright
- Docker Compose
- ESLint
- Prettier
- GitHub Actions

Prefer npm workspaces and a straightforward monorepo.

## 3. Project structure

Create a structure similar to:

```text
krikbuzz-live/
├── apps/
│   ├── web/
│   └── api/
├── packages/
│   └── shared/
├── docs/
├── tests/
├── AGENTS.md
├── README.md
├── PROGRESS.md
├── LEARNING_GUIDE.md
├── .env.example
├── docker-compose.yml
└── package.json
```

Adjust the internal structure when necessary, but document the reasoning.

## 4. Documentation

Before implementation, create concise, actionable documentation:

- AGENTS.md
- docs/REQUIREMENTS.md
- docs/ARCHITECTURE.md
- docs/DATABASE.md
- docs/API_CONTRACT.md
- docs/ROADMAP.md
- docs/TESTING.md
- docs/DESIGN.md
- docs/DECISIONS.md
- PROGRESS.md
- LEARNING_GUIDE.md

Include requirement traceability, architecture diagrams using Mermaid, database schemas, indexes, API contracts, WebSocket event contracts, acceptance criteria, and implementation phases.

Do not spend excessive time on documentation. Keep documentation synchronized with actual implementation.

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

## 7. UI design direction

Create a polished, professional sports match centre.

Avoid generic admin dashboard styling and childish visual elements.

Use:

- Dark navy and charcoal surfaces
- Green live indicators
- Strong scoreboard typography
- Clear visual hierarchy
- Subtle borders
- Accessible contrast
- Responsive layouts

Include:

- Match header
- Live scoreboard
- Current innings information
- Run rate and overs
- Recent ball indicators
- Ball-by-ball commentary feed
- Prediction panel
- Leaderboard
- Fan chat
- Ask the Match AI interface
- Authentication screens
- Connection status

On desktop, use a practical multi-column match centre layout.

On mobile, prioritize the scoreboard and provide accessible navigation between major features.

Use real backend data rather than hardcoded UI placeholders for completed features.

## 8. Additional requirements

### G1 — Distributed WebSocket broadcasting

- Implement Redis pub/sub.
- Support at least two API instances.
- Broadcast events to fans connected to either instance.
- Use a single authoritative simulator writer or safe distributed coordination.
- Test cross-instance event delivery.

### G2 — AI innings summary

Generate a grounded innings summary containing three meaningful highlights based on stored innings data.

Implement G1 and G2 after mandatory features are stable.

### Bonus features

Only implement these if the mandatory requirements and additional requirements are working:

- Wicket push notifications
- Offline PWA scorecard
- Voice-based Ask the Match

Do not sacrifice mandatory feature reliability for bonus features.

## 9. Testing requirements

Write and execute tests for:

Authentication:

- Signup and login
- Invalid credentials
- Duplicate email
- Protected routes
- Admin authorization
- Privilege escalation prevention

Cricket scoring:

- Dot balls
- Boundaries
- Wickets
- Wides
- No-balls
- Legal ball counting
- Over completion
- Run rate
- Match reset and restart recovery

WebSocket:

- Live delivery
- Sequence ordering
- Disconnection
- Missed event replay
- New live events during replay
- Duplicate prevention
- Sequence gaps
- Slow consumers
- Cross-instance Redis broadcasting

Predictions:

- Valid submissions
- Invalid buckets
- Duplicate submissions
- Late submissions
- Concurrent submissions
- Correct, adjacent and incorrect scoring
- Idempotent settlement
- Demo cycle isolation

Chat:

- Authentication
- Rate limiting
- Abusive message rejection
- Persistence
- Real-time delivery
- Moderation failure

AI:

- Grounded commentary
- Grounded question answering
- Unsupported questions
- Provider timeout
- Non-blocking ball feed

Frontend:

- Authentication flow
- Live scoreboard
- Predictions
- Chat
- Reconnection
- Mobile responsiveness
- Loading and error states

Create a WebSocket load-test script for at least 50 simultaneous clients.

Measure actual delivery latency and report the results. Do not invent performance numbers.

## 10. Implementation schedule

### Phase 1 — Foundation

- Inspect the existing repository.
- Create essential documentation.
- Initialize the monorepo.
- Configure TypeScript, linting and environment variables.
- Set up MongoDB and Redis development services.
- Implement health endpoint.
- Implement authentication and authorization.

### Phase 2 — Core live match

- Design database schemas and indexes.
- Implement cricket scoring engine.
- Implement match state persistence.
- Implement continuous demo simulator.
- Implement match APIs.
- Implement WebSocket hub.
- Implement ordered reconnection and replay.
- Test core live functionality.

### Phase 3 — Application features

- Implement predictions and leaderboard.
- Implement fan chat and moderation.
- Implement AI commentary.
- Implement grounded match Q&A.

### Phase 4 — Frontend

- Implement complete responsive React interface.
- Connect REST APIs.
- Connect WebSocket.
- Implement client state management.
- Implement loading and error states.
- Test real user workflows.

### Phase 5 — Reliability and delivery

- Implement Redis multi-instance broadcasting.
- Implement AI innings summary.
- Execute unit, integration and end-to-end tests.
- Execute 50-client WebSocket load tests.
- Fix discovered bugs.
- Verify mandatory requirements.
- Prepare deployment configuration.
- Complete README and technical walkthrough.

Proceed through these phases without waiting for approval between every phase.

## 11. Learning and knowledge transfer

I must understand the project, not just submit AI-generated code.

Maintain LEARNING_GUIDE.md throughout development.

For each completed module, document:

1. What was built?
2. Why was it needed?
3. How does it work internally?
4. What files should I read first?
5. What is the end-to-end execution flow?
6. Why was this approach selected?
7. What alternatives were considered?
8. What edge cases are handled?
9. What tests verify it?
10. What interview questions can be asked?
11. What limitations remain?

Use simple English and practical examples.

Include important code references and actual file paths.

Avoid generic explanations disconnected from the implemented code.

## 12. Progress tracking

Maintain PROGRESS.md with:

- Current implementation phase
- Completed features
- Features in progress
- Pending features
- Tests executed
- Test results
- Known bugs
- Blockers
- Required external credentials
- Next recommended actions

Track each mandatory requirement individually.

Update this file after every meaningful implementation milestone.

## 13. Technical walkthrough preparation

Create docs/WALKTHROUGH.md explaining:

- Overall system architecture
- REST vs WebSocket responsibilities
- Ball generation and scoring
- Persistence before broadcasting
- Missed ball recovery
- Event replay and buffering
- Race condition prevention
- Prediction locking and settlement
- Chat moderation and rate limiting
- AI grounding and hallucination prevention
- Redis pub/sub
- What breaks first at 100,000 concurrent fans
- How the system could scale further

Distinguish implemented capabilities from hypothetical future improvements.

## 14. Definition of done

The application is complete only when:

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

## 15. Start immediately

Inspect the repository and available environment.

Create the documentation and implementation roadmap, then immediately begin implementation.

Do not return only a proposed plan.

Work autonomously through the phases, prioritizing a working end-to-end application over unnecessary complexity.

If time or execution limits prevent completion, leave the repository in a runnable state and update PROGRESS.md with exact remaining tasks.

Begin now.
