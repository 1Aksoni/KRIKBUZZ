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
  R->>H: Wake subscribers
  H->>M: Read after each cursor
  H->>F: Send ordered deliveries
  A->>A: Validate asynchronous AI output
  A->>M: Save commentary by seq
  A->>R: Publish commentary
  R->>H: Notify
  H->>F: Patch matching delivery
```
The AI task runs independently of socket reads. See WALKTHROUGH.md for failure paths.

## Durable enrichment
apps/api/jobs.ts reads persisted deliveries independently of the simulator. The pending flag commits with the delivery. Eligible work includes expired claims and retries whose deadlines passed. Mongo conditional updates fence each response by lease token. Redis limits batch starts across writers. Six oldest and up to six newest records share a call. AI picks verified details by index. The worker writes completion before publishing. Missed notifications can be recovered from stored history. Inference can repeat after a crash, but stale results cannot overwrite a newer claim.

## Boundaries
The writer stores an innings summary job on the closing ball. It runs outside score transactions. The client reads completed highlights and refreshes on a summaries notification. Optional Web Push goes to opt-in browser subscriptions only. The service worker caches an offline page and reads a saved public snapshot. Caddy fronts both HTTP and WSS. See DEPLOYMENT.md for the host layout.
