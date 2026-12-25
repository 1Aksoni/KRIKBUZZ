import mongoose from "mongoose";
import { redis } from "./store";

export const batchSize = Number(process.env.COMMENTARY_BATCH_SIZE || 12);
export const batchLimit = 48;
if (!Number.isInteger(batchSize) || batchSize < 6 || batchSize > batchLimit)
  throw Error("COMMENTARY_BATCH_SIZE must be an integer from 6 to 48");

export function retryMs(
  header: string | null,
  delay: unknown,
  now = Date.now(),
) {
  const seconds =
    typeof delay === "string" && /^\d+(\.\d+)?s$/.test(delay)
      ? parseFloat(delay)
      : 0;
  const http =
    header && /^\d+$/.test(header)
      ? Number(header) * 1000
      : Date.parse(header || "") - now;
  const wait = Math.max(seconds * 1000, http || 0);
  return Number.isFinite(wait) && wait > 0
    ? Math.max(6000, Math.ceil(wait))
    : 60000;
}

// Sharing a model also shares its cooldown. Independent models retain
// their own provider deadlines across reader and writer restarts.
export const mainModel = () =>
  process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
export const moderationModel = () =>
  process.env.GEMINI_MODERATION_MODEL || "gemini-3.5-flash-lite";
const key = (model: string) =>
  "krik:gemini:" + mongoose.connection.name + ":" + model;
const deadlines = new Map<string, number>();
export const cooldown = (model = mainModel()) =>
  Math.max(0, (deadlines.get(model) ?? 0) - Date.now());
function remember(model: string, ms: number) {
  deadlines.set(model, Math.max(deadlines.get(model) ?? 0, Date.now() + ms));
}
export async function pauseProvider(ms: number, model = mainModel()) {
  remember(model, ms);
  // A late, shorter 429 must never reduce a longer cooldown.
  await redis.eval(
    `
   if redis.call('PTTL', KEYS[1]) < tonumber(ARGV[1]) then
     redis.call('SET', KEYS[1], '1', 'PX', ARGV[1])
   end
   return 1`,
    1,
    key(model),
    ms,
  );
}
export async function providerPaused(model = mainModel()) {
  if (cooldown(model)) return true;
  if (process.env.AI_PROVIDER !== "gemini") return false;
  const ttl = await redis.pttl(key(model));
  if (ttl > 0) remember(model, ttl);
  return cooldown(model) > 0;
}
export async function restoreQuota() {
  if (process.env.AI_PROVIDER !== "gemini") return;
  // Older releases stored long 429s on the commentary gate alone.
  const legacy = await redis.pttl(
    "krik:commentary:" + mongoose.connection.name,
  );
  if (legacy > 6000) await pauseProvider(legacy);
  for (const model of new Set([mainModel(), moderationModel()])) {
    if (await providerPaused(model))
      console.warn("Gemini cooldown restored", {
        model,
        remainingMs: cooldown(model),
      });
  }
}
