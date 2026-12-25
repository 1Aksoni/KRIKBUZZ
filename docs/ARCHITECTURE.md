# Delivery and recovery

See the [system architecture](../ARCHITECTURE.md) for the data model and trade-offs.

```mermaid
flowchart LR
Browser <--> Express
Express <--> MongoDB
Express <--> Redis
Express --> Gemini
```

## One delivery
```mermaid
sequenceDiagram
  participant A as Writer
  participant M as MongoDB
  participant R as Redis
  participant H as API socket hub
  participant F as Fan
  A->>M: Commit score, delivery and any settlement
  A->>R: Publish ball
  R->>H: Deliver committed payload
  opt Initial replay or gap
    H->>M: Read pages after cursor, sharing concurrent reads
  end
  H->>F: Send ordered deliveries
  A->>A: Validate asynchronous AI output
  A->>M: Save commentary by seq
  A->>R: Publish commentary
  R->>H: Notify
  H->>F: Patch matching delivery
```
The AI task runs independently of socket reads. See WALKTHROUGH.md for failure paths.

## Durable enrichment
apps/api/jobs.ts reads persisted deliveries independently of the simulator. The pending flag commits with the delivery. Eligible work includes expired claims and retries whose deadlines passed. Mongo conditional updates fence each response by lease token. Redis limits batch starts across writers. By default twelve oldest and up to twelve newest records share a call during recovery. A Redis TTL shares Gemini cooldowns across processes and restarts. AI picks verified details by index. The worker writes completion before publishing. Missed notifications can be recovered from stored history. Inference can repeat after a crash, but stale results cannot overwrite a newer claim.

## Boundaries
The writer stores an innings summary job on the closing ball. It runs outside score transactions. The client reads completed highlights and refreshes on a summaries notification. Optional Web Push goes to opt-in browser subscriptions only. The service worker caches an offline page and reads a saved public snapshot. The live deployment serves the client on Vercel and connects directly to Render over HTTPS and WSS. [Caddy](DEPLOYMENT.md) is an alternative for self-hosting.

### Provider attribution
apps/api/jobs.ts stores the source on completion and publishes it with seq. apps/web/live.ts buffers both text and source when an update beats its delivery. A history replay uses the same fields. apps/web/main.tsx labels only Gemini results as AI. The worker validates provider-selected detail indices and renders them against the corresponding delivery. The model cannot substitute another ball’s score.

### Hosting boundaries
Caddy can serve the frontend and forward API requests and WebSocket upgrades to one writer. For separate hosts, apps/web/vite.config.ts validates the static API origin and apps/web/live.ts derives the socket scheme. apps/api/origin.ts and hub.ts enforce the exact browser origin. /api/ready checks database client connectivity. Verify seq advancement separately because readiness also succeeds on subscriber-only nodes.
