import { allowedOrigin } from "./origin";
import express, { type RequestHandler } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { z } from "zod";
export const User = mongoose.model(
  "User",
  new mongoose.Schema({
    email: { type: String, unique: true, required: true },
    hash: { type: String, required: true, select: false },
    name: { type: String, required: true },
    admin: { type: Boolean, default: false },
  }),
);
const credentials = z.object({
  email: z.email().toLowerCase(),
  password: z
    .string()
    .min(8)
    .refine((p) => Buffer.byteLength(p) <= 72),
});
const signup = credentials.extend({ name: z.string().trim().min(1).max(40) });
const secret = process.env.JWT_SECRET || "";
if (secret.length < 32) throw Error("Set JWT_SECRET (32+ characters)");
export async function register(body: unknown, admin = false) {
  const data = signup.parse(body);
  return User.create({
    name: data.name,
    email: data.email,
    hash: await bcrypt.hash(data.password, 12),
    admin,
  });
}
export const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  if (!allowedOrigin(req.headers.origin))
    return res.status(403).json({ error: "Origin denied" });
  if (req.path.startsWith("/api/auth/")) res.set("Cache-Control", "no-store");
  next();
});
app.use(express.json({ limit: "8kb" }));
app.get("/api/health", (_, res) => res.json({ status: "ok" }));
for (const action of ["signup", "login"])
  app.post("/api/auth/" + action, async (req, res) => {
    const data = credentials.parse(req.body);
    const user =
      action === "signup"
        ? await register(req.body)
        : await User.findOne({ email: data.email }).select("+hash");
    if (
      !user ||
      (action === "login" && !(await bcrypt.compare(data.password, user.hash)))
    )
      return res.status(401).json({ error: "Invalid credentials" });
    res.json({
      token: jwt.sign({ sub: user.id }, secret, { expiresIn: "12h" }),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.admin ? "admin" : "fan",
      },
    });
  });
export const auth: RequestHandler = async (req, res, next) => {
  let id: string | undefined;
  try {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1] || "";
    id = (
      jwt.verify(token, secret, { algorithms: ["HS256"] }) as jwt.JwtPayload
    ).sub;
  } catch {
    return res.status(401).json({ error: "Sign in required" });
  }
  res.locals.user = await User.findById(id);
  if (res.locals.user) return next();

  res.status(401).json({ error: "Sign in required" });
};
