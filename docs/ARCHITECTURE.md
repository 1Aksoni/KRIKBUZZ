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
