import WebSocket from "ws";
import { setTimeout as wait } from "node:timers/promises";
const targets = (
  process.env.LOAD_URL || "http://127.0.0.1:4000,http://127.0.0.1:4001"
)
  .split(",")
  .map((url) => new URL(url).origin);
async function snapshot() {
  const r = await fetch(targets[0] + "/api/matches");
  if (!r.ok) throw Error("Match unavailable");
  return Number((await r.json())[0].score.seq);
}
// Report clock uncertainty without subtracting it from the acceptance metric.
const probes = [];
for (let i = 0; i < 3; i++) {
  const sent = Date.now();
  const res = await fetch(targets[0] + "/api/ready");
  const received = Date.now();
  await res.text();
  const server = Number(res.headers.get("X-Server-Time"));
  if (server)
    probes.push({
      rttMs: received - sent,
      serverMinusClientMs: server - (sent + received) / 2,
    });
}
const clock = probes.sort((a, b) => a.rttMs - b.rttMs)[0];
const writes = new Map<number, number>();
const start = await snapshot();
const times: number[] = [];
let duplicates = 0,
  gaps = 0,
  replayed = 0;
const deadline = setTimeout(() => {
  console.error({ samples: times.length, gaps, duplicates, replayed });
  process.exit(1);
}, 50000);
function round(since: number, through: number, replayEnd = 0) {
  return Promise.all(
    Array.from(
      { length: 50 },
      (_, i) =>
        new Promise<void>((resolve, reject) => {
          const root = targets[i % targets.length];
          let seq = since;
          const ws = new WebSocket(
            root.replace(/^http/, "ws") + "/ws?matchId=demo&since=" + since,
            { origin: process.env.LOAD_ORIGIN || root },
          );
          ws.on("error", reject);
          ws.on("close", () => {
            if (seq !== through) reject(Error("Early disconnect at " + seq));
          });
          ws.on("message", (raw) => {
            const b = JSON.parse(raw.toString());
            if (b.type !== "ball") return;
            if (b.seq <= seq) {
              duplicates++;
              return;
            }
            if (b.seq !== seq + 1) {
              gaps++;
              return reject(Error("Sequence gap at " + seq));
            }
            seq = b.seq;
            if (replayEnd && seq <= replayEnd) replayed++;
            if (!replayEnd && seq > since + 1) {
              times.push(Date.now() - b.time);
              if (b.committedAt) writes.set(seq, b.committedAt - b.time);
            }
            if (seq === through) {
              ws.close();
              resolve();
            }
          });
        }),
    ),
  );
}
const cursor = start + 6;
await round(start, cursor);
while ((await snapshot()) < cursor + 2) await wait(400);
await round(cursor, cursor + 3, cursor + 2);
clearTimeout(deadline);
times.sort((a, b) => a - b);
console.log({
  clock,
  writeMs: [...writes.values()],
  clients: 50,
  targets: targets.length,
  samples: times.length,
  p50: times[125],
  p95: times[237],
  max: times.at(-1),
  gaps,
  duplicates,
  replayed,
});
if (
  duplicates ||
  gaps ||
  replayed !== 100 ||
  times.length !== 250 ||
  times[0] < 0 ||
  times[249] >= 1000
)
  process.exitCode = 1;
