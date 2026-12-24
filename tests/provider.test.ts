import { expect, test, vi } from "vitest";
import { askModel } from "../apps/api/ai";
import { redis } from "../apps/api/store";
test("provider timeout propagates safely", async () => {
  vi.stubEnv("AI_PROVIDER", "gemini");
  vi.stubEnv("GEMINI_API_KEY", crypto.randomUUID());
  vi.stubGlobal(
    "fetch",
    (_url: string, opts: RequestInit) =>
      new Promise((_, reject) =>
        opts.signal!.addEventListener("abort", () => reject(Error("timeout"))),
      ),
  );
  try {
    await expect(askModel("test", "")).rejects.toThrow("timeout");
  } finally {
    redis.disconnect();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
}, 7000);

test("Gemini sends server credentials and parses only completed output", async () => {
  const key = crypto.randomUUID();
  vi.stubEnv("AI_PROVIDER", "gemini");
  vi.stubEnv("GEMINI_API_KEY", key);
  vi.stubEnv("GEMINI_MODEL", "gemini-3.1-flash-lite");
  const send = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        candidates: [
          {
            finishReason: "STOP",
            content: {
              parts: [{ thought: true, text: "internal" }, { text: " ALLOW " }],
            },
          },
        ],
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        candidates: [
          {
            finishReason: "MAX_TOKENS",
            content: { parts: [{ text: "ALLOW" }] },
          },
        ],
      }),
    );
  vi.stubGlobal("fetch", send);
  try {
    expect(await askModel("Moderate", "good game")).toBe("ALLOW");
    const [url, options] = send.mock.calls[0];
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent",
    );
    expect(options.headers["x-goog-api-key"]).toBe(key);
    expect(JSON.parse(options.body).contents[0].parts[0].text).toBe(
      JSON.stringify("good game"),
    );
    await expect(askModel("Moderate", "test")).rejects.toThrow("Incomplete");
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

test("moderation retries a transport timeout once and never retries a rejection", async () => {
  vi.stubEnv("AI_PROVIDER", "gemini");
  vi.stubEnv("GEMINI_API_KEY", crypto.randomUUID());
  const timeout = new DOMException("timeout", "TimeoutError");
  const send = vi
    .fn()
    .mockRejectedValueOnce(timeout)
    .mockResolvedValueOnce(
      Response.json({
        candidates: [
          { finishReason: "STOP", content: { parts: [{ text: "BLOCK" }] } },
        ],
      }),
    )
    .mockRejectedValue(timeout);
  vi.stubGlobal("fetch", send);
  try {
    expect(await askModel("Moderate", "bad")).toBe("BLOCK");
    expect(send).toHaveBeenCalledTimes(2);
    await expect(askModel("Moderate", "check")).rejects.toThrow("timeout");
    expect(send).toHaveBeenCalledTimes(4);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
test("reports rate limiting and skips the next batch during cooldown", async () => {
  vi.stubEnv("AI_PROVIDER", "gemini");
  vi.stubEnv("GEMINI_API_KEY", crypto.randomUUID());
  const send = vi
    .fn()
    .mockResolvedValue(
      Response.json(
        { error: { details: [{ retryDelay: "19s" }] } },
        { status: 429 },
      ),
    );
  vi.stubGlobal("fetch", send);
  try {
    await expect(askModel("Compose", [], true)).rejects.toThrow(
      "429 quota exceeded. Pausing commentary for 19s",
    );
    const { cooldown } = await import("../apps/api/ai");
    expect(cooldown()).toBeGreaterThan(17000);
    expect(send).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
