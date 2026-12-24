import WebSocket from "ws";
const [{ score }] = await (
  await fetch("http://127.0.0.1:4000/api/matches")
).json();
const times: number[] = [];
const timeout = setTimeout(() => {
  throw Error("Missing deliveries");
}, 30000);
await Promise.all(
  Array.from(
    { length: 50 },
    (_, i) =>
      new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(
          "ws://127.0.0.1:" +
            (4000 + (i % 2)) +
            "/ws?matchId=demo&since=" +
            score.seq,
        );
        let seq = score.seq;
        ws.on("error", reject);
        ws.on("message", (data) => {
          const b = JSON.parse(data.toString());
          if (b.type !== "ball") return;
          if (b.seq !== ++seq) return reject(Error("gap"));
          if (seq > score.seq + 1) times.push(Date.now() - b.time);
          if (seq === score.seq + 6) {
            ws.close();
            resolve();
          }
        });
      }),
  ),
);
clearTimeout(timeout);
times.sort((a, b) => a - b);
console.log({
  samples: times.length,
  p50: times[125],
  p95: times[237],
  max: times.at(-1),
});
if (times[249] >= 1000) process.exitCode = 1;
