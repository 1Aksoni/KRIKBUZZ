const origin = process.env.PUBLIC_ORIGIN;
if (
  process.env.NODE_ENV === "production" &&
  (!origin ||
    !origin.startsWith("https://") ||
    new URL(origin).origin !== origin)
)
  throw Error("Set PUBLIC_ORIGIN to the exact HTTPS origin");
export function allowedOrigin(candidate: string | undefined) {
  // CLI and server clients may omit Origin. Bearer auth remains mandatory on writes.
  return !candidate || !origin || origin === candidate;
}
