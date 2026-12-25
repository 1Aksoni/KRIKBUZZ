import { allowedOrigin } from "./origin";
import mongoose from "mongoose";
import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "node:http";
import { Balls, redis } from "./store";
export const slow = (bytes: number) => bytes > 512 * 1024;
export async function hub(server: Server) {
  const wss = new WebSocketServer({
    server,
    path: "/ws",
    maxPayload: 1024,
    verifyClient: ({ req }: { req: import("node:http").IncomingMessage }) =>
      allowedOrigin(req.headers.origin),
  });
  const sub = redis.duplicate();
  const clients = new Map<WebSocket, () => void>();
  const pending = new Set<WebSocket>();
  function send(ws: WebSocket, data: string) {
    if (ws.readyState !== 1) return false;
    if (slow(ws.bufferedAmount)) {
      ws.terminate();
      return false;
    }
    ws.send(data);
    return true;
  }
  sub.on("message", (_, msg) => {
    const event = JSON.parse(msg);
    for (const [ws, wake] of clients)
      if (event.type === "ball") wake();
      else send(ws, msg);
  });
  await sub.subscribe("krik:" + mongoose.connection.name);
  wss.on("connection", (ws, req) => {
    const q = new URL(req.url!, "http://localhost").searchParams;
    let cursor = Number(q.get("since") || 0);
    if (
      q.get("matchId") !== "demo" ||
      !Number.isSafeInteger(cursor) ||
      cursor < 0
    )
      return ws.close(1008);
    let running = false,
      dirty = false;
    async function drain() {
      dirty = true;
      if (running) return;
      running = true;
      try {
        while (dirty && ws.readyState === 1) {
          dirty = false;
          const batch = await Balls.find({ seq: { $gt: cursor } })
            .sort({ seq: 1 })
            .limit(100)
            .lean();
          for (const b of batch) {
            if (b.seq !== cursor + 1) return ws.terminate();
            if (!send(ws, JSON.stringify(b))) return;
            cursor = b.seq;
          }
          if (batch.length === 100) dirty = true;
        }
      } catch {
        ws.terminate();
      } finally {
        running = false;
      }
    }
    clients.set(ws, drain);
    ws.on("error", () => ws.terminate());
    ws.on("close", () => {
      clients.delete(ws);
      pending.delete(ws);
    });
    ws.on("pong", () => pending.delete(ws));
    void drain();
  });
  const timer = setInterval(() => {
    for (const [ws, wake] of clients) {
      if (pending.has(ws)) ws.terminate();
      else {
        pending.add(ws);
        ws.ping();
        wake();
      }
    }
  }, 15000);
  return () => {
    clearInterval(timer);
    for (const ws of clients.keys()) ws.terminate();
    wss.close();
    sub.disconnect();
  };
}
