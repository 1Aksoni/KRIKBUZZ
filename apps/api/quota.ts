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

// A shared pause covers Gemini requests from both writer and reader nodes.
const key = () =>
  "krik:gemini:" +
  mongoose.connection.name +
  ":" +
  (process.env.GEMINI_MODEL || "gemini-3.1-flash-lite");
let until = 0;
export const cooldown = () => Math.max(0, until - Date.now());
export async function pauseProvider(ms: number) {
  until = Math.max(until, Date.now() + ms);
  // A late, shorter 429 must never reduce a longer cooldown.
  await redis.eval(
    `
   if redis.call('PTTL', KEYS[1]) < tonumber(ARGV[1]) then
     redis.call('SET', KEYS[1], '1', 'PX', ARGV[1])
   end
   return 1`,
    1,
    key(),
    ms,
  );
}
export async function providerPaused() {
  if (cooldown()) return true;
  if (process.env.AI_PROVIDER !== "gemini") return false;
  const ttl = await redis.pttl(key());
  if (ttl > 0) until = Math.max(until, Date.now() + ttl);
  return cooldown() > 0;
}
export async function restoreQuota() {
  if (process.env.AI_PROVIDER !== "gemini") return;
  // Older releases stored long 429s on the commentary gate alone.
  const legacy = await redis.pttl(
    "krik:commentary:" + mongoose.connection.name,
  );
  if (legacy > 6000) await pauseProvider(legacy);
  if (await providerPaused())
    console.warn("Gemini cooldown restored, remaining ms", cooldown());
}
