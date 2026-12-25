# Krikbuzz Live architecture

The React client follows a single simulated match, `demo`. An Express process advances the score, persists every delivery and publishes committed changes. Additional API processes can serve requests and sockets with `WRITER=off`.

## System diagram

```mermaid
flowchart LR
    Web["Browser · React on Vercel"]
    subgraph Render
        API["Express API"]
        Writer["Simulator"]
        Hub["WebSocket hub"]
        Jobs["Commentary and recap worker"]
    end
    DB[("MongoDB Atlas")]
    KV[("Render Key Value")]
    AI["Gemini"]
    Web -->|HTTPS| API
    API <-->|Accounts, picks, chat and snapshots| DB
    API -->|Moderation and match questions| AI
    API -->|Rate limits and notifications| KV
    Writer -->|Atomic match update| DB
    Writer -->|Publish after commit| KV
    KV -->|Events| Hub
    DB -->|Replay after cursor| Hub
    Hub -->|WSS| Web
    Jobs <-->|Claim and complete jobs| DB
    Jobs -->|Validated selections| AI
    Jobs -->|Commentary and summary events| KV
```

The browser gets the current score over HTTP and opens a socket with its last sequence number. The hub forwards consecutive Redis events immediately. On reconnect or a gap, it reads the missing suffix from MongoDB in pages of up to 100 deliveries. A shared heartbeat check catches a final missed publication even when no later ball arrives.

## Data model

| Collection | Stored data | Consistency rule |
|---|---|---|
| User | Email, display name, bcrypt hash and role flag | Unique normalized email. Signup cannot grant admin privileges. |
| State | Match key, current scorecard, next deadline and revision | One state document per match. Prediction checks and scoring contend on that document. |
| Ball | Sequence, delivery facts, participants, score snapshot and commentary status | Unique sequence across innings and cycles. Closing balls also hold the innings recap. |
| Pick | User, cycle, innings, over, bucket and points | One pick per user and target over. Settlement updates only unscored picks. |
| Chat | Fan name and approved message | Moderation precedes persistence. Publication follows insertion. |
| Alert | User and browser push subscription | One active endpoint per account. |

The [scoring transaction](apps/api/store.ts) updates state, inserts the delivery and settles eligible picks in a MongoDB 8 bulk write. The leaderboard aggregates points across cycles. Redis stores transient notifications, rolling chat limits and provider deadlines. [Storage details](docs/DATABASE.md) cover indexes and job recovery.

## Design trade-offs

| Decision | Benefit | Cost or limitation |
|---|---|---|
| Persist before broadcasting | A reconnect can recover every committed delivery. | Database round trips are part of live latency. A crash before publication delays delivery until replay. |
| Store a scorecard on every ball | A replay includes the exact player state for that point in time. | Match history grows continuously and repeats player data. |
| Use Redis for live updates and MongoDB for replay | Caught-up fans need no database read per delivery. | Many clients reconnecting at different cursors can still cause a burst of reads. |
| Batch commentary asynchronously | The simulator continues while Gemini is busy. | Larger batches and provider cooldowns delay commentary. |
| Compute answers before asking Gemini for wording | Player totals and rates remain verifiable. | Questions outside the supported patterns may be declined. |
| Require explicit chat approval | Unmoderated messages never enter the room. | If the moderation model is unavailable, sending pauses and the browser retains the draft. |

## Failure handling and deployment

Commentary workers claim jobs with expiring leases. A replaced worker cannot overwrite the current owner's result. The browser shows a score line until a verified commentary update arrives. Commentary and moderation default to different models, each with a shared cooldown across API instances.

Readiness checks MongoDB and Redis connectivity. To confirm that the writer is active, check for increasing sequence numbers too. The [deployment guide](docs/RENDER.md) covers the exact browser origin and server-only credentials.

[Delivery sequence diagram](docs/ARCHITECTURE.md) · [Reconnect example](docs/WALKTHROUGH.md) · [HTTP and socket contracts](docs/API_CONTRACT.md) · [Measured performance](FINAL_AUDIT.md)
