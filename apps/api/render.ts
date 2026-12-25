import { parseOrigin } from "../../packages/shared/origin";

// Validate before importing the store, which opens Redis at module load.
// Never include connection strings or URL parser errors in deployment logs.
export function validateRender(env: NodeJS.ProcessEnv) {
  if (env.RENDER !== "true") return;
  parseOrigin("PUBLIC_ORIGIN", env.PUBLIC_ORIGIN, true);
  const mongo = env.MONGO || "";
  const atlas = URL.canParse(mongo) && new URL(mongo);
  if (
    !atlas ||
    atlas.protocol !== "mongodb+srv:" ||
    !atlas.hostname ||
    !/^\/[^/]+$/.test(atlas.pathname) ||
    [...atlas.searchParams].some(
      ([key, value]) =>
        (/^(tls|ssl)$/i.test(key) && value !== "true") ||
        (/^(tlsInsecure|tlsAllowInvalidCertificates|tlsAllowInvalidHostnames|directConnection)$/i.test(
          key,
        ) &&
          value !== "false"),
    )
  )
    throw Error(
      "Set MONGO to the Atlas mongodb+srv URI with a database name and verified TLS. Remove local replica settings.",
    );
  const url = env.REDIS || "";
  const redis = URL.canParse(url) && new URL(url);
  if (
    !redis ||
    redis.protocol !== "rediss:" ||
    !redis.hostname ||
    !redis.port ||
    !redis.password ||
    redis.search ||
    redis.hash
  )
    throw Error(
      "Set REDIS to rediss://default:ENCODED_PASSWORD@HOST:PORT with TLS enabled in Redis Cloud.",
    );
  if (env.AI_PROVIDER !== "gemini" || !env.GEMINI_API_KEY?.trim())
    throw Error("Set AI_PROVIDER=gemini and GEMINI_API_KEY on Render.");
}

validateRender(process.env);
