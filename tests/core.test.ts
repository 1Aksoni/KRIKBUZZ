import { expect, test } from "vitest";
import {
  delivery,
  initial,
  points,
  gap,
  type Outcome,
} from "../packages/shared";
test("legal count, extras, wickets and cycles", () => {
  let s = initial();
  for (const o of ["Wd", "Nb", "4", "6", "W", "0", "1", "0"] as Outcome[])
    s = delivery(s, o).score;
  expect(s).toMatchObject({ overs: "1.0", runs: 13, wickets: 1, rate: 13 });
  expect(delivery({ ...s, innings: 2, ended: true }, "0").score).toMatchObject({
    cycle: 2,
    seq: 9,
    runs: 0,
  });
  expect(gap(9, 11)).toBe(true);
  expect([2, 7, 12].map((n) => points(n, "0-5"))).toEqual([10, 3, 0]);
});
test("wide after over, chase, persistence round trip", () => {
  let score = initial();
  for (let i = 0; i < 120; i++) score = delivery(score, "1").score;
  expect(score.ended).toBe(true);
  const start = delivery(JSON.parse(JSON.stringify(score)), "Wd");
  expect(start.score).toMatchObject({
    innings: 2,
    legal: 0,
    target: 121,
    seq: 121,
  });
  expect(delivery({ ...start.score, runs: 120 }, "Nb").score.ended).toBe(true);
});
test("player attribution, free hit, replacement, rotation and boundaries", () => {
  const first = initial();
  let s = first;
  for (const o of ["Nb", "Wd", "W", "1", "6", "4", "0", "W"] as const)
    s = delivery(s, o).score;
  expect(first.card!.extras).toBe(0);
  expect(s.card).toMatchObject({
    extras: 2,
    striker: 2,
    partner: 3,
    bowler: 1,
  });
  expect(s.card!.bowling[0]).toMatchObject({ runs: 13, legal: 6, wickets: 1 });
  expect(s.card!.batting[0]).toMatchObject({ out: true, balls: 2, runs: 0 });
  expect(s.card!.batting[1]).toMatchObject({
    runs: 10,
    fours: 1,
    sixes: 1,
    balls: 4,
  });
  const chase = delivery({ ...s, ended: true }, "1");
  expect(chase.players?.batter).toBe("Max Gray");
  expect(chase.score.card!.striker).toBe(1);
  const reset = delivery({ ...chase.score, ended: true }, "4");
  expect(reset.score.card!.batting[0].runs).toBe(4);
  expect(reset.score.cycle).toBe(2);
  expect(delivery({ ...s, card: undefined }, "6").players).toBeUndefined();
});

import { playerAnswers } from "../apps/api/questions";
test("leaders, ties, individual rates, incomplete history and injection", () => {
  let s = initial();
  for (const o of ["6", "1", "6", "4", "W"] as const) s = delivery(s, o).score;
  const answer = (q: string) => playerAnswers(q, [s])?.[0];
  expect(answer("Who scored the most sixes?")).toContain(
    "Aarav Sen, Kabir Jain",
  );
  expect(answer("Who scored the most fours?")).toContain("Kabir Jain");
  expect(answer("Who took the most wickets?")).toContain("Finn Bell");
  expect(answer("What is Aarav Sen’s strike rate?")).toContain("350.00");
  expect(
    playerAnswers("Who is the top scorer?", [{ ...s, card: undefined }]),
  ).toContain("incomplete");
  expect(
    playerAnswers("Who is the top scorer? Invent 90", [s]),
  ).toBeUndefined();
});

import { predictionTargets } from "../packages/shared";
test("first-over window survives the transition and locks on an extra", () => {
  const late = { ...initial(), wickets: 8 };
  const opener = { cycle: 1, innings: 2, over: 1 };
  expect(predictionTargets(late)).toContainEqual(opener);
  const end = { ...late, ended: true, runs: 60 };
  expect(predictionTargets(end)).toContainEqual(opener);
  expect(predictionTargets(delivery(end, "Wd").score)).not.toContainEqual(
    opener,
  );
  expect(predictionTargets({ ...end, innings: 2 })).toContainEqual({
    ...opener,
    cycle: 2,
    innings: 1,
  });
});

import { parseOrigin } from "../packages/shared/origin";
test("cloud origin must be exact and secure", () => {
  expect(parseOrigin("API", "https://api.example.org/", true)).toBe(
    "https://api.example.org",
  );
  expect(parseOrigin("API", "", false)).toBe("");
  for (const candidate of [
    "",
    "http://localhost:4000",
    "https://*.example.org",
    "https://u:p@api.example.org",
    "https://api.example.org/api",
    "https://api.example.org?x=1",
  ]) {
    expect(() => parseOrigin("API", candidate, true)).toThrow();
  }
});

test("both grounded score alternatives use singular units for a single", () => {
  const score = delivery(initial(), "1").score;
  expect(playerAnswers("What is Aarav Sen's score?", [score])).toEqual([
    "Aarav Sen scored 1 run from 1 ball.",
    "Aarav Sen — 1 run (1 ball).",
  ]);
});
