import { notifyWicket } from "./alerts";
import mongoose from "mongoose";
import { z } from "zod";
import type { ErrorRequestHandler } from "express";
import { app, auth } from "./auth";
import {
  Balls,
  Chat,
  Picks,
  State,
  publish,
  redis,
  state,
  tick,
} from "./store";
import { batchSize, cooldown, moderationModel } from "./quota";
import { askModel, report } from "./ai";
import { buckets, predictionTargets } from "../../packages/shared";
const base = "/api/matches/demo";
export async function advance() {
  const choices = [
    "0",
    "0",
    "0",
    "1",
    "1",
    "1",
    "2",
    "2",
    "3",
    "4",
    "4",
    "6",
    "Wd",
    "Nb",
    "W",
  ] as const;
  const ball = await tick(choices[Math.floor(Math.random() * choices.length)]);
  if (ball) {
    await publish({ ...ball, committedAt: Date.now() });
    void notifyWicket(ball).catch(() => console.warn("Alerts unavailable"));
    if (ball.complete)
      await publish({ type: "leaderboard", rows: await board() });
  }
  return ball;
}
async function board() {
  return Picks.aggregate([
    { $match: { points: { $ne: null } } },
    {
      $group: {
        _id: "$user",
        name: { $first: "$name" },
        points: { $sum: "$points" },
      },
    },
    { $sort: { points: -1, _id: 1 } },
    { $limit: 20 },
  ]);
}
app.get("/api/ready", (_, res) => {
  const ready =
    mongoose.connection.readyState === 1 && redis.status === "ready";
  res
    .set("Cache-Control", "no-store")
    .set("X-Gemini-Cooldown-Ms", String(cooldown()))
    .set("X-Moderation-Cooldown-Ms", String(cooldown(moderationModel())))
    .set("X-Commentary-Batch-Size", String(batchSize))
    .set("X-Server-Time", String(Date.now()))
    .status(ready ? 200 : 503)
    .json({ status: ready ? "ready" : "starting" });
});
app.get("/api/matches", async (_, res) =>
  res.json([{ id: "demo", score: (await state()).score }]),
);
app.get(base + "/balls", async (req, res) =>
  res.json({
    balls: await Balls.find({
      seq: {
        $gt: z.coerce
          .number()
          .int()
          .nonnegative()
          .parse(req.query.since ?? 0),
      },
    }).sort({ seq: 1 }),
  }),
);
app.get(base + "/leaderboard", async (_, res) => res.json(await board()));
app.post(base + "/simulate", auth, async (_, res) => {
  if (!res.locals.user.admin) return res.sendStatus(403);
  res.json({ ball: (await advance()) ?? null });
});
app.get(base + "/predictions", auth, async (_, res) => {
  const cycle = (await state()).score.cycle;
  res.set("Cache-Control", "no-store").json({
    picks: await Picks.find(
      { user: res.locals.user.id, cycle: { $gte: cycle } },
      "cycle innings over bucket -_id",
    ).lean(),
  });
});
app.post(base + "/predictions", auth, async (req, res) => {
  const data = z
    .object({
      innings: z.int(),
      over: z.int(),
      bucket: z.enum(buckets),
      cycle: z.int().optional(),
    })
    .parse(req.body);
  const { id: user, name } = res.locals.user;
  const saved = await mongoose.connection.transaction(async (session) => {
    const doc = await State.findOneAndUpdate(
      { key: "demo" },
      { $inc: { revision: 1 } },
      { session, returnDocument: "after" },
    ).orFail();
    const target = predictionTargets(doc.score).find(
      (t) =>
        t.innings === data.innings &&
        t.over === data.over &&
        (data.cycle === undefined || t.cycle === data.cycle),
    );
    if (!target) return false;
    await new Picks({ ...target, bucket: data.bucket, user, name }).save({
      session,
    });
    return true;
  });
  if (!saved) return res.status(409).json({ error: "Over locked" });
  res.json({ accepted: true });
});
app.get(base + "/chat", async (_, res) =>
  res.json((await Chat.find().sort({ _id: -1 }).limit(50)).reverse()),
);
app.post(base + "/chat", auth, async (req, res) => {
  const text = z.string().trim().min(1).max(300).parse(req.body?.text);
  const { id, name } = res.locals.user;
  const ok = await redis.eval(
    `local t=redis.call('TIME')
local now=t[1]*1000000+t[2]
redis.call('ZREMRANGEBYSCORE',KEYS[1],0,now-10000000)
if redis.call('ZCARD',KEYS[1])>=5 then return 0 end
redis.call('ZADD',KEYS[1],now,ARGV[1])
redis.call('EXPIRE',KEYS[1],10)
return 1`,
    1,
    "chat:" + id,
    crypto.randomUUID(),
  );
  if (!ok) return res.status(429).json({ error: "Slow down" });
  const result = await askModel(
    "Moderate abuse, threats and hate. Respond only ALLOW or BLOCK.",
    text,
  ).catch(() => null);
  if (result === "BLOCK")
    return res.status(422).json({ error: "Message rejected" });
  if (result !== "ALLOW") {
    const ms = cooldown(moderationModel());
    if (ms) res.set("Retry-After", String(Math.ceil(ms / 1000)));
    const wait =
      ms >= 3600000
        ? "in about " + Math.ceil(ms / 3600000) + " hours"
        : ms >= 60000
          ? "in about " + Math.ceil(ms / 60000) + " min"
          : "shortly";
    return res.status(503).json({
      error:
        "Message not sent. Chat moderation is temporarily unavailable. Try again " +
        wait +
        ".",
    });
  }
  const message = await Chat.create({ text, name });
  await publish({ type: "chat", message });
  res.json(message);
});
app.get(base + "/summaries", async (req, res) => {
  const cycle = z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .parse(req.query.cycle);
  const summaries = await Balls.find({
    "score.ended": true,
    highlights: { $exists: true },
    ...(cycle ? { "score.cycle": cycle } : {}),
  })
    .sort({ seq: -1 })
    .limit(6)
    .select("seq score.cycle score.innings highlights")
    .lean();
  res.json({
    summaries: summaries.map(({ seq, score, highlights }) => ({
      seq,
      cycle: score.cycle,
      innings: score.innings,
      highlights,
    })),
  });
});
for (const path of ["ask", "summary"])
  app.post(base + "/" + path, auth, async (req, res) => {
    const { cycle, innings } = (await state()).score;
    res.json({
      answer: await report(
        cycle,
        innings,
        path === "ask"
          ? z.string().trim().min(1).max(200).parse(req.body?.question)
          : undefined,
      ),
    });
  });
const errors: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  const code =
    err.code === 11000
      ? 409
      : err instanceof z.ZodError || err.status === 400
        ? 400
        : 503;
  res.status(code).json({
    error:
      code === 409
        ? "Already registered or predicted"
        : code === 400
          ? "Invalid input"
          : "Service unavailable",
  });
};
app.use(errors);
export { app };
