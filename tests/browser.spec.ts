import { test, expect } from "@playwright/test";
const webUrl = process.env.KRIK_WEB_URL || "http://127.0.0.1:5173";
test("mobile fan", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  await page.goto(webUrl);
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
  await expect(page.locator("article").first()).toBeVisible();
  await page.getByText("Sign in").click();
  await page.getByText("Create account").click();
  await page.getByLabel("Name", { exact: true }).fill("Fan");
  await page.getByLabel("Email").fill(crypto.randomUUID() + "@demo.org");
  await page.getByLabel("Password").fill(crypto.randomUUID());
  await page.getByText("Continue").click();
  await expect(page.getByText(/Sign out/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Fan · Sign out/)).toBeVisible();
  await page.getByText("6-10", { exact: true }).last().click();
  await expect(page.getByText(/Locked in/)).toBeVisible();
  await page.reload();
  await expect(page.getByText("Locked in · 6-10")).toBeVisible();
  await page.getByLabel("Question", { exact: true }).fill("What is the score?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.locator("#ask > [role=status]")).toContainText("runs");
  await page.getByLabel("Message").fill("failure");
  await page.getByText("Send", { exact: true }).click();
  await expect(page.locator("#chat > [role=status]")).toHaveText(
    "Message not sent. Chat moderation is temporarily unavailable. Try again shortly.",
  );
  await expect(page.getByLabel("Message")).toHaveValue("failure");
  const text = crypto.randomUUID();
  await page.getByLabel("Message").fill(text);
  await page.getByText("Send", { exact: true }).click();
  await expect(page.getByText(text)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
  await page.setViewportSize({ width: 1366, height: 900 });
  await expect(page.locator(".score")).toBeVisible();
});
test("failed snapshot and retry", async ({ page }) => {
  // WebKit can bypass Playwright routing once the service worker claims the page.
  await page.addInitScript(() => {
    const onlineFetch = window.fetch.bind(window);
    window.fetch = (url, init) =>
      new URL(String(url), location.origin).pathname === "/api/matches" &&
      !sessionStorage.getItem("restored")
        ? Promise.resolve(Response.json({ error: "down" }, { status: 503 }))
        : onlineFetch(url, init);
  });
  await page.goto(webUrl);
  await expect(page.getByText("Loading match…")).toBeVisible();
  await expect(page.getByText(/Retry/)).toBeVisible({ timeout: 12000 });
  await page.evaluate(() => sessionStorage.setItem("restored", "yes"));
  await page.getByText(/Retry/).click();
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
});
test("reconnect socket", async ({ page }) => {
  let first = true;
  await page.routeWebSocket("**/ws?*", (ws) => {
    if (first) {
      first = false;
      setTimeout(() => ws.close(), 300);
    } else ws.connectToServer();
  });
  await page.goto(webUrl);
  await expect(page.getByText("Reconnecting")).toBeVisible();
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
  await expect(page.locator("#feed article").first()).toBeVisible();
});
test("login survives refresh and clears on logout or a rejected token", async ({
  page,
}) => {
  const email = crypto.randomUUID() + "@demo.org",
    password = crypto.randomUUID();
  const signup = await page.request.post(
    (process.env.VITE_API_ORIGIN || webUrl) + "/api/auth/signup",
    {
      data: { email, password, name: "Test Fan" },
    },
  );
  expect(signup.ok()).toBeTruthy();
  await page.goto(webUrl);
  const signIn = page.getByRole("button", { name: "Sign in", exact: true });
  const signOut = page.getByRole("button", { name: /Test Fan · Sign out/ });
  async function login() {
    await signIn.click();
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByText("Continue").click();
    await expect(signOut).toBeVisible();
    await page.reload();
    await expect(signOut).toBeVisible();
  }
  await login();
  await signOut.click();
  await page.reload();
  await expect(signIn).toBeVisible();
  await login();
  // Keep a valid UI expiry and exercise actual server signature rejection.
  await page.evaluate(() => {
    const saved = JSON.parse(sessionStorage.getItem("krikbuzz.session")!);
    saved.token = saved.token.split(".").slice(0, 2).join(".") + ".invalid";
    sessionStorage.setItem("krikbuzz.session", JSON.stringify(saved));
  });
  // Restoring predictions can reject the token before the first paint.
  const rejected = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/matches/demo/predictions") &&
      response.status() === 401,
  );
  await page.reload();
  await rejected;
  await expect(signIn).toBeVisible();
  await page.reload();
  await expect(signIn).toBeVisible();
});

test("dialog focus, keyboard wrap, Escape and live region", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await page.goto(webUrl);
  const sign = page.getByRole("button", { name: "Sign in" });
  await sign.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Welcome back" }),
  ).toBeVisible();
  await expect(page.getByLabel("Email")).toBeFocused();
  const close = page.getByRole("button", { name: "Close" });
  await close.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(
    page.getByRole("button", { name: "Create account" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(sign).toBeFocused();
  await expect(page.getByTestId("score-announcement")).toHaveAttribute(
    "role",
    "status",
  );
  await expect(page.locator("header")).toContainText("Connected");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("service worker serves an offline public scorecard", async ({
  page,
  context,
}) => {
  await page.goto(webUrl);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(
    () =>
      !!navigator.serviceWorker.controller &&
      !!localStorage.getItem("krikbuzz.score"),
  );
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem("krikbuzz.score")!).score,
  );
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Last saved score" }),
  ).toBeVisible();
  await expect(page.locator("b")).toHaveText(saved.runs + "/" + saved.wickets);
  await expect(page.locator("tbody tr")).toHaveCount(11);
  await context.setOffline(false);
  await page.goto(webUrl);
  await expect(page.locator(".score")).toBeVisible();
});
test("voice input waits for review and keeps keyboard editing", async ({
  page,
}) => {
  await page.addInitScript(() => {
    class Stub {
      onresult!: (e: unknown) => void;
      onend!: () => void;
      start() {
        setTimeout(() => {
          this.onresult({
            results: [[{ transcript: "Who is the top scorer?" }]],
          });
          this.onend();
        }, 20);
      }
      abort() {
        this.onend();
      }
    }
    Object.defineProperty(window, "SpeechRecognition", { value: Stub });
  });
  await page.goto(webUrl);
  await page.getByRole("button", { name: "Voice input" }).click();
  const input = page.getByLabel("Question");
  await expect(input).toHaveValue("Who is the top scorer?");
  await expect(input).toBeFocused();
  await input.fill("How many sixes?");
  await expect(input).toHaveValue("How many sixes?");
});

test("Ask and Send stay on one line inside their cards", async ({ page }) => {
  await page.goto(webUrl);
  for (const width of [320, 768, 1024, 1464]) {
    await page.setViewportSize({ width, height: 900 });
    for (const id of ["ask", "chat"]) {
      const button = page.locator("#" + id + " button[type=submit]");
      await expect(button).toBeVisible();
      const fits = await button.evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const bounds = el.getBoundingClientRect();
        const input = el
          .parentElement!.querySelector("input")!
          .getBoundingClientRect();
        const card = el.closest("section")!.getBoundingClientRect();
        return (
          range.getClientRects().length === 1 &&
          el.scrollWidth <= el.clientWidth &&
          input.width > 0 &&
          input.left >= card.left &&
          input.right < bounds.left &&
          bounds.right <= card.right &&
          bounds.right <= window.innerWidth
        );
      });
      expect(fits, id + " at " + width).toBe(true);
    }
  }
});
