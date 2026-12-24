import type { Outcome } from "./index";

export const rosters = [
  [
    "Aarav Sen",
    "Kabir Jain",
    "Dev Nair",
    "Arjun Bose",
    "Rohan Shah",
    "Nikhil Rao",
    "Aman Das",
    "Ishan Roy",
    "Sahil Paul",
    "Jay Patil",
    "Varun Lal",
  ],
  [
    "Max Gray",
    "Liam Lake",
    "Owen Hill",
    "Noah Ward",
    "Theo King",
    "Jude Hart",
    "Finn Bell",
    "Ben Parks",
    "Eli Rose",
    "Kai Lewis",
    "Sam Turner",
  ],
];
export function lineup(innings: number) {
  return {
    batting: rosters[innings - 1].map((name) => ({
      name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      out: false,
    })),
    bowling: rosters[2 - innings]
      .slice(6)
      .map((name) => ({ name, legal: 0, runs: 0, wickets: 0 })),
    striker: 0,
    partner: 1,
    next: 2,
    bowler: 0,
    extras: 0,
    freeHit: false,
  };
}
export type Card = ReturnType<typeof lineup>;
export function record(
  card: Card,
  outcome: Outcome,
  batRuns: number,
  extras: number,
  complete: boolean,
  ended: boolean,
) {
  const bat = card.batting[card.striker],
    bowler = card.bowling[card.bowler];
  const credited = outcome === "W" && !card.freeHit;
  const actors = {
    batter: bat.name,
    nonStriker: card.batting[card.partner].name,
    bowler: bowler.name,
    credited,
  };
  card.extras += extras;
  if (outcome !== "Wd") bat.balls++;
  if (!extras) bowler.legal++;
  bowler.runs += batRuns + extras;
  bat.runs += batRuns;
  if (outcome === "4") bat.fours++;
  if (outcome === "6") bat.sixes++;
  if (outcome === "W") {
    bat.out = true;
    if (credited) bowler.wickets++;
    if (!ended) card.striker = card.next++;
  }
  if (outcome !== "Wd") card.freeHit = outcome === "Nb";
  if (!ended) {
    if ((batRuns % 2 === 1) !== complete)
      [card.striker, card.partner] = [card.partner, card.striker];
    if (complete) card.bowler = (card.bowler + 1) % card.bowling.length;
  }
  return actors;
}
