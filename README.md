# Krikbuzz Live

[**Open the live demo**](https://krikbuzz-gamma.vercel.app/) · [Architecture](docs/ARCHITECTURE.md) · [API](docs/API_CONTRACT.md) · [Test results](FINAL_AUDIT.md)

Follow a simulated India–Australia T20 match, predict the next over and ask questions about individual players. The simulator targets one delivery every two seconds and starts a new match after the chase. The teams use fictional rosters.

![Desktop match centre showing Australia chasing 117, recent deliveries, over predictions and match questions](docs/images/desktop.png)

<details>
<summary>Mobile scoreboard and ball feed</summary>

<img src="docs/images/mobile.png" width="320" alt="Mobile scoreboard with section navigation and a chronological ball feed">
</details>

## Try the demo

1. Expand **Scorecard** to see individual runs, balls faced, fours and sixes. The score and delivery history are public.
2. Create a fan account and choose a run range under **Predict the over**. The first delivery locks the pick, including a wide or no-ball. An exact pick earns 10 points and an adjacent range earns 3.
3. Ask **Who has scored the most sixes?** or **What is the current run rate?** The server calculates the figures from stored deliveries. Gemini selects wording from verified alternatives.
4. Open **Fan chat** to discuss the match. Only messages approved by moderation appear in the feed.

A cold start can delay the first connection. The score remains available during AI outages. The feed distinguishes live score lines from completed AI commentary.

## How a ball reaches the browser

```mermaid
flowchart LR
    W["Simulator · Render"] -->|Commit score and delivery| DB[("MongoDB Atlas")]
    W -->|Publish after commit| R["Render Key Value"]
    R --> H["WebSocket hub"]
    DB -->|Replay missed deliveries| H
    H -->|WSS| B["React client · Vercel"]
    B -->|HTTPS| A["Express API"]
    A --> DB
    A -->|Moderation and questions| G["Gemini"]
```

Every delivery has a sequence number that continues across innings and matches. A connected browser receives the next ball directly. After a disconnect it requests only the missing sequence numbers. Commentary runs asynchronously and updates the matching ball later.

| Directory | Responsibility |
|---|---|
| [apps/web](apps/web) | React, TypeScript, Tailwind CSS, TanStack Query and Zustand |
| [apps/api](apps/api) | Express routes, JWT authentication, WebSockets, simulator and Gemini workers |
| [packages/shared](packages/shared) | Scoring, player attribution, prediction rules and shared types |
| [tests](tests) | Unit, integration, WebKit, provider and load checks |

## Run locally

Use Node.js 24, npm 11 and Docker Compose. Run these commands at the repository root.

```sh
npm ci
cp -n .env.example .env
openssl rand -hex 32
docker compose up -d --wait
```

Set `JWT_SECRET` in `.env` to the generated value on first setup. Keep existing secrets when restarting. The defaults connect to the local MongoDB 8 replica set and Redis. Add `GEMINI_API_KEY` for commentary, summaries and moderation. Without a key, score updates and predictions work, supported questions return calculated facts and chat submissions remain disabled.

Start the API and web client in separate terminals.

```sh
npm run api
```

```sh
npm run web
```

Open [localhost:5173](http://localhost:5173). The Vite proxy forwards API and WebSocket traffic to port 4000. Check [API readiness](http://localhost:4000/api/ready) if the page cannot connect.

## Verification

Install `redis-server` on your PATH for the disposable test environment. The first run downloads a MongoDB binary.

```sh
npx playwright install webkit
npm run lint
npm run verify
```

The [public load test](FINAL_AUDIT.md) connected **50 clients** and timed 250 deliveries per run. After optimization, median latency ranged from 626 to 631 ms. All three runs replayed 100 of 100 missed events with zero gaps or duplicates. Two runs met the one-second maximum. The first peaked at 1,324 ms.

See [test commands](docs/TESTING.md) for split hosting, provider tests and the measurement method.

## Deployment and operations

- [Vercel and Render setup](docs/RENDER.md) covers Atlas, Render Key Value and Gemini. Only `VITE_API_ORIGIN` belongs in the frontend build. Run a single always-on writer for continuous simulation.
- [Self-hosting](docs/DEPLOYMENT.md) covers a Linux service, Caddy, HTTPS and WebSocket upgrades.
- To seed an administrator, supply `ADMIN_EMAIL` and `ADMIN_PASSWORD` privately, run `npm run api -- --seed` and clear those variables. The command creates a new account and never promotes an existing user.

### Provider budget

At the default cadence and 12 balls per request, an always-on writer needs roughly 3,600 commentary requests per day before retries or other features. Set `COMMENTARY_BATCH_SIZE` from 6 to 48 to trade latency for fewer requests. At 48 the estimate falls to 900 per day. A growing backlog means available throughput is below demand.

Commentary and questions use `GEMINI_MODEL`. Chat uses `GEMINI_MODERATION_MODEL`. Each model respects its own cooldown, and project-wide limits may affect both. Check [Gemini limits](https://aistudio.google.com/rate-limit) and the [readiness headers](docs/API_CONTRACT.md). Real provider tests consume quota.

### Optional browser features

The production service worker saves a public scorecard for offline viewing. Voice input requires browser support and lets the fan review the transcript before submitting. Wicket alerts require permission and a VAPID key pair. Generate one with `npx web-push generate-vapid-keys` and set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` on the API. Device delivery is best effort.

[Requirements](docs/REQUIREMENTS.md) · [Delivery walkthrough](docs/WALKTHROUGH.md) · [Storage](docs/DATABASE.md) · [Design decisions](docs/DECISIONS.md)
