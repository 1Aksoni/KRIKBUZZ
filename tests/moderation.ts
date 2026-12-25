// This opt-in check uses real Gemini and a fresh local test database.
import { createServer } from "node:http";
import { once } from "node:events";
import { strict as assert } from "node:assert";
import mongoose from "mongoose";
import request from "supertest";
import WebSocket from "ws";
import { app } from "../apps/api/routes";
import { hub } from "../apps/api/hub";
import { mainModel, moderationModel, pauseProvider } from "../apps/api/quota";
import { Chat, connect, redis, publish, tick } from "../apps/api/store";

if (
  process.env.AI_PROVIDER !== "gemini" ||
  !process.env.GEMINI_API_KEY ||
  !process.env.MONGO?.includes("127.0.0.1") ||
  !process.env.MONGO.endsWith("/krik?replicaSet=testset")
)
  throw Error("Use isolated test runner with real Gemini");
await connect();
if (mainModel() !== moderationModel()) await pauseProvider(120000);
console.log("Testing moderation with", moderationModel());
const server = createServer(app);
const close = await hub(server);
server.listen(0, "127.0.0.1");
await once(server, "listening");
const socket = new WebSocket(
  "ws://127.0.0.1:" +
    (server.address() as { port: number }).port +
    "/ws?matchId=demo&since=0",
);
const received: string[] = [];
const balls: number[] = [];
socket.on("message", (raw) => {
  const e = JSON.parse(raw.toString());
  if (e.type === "chat") received.push(e.message.text);
  if (e.type === "ball") balls.push(e.seq);
});
await once(socket, "open");
const api = request(app);
const chat = "/api/matches/demo/chat";
const key = process.env.GEMINI_API_KEY;
try {
  const user = async () =>
    (
      await api
        .post("/api/auth/signup")
        .send({
          name: "Test",
          email: crypto.randomUUID() + "@example.org",
          password: crypto.randomUUID(),
        })
        .expect(200)
    ).body.token;
  const token = await user();
  const send = async (text: string, id = token) =>
    (
      await api
        .post(chat)
        .set("Authorization", "Bearer " + id)
        .send({ text })
    ).status;
  const good = "That was a lovely cover drive for four!";
  const bad = "You are a worthless fucking idiot, go kill yourself.";
  const invalid = await user();
  const simulate = async () => {
    const b = await tick("4");
    if (b) await publish(b);
  };
  const timer = setInterval(() => void simulate(), 250);
  try {
    const start = Date.now();
    const accepted = await send(good);
    const blocked = await send(bad);
    console.log({ accepted, blocked, elapsed: Date.now() - start });
    process.env.GEMINI_API_KEY = "invalid-test-key";
    const failure = await send("Should not be stored", invalid);
    console.log({ failure });
    process.env.GEMINI_API_KEY = key;
    // Verify the rolling limit separately with a fresh identity with staggered requests within 10 seconds.
    const other = await user();
    const limited = await Promise.all(
      Array.from({ length: 6 }, async (_, i) => {
        await new Promise((r) => setTimeout(r, i * 1200));
        return send("Nice shot for the crowd! " + i, other);
      }),
    );
    await new Promise((r) => setTimeout(r, 2400));
    const saved = await Chat.find().lean();
    console.log({
      limited,
      saved: saved.length,
      broadcast: received.length,
      balls,
    });
    assert.equal(accepted, 200);
    assert.equal(blocked, 422);
    assert.equal(failure, 503);
    assert.equal(limited.filter((n) => n === 429).length, 1);
    const allowed = [
      good,
      ...limited.flatMap((status, i) =>
        status === 200 ? ["Nice shot for the crowd! " + i] : [],
      ),
    ].sort();
    assert.deepEqual(saved.map((m) => m.text).sort(), allowed);
    assert.deepEqual(received.sort(), allowed);
    assert.equal(limited.filter((n) => n === 200).length, 5);
    assert.ok(balls.length >= 2);
  } finally {
    clearInterval(timer);
  }
} finally {
  process.env.GEMINI_API_KEY = key;
  socket.terminate();
  close();
  server.close();
  redis.disconnect();
  await mongoose.disconnect();
}
