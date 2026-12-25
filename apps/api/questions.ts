import type { Score } from "../../packages/shared";

export const refusal =
  "Unavailable for this match. Try “How many sixes?” or “Who is the top scorer?”";
type ResponseOptions = [string, string] | string;
function leaders(
  rows: { name: string; value: number }[],
  label: string,
): ResponseOptions {
  const best = Math.max(0, ...rows.map((r) => r.value));
  if (!best) return "No " + label + " recorded yet.";
  const names = rows
    .filter((r) => r.value === best)
    .map((r) => r.name)
    .join(", ");
  return [
    names +
      " lead" +
      (names.includes(",") ? "" : "s") +
      " with " +
      best +
      " " +
      label +
      ".",
    "Most " + label + " — " + names + " (" + best + ").",
  ];
}
export function normalize(q: string) {
  return q
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/-/g, " ")
    .replace(/[?.!]+$/, "")
    .trim()
    .replace(/\s+/g, " ");
}
export function playerAnswers(
  question: string,
  scores: Score[],
): ResponseOptions | undefined {
  const q = normalize(question);
  const currentOnly = /\b(this|current) innings\b/.test(q);
  const scope = currentOnly ? scores.slice(-1) : scores;
  const clean = q
    .replace(
      / (?:in |of |for )?(?:this |the |current )?(?:match|innings)(?: so far)?$/,
      "",
    )
    .replace(/ so far$/, "");
  const leader =
    /^(?:who(?: is| was|'s| has| has scored| has hit| has taken| scored| made| hit| took| got)? |show |tell me )?(?:the )?(?:top scorer|highest scorer|most runs|highest runs|most (?:sixes|6s|fours|4s|wickets)|leading (?:run scorer|wicket taker))$/.test(
      clean,
    );
  const personal = /\b(score|runs|strike rate|scored|sr)\b/.test(clean);
  if (!leader && !personal) return;
  if (
    scope.some((s) => !s.card) ||
    (!currentOnly && scores.length !== scores.at(-1)?.innings)
  ) {
    if (leader || /strike rate|'s score|how many runs did/.test(clean))
      return "Unavailable. Player records are incomplete for this match. Try the current innings.";
    return;
  }
  const batters = scope.flatMap((s) => s.card!.batting.slice(0, s.card!.next));
  if (leader) {
    if (/wicket/.test(clean))
      return leaders(
        scope.flatMap((s) =>
          s.card!.bowling.map((b) => ({ name: b.name, value: b.wickets })),
        ),
        "wickets",
      );
    const field = /six|6s/.test(clean)
      ? "sixes"
      : /four|4s/.test(clean)
        ? "fours"
        : "runs";
    return leaders(
      batters.map((b) => ({ name: b.name, value: b[field] })),
      field,
    );
  }
  const all = scope.flatMap((s) => s.card!.batting);
  const hits = all.filter((b) =>
    b.name
      .toLowerCase()
      .split(" ")
      .some((word) => clean.split(/[^a-z]+/).includes(word)),
  );
  if (hits.length !== 1) return;
  const player = hits[0];
  const words = player.name.toLowerCase().split(" ");
  const template = [player.name.toLowerCase(), ...words]
    .map((name) => clean.replace(name, "player"))
    .find((t) =>
      /^(?:(?:what is|what's|show|tell me) (?:the )?)?(?:player(?:'s)? (?:score|runs|strike rate|sr)|(?:score|runs|strike rate|sr) (?:of |for )?player|how many runs (?:did player score|has player scored)|how much did player score)$/.test(
        t,
      ),
    );
  if (!template) return refusal;
  if (!batters.includes(player)) return player.name + " has not batted yet.";
  if (/strike rate|\bsr\b/.test(template)) {
    if (!player.balls)
      return "Strike rate unavailable until " + player.name + " faces a ball.";
    const rate = ((100 * player.runs) / player.balls).toFixed(2);
    return [
      player.name + " has a strike rate of " + rate + ".",
      "Strike rate for " + player.name + " — " + rate + ".",
    ];
  }
  const runs = player.runs + (player.runs === 1 ? " run" : " runs");
  const balls = player.balls + (player.balls === 1 ? " ball" : " balls");
  return [
    player.name + " scored " + runs + " from " + balls + ".",
    player.name + " — " + runs + " (" + balls + ").",
  ];
}
