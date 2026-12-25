import mongoose from "mongoose";
import { Balls, publish, redis } from "./store";
import { askModel, compose } from "./ai";
import { cooldown, providerPaused, batchSize, batchLimit } from "./quota";

// A lease is stored on the same document as the immutable delivery.
// A late provider response cannot overwrite a subsequent owner's result.
export async function hydrate() {
  await Balls.updateMany(
    {
      "score.ended": true,
      highlights: { $exists: false },
      summaryDue: { $exists: false },
    },
    { $set: { summaryDue: 0 } },
  );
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
  if (await providerPaused()) return;
  const now = Date.now();
  const eligible = {
    commentaryStatus: { $in: ["pending", "processing", "retry"] as const },
    dueAt: { $lte: now },
  };
  // Split capacity between the oldest gaps and the current feed.
  const half = Math.min(batchSize, batchLimit / 2);
  const oldest = await Balls.find(eligible)
    .sort({ seq: 1 })
    .limit(half)
    .select("seq time")
    .lean();
  const latest =
    oldest.length === half
      ? await Balls.find({ ...eligible, seq: { $gt: oldest[half - 1].seq } })
          .sort({ seq: -1 })
          .limit(half)
          .select("seq time")
          .lean()
      : [];
  const pending = [...oldest, ...latest];
  if (
    !pending.length ||
    (!force &&
      pending.length < batchSize &&
      now - pending[0].time < batchSize * 2500)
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
    const commentarySource =
      process.env.AI_PROVIDER === "mock" ? "mock" : "gemini";
    const lines = await compose(balls);
    // One database round trip per batch. Only broadcast rows still owned
    // by this lease, even when a slow response outlives its claim.
    const commentaryAt = Date.now();
    const updates = balls.map(({ seq }, i) => ({
      seq,
      commentary: lines[i],
      commentarySource,
    }));
    const saved = await Balls.bulkWrite(
      updates.map(({ seq, commentary }) => ({
        updateOne: {
          filter: { seq, lease },
          update: {
            $set: {
              commentary,
              commentarySource,
              commentaryStatus: "complete",
              commentaryAt,
              commentaryBatch: lease,
            },
            $unset: { lease: 1 },
          },
        },
      })),
    );
    if (saved.modifiedCount === updates.length) {
      await Promise.all(
        updates.map((row) => publish({ type: "commentary", ...row })),
      );
    } else {
      // If a lease expired mid-batch, re-check ownership using a unique
      // completion marker before announcing the successful subset.
      const owned = await Balls.find({
        seq: { $in: updates.map((row) => row.seq) },
        commentaryBatch: lease,
      })
        .select("seq commentary")
        .lean();
      await Promise.all(
        owned.map(({ seq, commentary }) =>
          publish({ type: "commentary", seq, commentary, commentarySource }),
        ),
      );
    }
  } catch (error) {
    const wait = Math.max(
      cooldown(),
      Math.min(
        3600000,
        3000 * 2 ** Math.min(11, Math.max(...balls.map((b) => b.attempts))),
      ),
    );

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
  let initialized = false,
    nextSummaryCheck = 0;
  async function run() {
    try {
      if (!initialized) {
        await hydrate();
        initialized = true;
      }
      await processBatch();
      if (Date.now() >= nextSummaryCheck) {
        await processSummary();
        nextSummaryCheck = Date.now() + 15000;
      }
    } catch {
      console.warn("Commentary worker temporarily unavailable");
    }
    setTimeout(run, Math.max(1000, Math.min(60000, cooldown())));
  }
  void run();
}

// The unique closing delivery is also the durable summary job.
export async function processSummary() {
  if (await providerPaused()) return;
  const summaryLease = crypto.randomUUID();
  const last = await Balls.findOneAndUpdate(
    { summaryDue: { $lte: Date.now() }, highlights: { $exists: false } },
    { $set: { summaryLease, summaryDue: Date.now() + 45000 } },
    { sort: { seq: -1 }, returnDocument: "after" },
  ).lean();
  if (!last) return;
  const filter = { seq: last.seq, summaryLease };
  try {
    const s = last.score;
    const history = await Balls.find({
      "score.cycle": s.cycle,
      "score.innings": s.innings,
    })
      .sort({ seq: 1 })
      .select("outcome over total")
      .lean();
    const best = history.reduce((a, b) => (a.total >= b.total ? a : b));
    const boundaries = history.filter(
      (b) => b.outcome === "4" || b.outcome === "6",
    ).length;
    const fours = history.filter((b) => b.outcome === "4").length;
    const choices = [
      [
        s.runs +
          " runs for " +
          s.wickets +
          " wickets after " +
          s.overs +
          " overs.",
        boundaries +
          " boundaries including " +
          (boundaries - fours) +
          " sixes.",
        "Over " + best.over + " yielded " + best.total + " runs.",
      ],
      [
        "Final score " +
          s.runs +
          "/" +
          s.wickets +
          " at " +
          s.rate +
          " runs per over.",
        fours + " fours and " + (boundaries - fours) + " sixes.",
        "Highest over total was " + best.total + " in over " + best.over + ".",
      ],
    ];
    const result = await askModel(
      "Choose the better three-highlight innings recap. Reply only 1 or 2.",
      choices,
    );
    if (result !== "1" && result !== "2") throw Error("Invalid summary");
    const highlights = choices[Number(result) - 1];
    const saved = await Balls.updateOne(filter, {
      $set: { highlights },
      $unset: { summaryDue: 1, summaryLease: 1 },
    });
    if (saved.modifiedCount)
      await publish({ type: "summaries", seq: last.seq });
  } catch {
    await Balls.updateOne(filter, {
      $set: { summaryDue: Date.now() + Math.max(60000, cooldown()) },
      $unset: { summaryLease: 1 },
    });
  }
}
