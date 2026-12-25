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
  type Wake = (seq?: number, message?: string) => void;
  const clients = new Map<WebSocket, Wake>();
  // Readers at the same cursor can share a query, never a mutable cursor.
  const history = (since: number) =>
    Balls.find({ seq: { $gt: since } })
      .sort({ seq: 1 })
      .limit(100)
      .lean()
      .exec();
  const reads = new Map<number, ReturnType<typeof history>>();
  function replay(since: number) {
    const pending = reads.get(since);
    if (pending) return pending;
    const query = history(since).finally(() => {
      if (reads.get(since) === query) reads.delete(since);
    });
    reads.set(since, query);
    return query;
  }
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
    // New subscribers must not join a snapshot started before this publish.
    if (event.type === "ball" || event.type === "commentary") reads.clear();
    for (const [ws, wake] of clients)
      if (event.type === "ball") wake(event.seq, event.score ? msg : undefined);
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
    // Redis gets the complete ball only after commit. A cursor in replay
    // coalesces wakeups into one more read, avoiding unbounded event queues.
    const wake: Wake = (seq, message) => {
      if (seq !== undefined && seq <= cursor) return;
      if (!running && message && seq === cursor + 1) {
        if (send(ws, message)) cursor = seq;
        return;
      }
      void drain();
    };
    async function drain() {
      dirty = true;
      if (running) return;
      running = true;
      try {
        while (dirty && ws.readyState === 1) {
          dirty = false;
          const batch = await replay(cursor);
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
    clients.set(ws, wake);
    ws.on("error", () => ws.terminate());
    ws.on("close", () => {
      clients.delete(ws);
      pending.delete(ws);
    });
    ws.on("pong", () => pending.delete(ws));
    void drain();
  });
  // Repair even a missed final publish, with one indexed check per hub.
  let checking = false;
  async function reconcile() {
    if (checking || !clients.size) return;
    checking = true;
    try {
      const latest = await Balls.findOne()
        .sort({ seq: -1 })
        .select("seq")
        .lean();
      if (latest) for (const wake of clients.values()) wake(latest.seq);
    } catch {
      console.warn("Socket reconciliation unavailable");
    } finally {
      checking = false;
    }
  }
  const timer = setInterval(() => {
    void reconcile();
    for (const ws of clients.keys()) {
      if (pending.has(ws)) ws.terminate();
      else {
        pending.add(ws);
        ws.ping();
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
