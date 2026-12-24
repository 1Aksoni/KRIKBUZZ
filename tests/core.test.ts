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
