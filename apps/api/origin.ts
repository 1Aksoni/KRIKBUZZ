import type { RequestHandler } from "express";
import { parseOrigin } from "../../packages/shared/origin";

const origin = parseOrigin(
  "PUBLIC_ORIGIN",
  process.env.PUBLIC_ORIGIN,
  process.env.NODE_ENV === "production",
);

export function allowedOrigin(candidate: string | undefined) {
  // Browser clients present an origin. Bearer auth is independent of this check.
  return candidate === undefined || !origin || candidate === origin;
}

export const browserAccess: RequestHandler = (req, res, next) => {
  const candidate = req.headers.origin;
  res.vary("Origin");
  if (!allowedOrigin(candidate))
    return res.status(403).json({ error: "Origin denied" });
  // With no configured origin local development uses Vite's same-origin proxy.
  if (origin && candidate === origin) {
    res.set("Access-Control-Allow-Origin", origin);
    if (req.method === "OPTIONS") {
      res.set({
        "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
        "Access-Control-Max-Age": "600",
      });
      return res.status(204).end();
    }
  }
  next();
};
