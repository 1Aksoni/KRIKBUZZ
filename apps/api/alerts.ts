import * as webpush from "web-push";
import mongoose from "mongoose";
import { z } from "zod";
import { app, auth } from "./auth";
import type { Ball } from "../../packages/shared";

function vapid() {
  const {
    VAPID_PUBLIC_KEY: publicKey,
    VAPID_PRIVATE_KEY: privateKey,
    VAPID_SUBJECT: subject,
  } = process.env;
  return publicKey && privateKey && subject
    ? { publicKey, privateKey, subject }
    : undefined;
}
const subscription = z.object({
  endpoint: z
    .url()
    .max(2048)
    .refine((value) => {
      const url = new URL(value);
      return (
        url.protocol === "https:" &&
        !url.port &&
        !url.username &&
        !url.password &&
        [
          "fcm.googleapis.com",
          "updates.push.services.mozilla.com",
          "web.push.apple.com",
        ].includes(url.hostname)
      );
    }),
  keys: z.object({
    auth: z.base64url().length(22),
    p256dh: z.base64url().length(87),
  }),
});
const subscriptions = mongoose.model(
  "Alert",
  new mongoose.Schema({
    user: { type: String, unique: true },
    endpoint: { type: String, required: true, unique: true },
    keys: { type: Object, required: true },
  }),
);
const path = "/api/matches/demo/alerts";
app.get(path, auth, (_, res) => res.json({ key: vapid()?.publicKey || null }));
app.post(path, auth, async (req, res) => {
  const data = subscription.parse(req.body);
  if (!vapid()) return res.sendStatus(503);
  await subscriptions.updateOne(
    { user: res.locals.user.id },
    { $set: data },
    { upsert: true },
  );
  res.json({ enabled: true });
});
app.delete(path, auth, async (req, res) => {
  await subscriptions.deleteOne({ user: res.locals.user.id });
  res.json({ enabled: false });
});

let active = false;
export async function notifyWicket(ball: Ball) {
  const vapidDetails = vapid();
  if (active || !vapidDetails || ball.outcome !== "W") return;
  active = true;
  try {
    const message = JSON.stringify({
      seq: ball.seq,
      body:
        "Wicket! " +
        ball.score.runs +
        "/" +
        ball.score.wickets +
        " after " +
        ball.score.overs +
        " overs",
    });
    await subscriptions
      .find()
      .cursor()
      .eachAsync(
        async (row) => {
          try {
            const sub = subscription.parse(row.toObject());
            await webpush.sendNotification(sub, message, {
              vapidDetails,
              timeout: 5000,
              TTL: 60,
            });
          } catch (err) {
            if (
              err instanceof webpush.WebPushError &&
              [404, 410].includes(err.statusCode)
            )
              await subscriptions.deleteOne({
                _id: row._id,
                endpoint: row.endpoint,
              });
          }
        },
        { parallel: 4 },
      );
  } finally {
    active = false;
  }
}
