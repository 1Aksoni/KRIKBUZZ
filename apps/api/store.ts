import { readFileSync } from "node:fs";
import mongoose, { Schema, model } from "mongoose";
import { Redis } from "ioredis";
import {
  delivery,
  initial,
  points,
  type Ball,
  type Score,
  type Outcome,
} from "../../packages/shared";
const redisUrl = process.env.REDIS;
if (!redisUrl || !URL.canParse(redisUrl) || !/^rediss?:\/\//.test(redisUrl))
  throw Error("Set REDIS to the Redis connection URI");
const tls = redisUrl.startsWith("rediss://");
const caFile = process.env.REDIS_CA_FILE;
if (caFile && !tls)
  throw Error("REDIS_CA_FILE requires a rediss:// connection");
export const redis = new Redis(
  redisUrl,
  tls
    ? {
        tls: {
          servername: new URL(redisUrl).hostname,
          ...(caFile ? { ca: readFileSync(caFile) } : {}),
        },
      }
    : {},
);
redis.on("error", () =>
  console.error("Redis unavailable. Check endpoint, TLS and access settings."),
);
export const State = model<{
  key: string;
  score: Score;
  due: number;
  revision: number;
}>(
  "State",
  new Schema({
    key: { type: String, unique: true },
    score: Object,
    due: Number,
    revision: Number,
  }),
);
export type StoredBall = Ball & {
  commentaryStatus: "pending" | "processing" | "retry" | "complete";
  attempts: number;
  dueAt: number;
  lease?: string;
  commentaryAt?: number;
  summaryDue?: number;
  summaryLease?: string;
  highlights?: string[];
};
const schema = new Schema<StoredBall>({
  commentaryStatus: { type: String, default: "pending" },
  attempts: { type: Number, default: 0 },
  dueAt: { type: Number, default: 0 },
  lease: { type: String, select: false },
  commentaryAt: Number,
  summaryDue: Number,
  summaryLease: { type: String, select: false },
  highlights: { type: [String], default: undefined },
  seq: { type: Number, unique: true },
  score: Schema.Types.Mixed,
  outcome: String,
  batRuns: Number,
  extras: Number,
  players: Schema.Types.Mixed,
  type: String,
  total: Number,
  over: Number,
  complete: Boolean,
  time: Number,
  commentary: String,
  commentarySource: { type: String, enum: ["gemini", "mock"] },
});
schema.index({ summaryDue: 1 }, { sparse: true });
schema.index({ "score.ended": 1, seq: -1 });
schema.index({ commentaryStatus: 1, dueAt: 1, seq: 1 });
schema.index({ "score.cycle": 1, "score.innings": 1, seq: 1 });
export const Balls = model("Ball", schema);
const picks = new Schema({
  cycle: Number,
  innings: Number,
  over: Number,
  user: String,
  name: String,
  bucket: { type: String, required: true },
  points: Number,
});
picks.index({ cycle: 1, innings: 1, over: 1, user: 1 }, { unique: true });
export const Picks = model("Pick", picks);
export const Chat = model("Chat", new Schema({ name: String, text: String }));
export async function connect() {
  if (!process.env.MONGO)
    throw Error("Set MONGO to the database connection URI");
  await mongoose.connect(process.env.MONGO);
  await redis.ping();
  await Promise.all(mongoose.modelNames().map((k) => mongoose.model(k).init()));
  await State.updateOne(
    { key: "demo" },
    { $setOnInsert: { score: initial(), due: Date.now() + 2500, revision: 0 } },
    { upsert: true },
  );
}
export const state = () => State.findOne({ key: "demo" }).orFail();
export const publish = (data: object) =>
  redis.publish("krik:" + mongoose.connection.name, JSON.stringify(data));
export async function tick(outcome: Outcome) {
  return mongoose.connection.transaction(async (session) => {
    const doc = await state().session(session);
    if (doc.due > Date.now()) return;
    const ball = delivery(doc.score, outcome);
    doc.score = ball.score;
    doc.due = ball.time + 2000;
    await doc.save({ session });
    await new Balls({
      ...ball,
      summaryDue: ball.score.ended ? 0 : undefined,
    }).save({ session });
    await settle(ball, session);
    return ball;
  });
}

export async function settle(ball: Ball, session: mongoose.ClientSession) {
  if (ball.complete) {
    const { cycle, innings } = ball.score;
    const rows = await Picks.find({
      cycle,
      innings,
      over: ball.over,
      points: null,
    }).session(session);
    if (rows.length)
      await Picks.bulkWrite(
        rows.map((p) => ({
          updateOne: {
            filter: { _id: p._id, points: null },
            update: { $set: { points: points(ball.total, p.bucket) } },
          },
        })),
        { session },
      );
  }
}
