import mongoose from "mongoose";
import { setTimeout as wait } from "node:timers/promises";
import { delivery, initial, type Outcome } from "../packages/shared";
import { Balls, connect, redis } from "../apps/api/store";
import { hydrate, processBatch } from "../apps/api/jobs";

if (
  process.env.AI_PROVIDER !== "gemini" ||
  !process.env.GEMINI_API_KEY ||
  !/^mongodb:\/\/127\.0\.0\.1:\d+\/krik\?replicaSet=testset$/.test(
    process.env.MONGO ?? "",
  )
)
  throw Error("Requires isolated Gemini runner");
try {
  await connect();
  if (await Balls.exists({})) throw Error("Requires empty test database");
  let score = initial();
  const pattern: Outcome[] = [
    "1",
    "4",
    "6",
    "0",
    "2",
    "Wd",
    "Nb",
    "3",
    "1",
    "0",
  ];
  const rows = Array.from({ length: 100 }, (_, i) => {
    const ball = delivery(score, i % 10 === 9 ? "W" : pattern[i % 10]);
    score = ball.score;
    return ball;
  });
  await Balls.insertMany(rows);
  await hydrate();
  const deadline = Date.now() + 180000;
  while (Date.now() < deadline) {
    await processBatch();
    const done = await Balls.countDocuments({
      commentarySource: "gemini",
      commentaryStatus: "complete",
    });
    if (done === 100) break;
    await wait(1000);
  }
} finally {
  redis.disconnect();
  await mongoose.disconnect();
}
