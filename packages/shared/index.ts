import { lineup, record, type Card } from "./players";
export const buckets = ["0-5", "6-10", "11+"] as const;
export const outcomes = [
  "0",
  "1",
  "2",
  "3",
  "4",
  "6",
  "W",
  "Wd",
  "Nb",
] as const;
export type Outcome = (typeof outcomes)[number];
export function initial(seq = 0, cycle = 1, innings = 1, target = 0) {
  return {
    seq,
    cycle,
    innings,
    target,
    runs: 0,
    wickets: 0,
    legal: 0,
    overRuns: 0,
    overs: "0.0",
    rate: 0,
    ended: false,
    card: lineup(innings) as Card | undefined,
  };
}
export type Score = ReturnType<typeof initial>;
export function current(s: Score) {
  return !s.ended
    ? s
    : s.innings === 1
      ? initial(s.seq, s.cycle, 2, s.runs + 1)
      : initial(s.seq, s.cycle + 1);
}
export function delivery(prev: Score, outcome: Outcome) {
  const s = { ...current(prev) };
  const extra = outcome === "Wd" || outcome === "Nb";
  const batRuns = Number(outcome) || 0;
  const extras = extra ? 1 : 0;
  const runs = batRuns + extras;
  // Missing legacy scorecards stay unknown until a new innings.
  if (s.card) s.card = structuredClone(s.card);
  const over = Math.floor(s.legal / 6) + 1;
  s.seq++;
  s.runs += runs;
  s.overRuns += runs;
  if (!extra) s.legal++;
  if (outcome === "W") s.wickets++;
  s.overs = Math.floor(s.legal / 6) + "." + (s.legal % 6);
  s.rate = s.legal ? Number(((6 * s.runs) / s.legal).toFixed(2)) : 0;
  s.ended =
    s.legal === 120 || s.wickets === 10 || (!!s.target && s.runs >= s.target);
  const total = s.overRuns,
    complete = !extra && s.legal % 6 === 0;
  if (complete) s.overRuns = 0;
  return {
    type: "ball" as const,
    seq: s.seq,
    score: s,
    outcome,
    batRuns,
    extras,
    players: s.card
      ? record(s.card, outcome, batRuns, extras, complete, s.ended)
      : undefined,
    over,
    total,
    complete,
    time: Date.now(),
    commentary: "",
  };
}
export type Ball = ReturnType<typeof delivery> & {
  commentarySource?: "gemini" | "mock";
};
export function points(total: number, bucket: string) {
  return [10, 3, 0][
    Math.abs(
      (total < 6 ? 0 : total <= 10 ? 1 : 2) -
        buckets.indexOf(bucket as (typeof buckets)[number]),
    )
  ];
}
export const gap = (last: number, next: number) => next > last + 1;

export function playText(outcome: Outcome) {
  return {
    Wd: "Wide • one extra",
    Nb: "No-ball • one extra",
    W: "Wicket!",
    0: "Dot ball",
    1: "A single",
    2: "Two runs",
    3: "Three runs",
    4: "Four!",
    6: "Six!",
  }[outcome];
}
export function scoreLine(b: Ball) {
  return (
    playText(b.outcome) +
    " — " +
    b.score.runs +
    "/" +
    b.score.wickets +
    " after " +
    b.score.overs +
    " overs"
  );
}

export function predictionTargets(score: Score) {
  const s = current(score);
  const active = Math.floor(s.legal / 6) + 1;
  const targets: { cycle: number; innings: number; over: number }[] = [];
  if (s.legal % 6 === 0 && s.overRuns === 0 && active <= 20)
    targets.push({ cycle: s.cycle, innings: s.innings, over: active });
  if (active < 20)
    targets.push({ cycle: s.cycle, innings: s.innings, over: active + 1 });
  // Offer the next opener while the final overs, wickets or chase are live.
  if (
    s.legal >= 108 ||
    s.wickets >= 8 ||
    (s.target > 0 && s.target - s.runs <= 18)
  ) {
    const next = current({ ...s, ended: true });
    targets.push({ cycle: next.cycle, innings: next.innings, over: 1 });
  }
  return targets;
}
