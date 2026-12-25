// Read-only check using the same browser Origin on HTTP and WebSocket.
import assert from "node:assert/strict";
import WebSocket from "ws";
import { parseOrigin } from "../packages/shared/origin";

const api = parseOrigin("API", process.argv[2], true);
const origin = parseOrigin("Frontend", process.argv[3], true);
async function read(path: string) {
  const response = await fetch(api + "/api/" + path, {
    headers: { Origin: origin },
    signal: AbortSignal.timeout(90000),
    redirect: "error",
  });
  assert.equal(response.status, 200, path);
  assert.equal(
    response.headers.get("access-control-allow-origin"),
    origin,
    "Check PUBLIC_ORIGIN",
  );
  return response.json();
}
assert.equal((await read("ready")).status, "ready");
const [{ score }] = await read("matches");
assert.ok(Number.isSafeInteger(score.seq));
const ws = new WebSocket(
  api.replace(/^https:/, "wss:") + "/ws?matchId=demo&since=" + score.seq,
  { origin },
);
let last = score.seq;
const timer = setTimeout(() => {
  console.error(
    "No two consecutive deliveries within 20 seconds. Check the Render writer and Redis.",
  );
  process.exitCode = 1;
  ws.terminate();
}, 20000);
ws.on("message", (raw) => {
  const event = JSON.parse(raw.toString());
  if (event.type !== "ball") return;
  assert.equal(event.seq, last + 1);
  last = event.seq;
  if (last === score.seq + 2) ws.close();
});
ws.on("close", () => {
  clearTimeout(timer);
  assert.ok(last >= score.seq + 2, "WebSocket closed early");
  console.log(
    "Readiness, CORS and WSS passed. Sequence",
    score.seq,
    "to",
    last,
  );
});
