import "dotenv/config";
import mongoose from "mongoose";
import { Balls, redis } from "../apps/api/store";
try {
  await mongoose.connect(process.env.MONGO!);
  const first = Number(process.argv[2]);
  if (!Number.isSafeInteger(first) || first < 1)
    throw Error("Supply a positive starting seq.");
  const range = { seq: { $gte: first, $lt: first + 100 } };
  const rows = await Balls.find(range).sort({ seq: 1 }).lean();
  const latencies = rows
    .filter(
      (b) =>
        b.commentarySource === "gemini" &&
        b.commentaryStatus === "complete" &&
        b.commentaryAt &&
        b.commentary,
    )
    .map((b) => b.commentaryAt! - b.time)
    .sort((a, b) => a - b);
  const status = (value: string) =>
    rows.filter((b) => b.commentaryStatus === value).length;
  console.log({
    first,
    observed: rows.length,
    complete: status("complete"),
    verifiedGemini: latencies.length,
    otherOrUnverified: status("complete") - latencies.length,
    pending: status("pending") + status("processing"),
    failedAwaitingRetry: status("retry"),
    latencySample: latencies.length,
    median: latencies[Math.floor(latencies.length / 2)],
    p95: latencies[Math.ceil(latencies.length * 0.95) - 1],
    max: latencies.at(-1),
    retried: rows.filter((b) => b.attempts > 1).length,
  });
} finally {
  await mongoose.disconnect();
  redis.disconnect();
}
