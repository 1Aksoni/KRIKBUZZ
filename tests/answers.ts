import "dotenv/config";
import mongoose from "mongoose";
import { strict as assert } from "node:assert";
import { report } from "../apps/api/ai";
import { Balls, redis } from "../apps/api/store";
import { setTimeout as wait } from "node:timers/promises";

try {
  if (process.env.AI_PROVIDER !== "gemini" || !process.env.GEMINI_API_KEY)
    throw Error("This check requires Gemini");
  await mongoose.connect(process.env.MONGO!);
  const end = await Balls.findOne({
    "score.ended": true,
    "score.innings": 1,
    "score.card": { $exists: true },
  })
    .sort({ seq: -1 })
    .orFail();
  const { score: s } = end;
  const card = s.card!;
  const batter = card.batting.find((b) => b.balls > 0)!;
  const checks: [string, string[]][] = [];
  for (const [field, question] of [
    ["runs", "Who is the top scorer?"],
    ["sixes", "Who scored the most sixes?"],
    ["fours", "Who scored the most fours?"],
  ] as const) {
    const max = Math.max(...card.batting.map((b) => b[field]));
    checks.push([
      question,
      max
        ? [
            ...card.batting.filter((b) => b[field] === max).map((b) => b.name),
            String(max),
          ]
        : ["No " + field],
    ]);
  }
  const wickets = Math.max(...card.bowling.map((b) => b.wickets));
  checks.push(
    [
      "Who took the most wickets?",
      wickets
        ? [
            ...card.bowling
              .filter((b) => b.wickets === wickets)
              .map((b) => b.name),
            String(wickets),
          ]
        : ["No wickets"],
    ],
    [
      "What is " + batter.name + "'s score?",
      [batter.name, batter.runs + (batter.runs === 1 ? " run" : " runs")],
    ],
    [
      "What is " + batter.name + "'s strike rate?",
      [batter.name, ((100 * batter.runs) / batter.balls).toFixed(2)],
    ],
    ["What is the current match score?", [s.runs + " runs for " + s.wickets]],
    ["What is the current run rate?", [s.rate + " runs per over"]],
  );
  console.log("Fixed score snapshot", end.seq, s.cycle);
  const fetchReal = globalThis.fetch;
  let completed = 0;
  globalThis.fetch = async (...args) => {
    const res = await fetchReal(...args);
    if (
      res.ok &&
      /^[12]$/.test(
        (await res.clone().json()).candidates?.[0]?.content?.parts
          ?.at(-1)
          ?.text?.trim(),
      )
    )
      completed++;
    return res;
  };
  for (const [q, expected] of checks) {
    const answer = await report(s.cycle, 1, q);
    console.log(q, answer);
    for (const fact of expected) assert.ok(answer.includes(fact));
    await wait(8000);
  }
  console.log({ passed: checks.length, providerChoices: completed });
} finally {
  redis.disconnect();
  await mongoose.disconnect();
}
