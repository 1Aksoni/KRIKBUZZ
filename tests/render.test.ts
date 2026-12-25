import { expect, test } from "vitest";
import { validateRender } from "../apps/api/render";

const cloud = {
  RENDER: "true",
  PUBLIC_ORIGIN: "https://scores.example.org",
  MONGO:
    "mongodb+srv://fan:p%40ss@cluster.example.org/krik?retryWrites=true&w=majority",
  REDIS: "rediss://default:p%40ss@redis.example.org:12345",
  AI_PROVIDER: "gemini",
  GEMINI_API_KEY: "test",
};

test("Render accepts cloud settings and local startup keeps Compose defaults", () => {
  validateRender(cloud);
  validateRender({
    MONGO: "mongodb://localhost/krik",
    REDIS: "redis://localhost",
  });
});

test("Render rejects missing database, insecure transport and missing AI configuration without logging secrets", () => {
  for (const [key, value] of [
    ["MONGO", cloud.MONGO.replace("/krik", "/")],
    ["MONGO", cloud.MONGO + "&tls=false"],
    ["MONGO", cloud.MONGO + "&tlsAllowInvalidCertificates=true"],
    ["REDIS", cloud.REDIS.replace("rediss:", "redis:")],
    ["REDIS", "rediss://redis.example.org:1234"],
    ["PUBLIC_ORIGIN", "https://scores.example.org/path"],
    ["GEMINI_API_KEY", ""],
  ]) {
    const run = () => validateRender({ ...cloud, [key]: value });
    expect(run).toThrow(key);
    expect(run).not.toThrow(/p%40ss/);
  }
});

test("Render permits private Key Value with optional auth and rejects public lookalikes", () => {
  for (const auth of ["", "default:p%40ss@"]) {
    validateRender({ ...cloud, REDIS: "redis://" + auth + "red-abc123:6379" });
  }
  for (const host of [
    "red-abc123.example.org:6379",
    "red-abc123:1234",
    "red-abc123@public.example.org:6379",
    "red-abc123:6379?host=public.example.org",
  ]) {
    expect(() =>
      validateRender({ ...cloud, REDIS: "redis://" + host }),
    ).toThrow("REDIS");
  }
});
