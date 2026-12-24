import mongoose from "mongoose";
import { Balls, publish, redis } from "./store";
import { compose, cooldown } from "./ai";

// A lease is stored on the same document as the immutable delivery.
// A late provider response cannot overwrite a subsequent owner's result.
export async function hydrate() {
  const missing = { commentaryStatus: { $exists: false } };
  await Balls.updateMany(
    { ...missing, commentary: { $type: "string", $ne: "" } },
    { $set: { commentaryStatus: "complete", attempts: 0, dueAt: 0 } },
  );
  await Balls.updateMany(missing, {
    $set: { commentaryStatus: "pending", attempts: 0, dueAt: 0 },
  });
}
export async function processBatch(force = false) {
  if (cooldown()) return;
  const now = Date.now();
  const eligible = {
    commentaryStatus: { $in: ["pending", "processing", "retry"] as const },
    dueAt: { $lte: now },
  };
  // Split capacity between the oldest gaps and the current feed.
  const oldest = await Balls.find(eligible)
    .sort({ seq: 1 })
    .limit(6)
    .select("seq time")
    .lean();
  const latest =
    oldest.length === 6
      ? await Balls.find({ ...eligible, seq: { $gt: oldest[5].seq } })
          .sort({ seq: -1 })
          .limit(6)
          .select("seq time")
          .lean()
      : [];
  const pending = [...oldest, ...latest];
  if (
    !pending.length ||
    (!force && pending.length < 6 && now - pending[0].time < 12000)
  )
    return;
  const gate = "krik:commentary:" + mongoose.connection.name;
  if (!force && !(await redis.set(gate, "1", "PX", 6000, "NX"))) return;
  const lease = crypto.randomUUID();
  await Balls.updateMany(
    { ...eligible, seq: { $in: pending.map((b) => b.seq) } },
    {
      $set: { lease, commentaryStatus: "processing", dueAt: now + 45000 },
      $inc: { attempts: 1 },
    },
  );
  const balls = await Balls.find({
    lease,
    seq: { $in: pending.map((b) => b.seq) },
  })
    .sort({ seq: 1 })
    .lean();
  if (!balls.length) return;
  try {
    const lines = await compose(balls);
    for (const [i, { seq }] of balls.entries()) {
      const commentary = lines[i];
      const saved = await Balls.updateOne(
        { seq, lease },
        {
          $set: {
            commentary,
            commentaryStatus: "complete",
            commentaryAt: Date.now(),
          },
          $unset: { lease: 1 },
        },
      );
      if (saved.modifiedCount)
        await publish({ type: "commentary", seq, commentary });
    }
  } catch (error) {
    const wait = Math.max(
      cooldown(),
      Math.min(
        3600000,
        3000 * 2 ** Math.min(11, Math.max(...balls.map((b) => b.attempts))),
      ),
    );
    if (cooldown() && !force)
      await redis.set(gate, "1", "PX", Math.max(1, Math.ceil(cooldown())));
    await Balls.updateMany(
      { lease },
      {
        $set: { commentaryStatus: "retry", dueAt: Date.now() + wait },
        $unset: { lease: 1 },
      },
    );
    console.warn(
      "Commentary retry in ms",
      wait,
      error instanceof Error && error.message.startsWith("Gemini")
        ? error.message
        : "provider or storage failure",
    );
  }
}
export function startJobs() {
  if (!process.env.GEMINI_API_KEY && process.env.AI_PROVIDER !== "mock") return;
  let initialized = false;
  async function run() {
    try {
      if (!initialized) {
        await hydrate();
        initialized = true;
      }
      await processBatch();
    } catch {
      console.warn("Commentary worker temporarily unavailable");
    }
    setTimeout(run, 1000);
  }
  void run();
}
