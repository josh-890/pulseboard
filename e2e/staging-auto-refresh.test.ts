import { test, expect } from "@playwright/test";

// Staging Sets auto-refresh (2026-12-28, after the "Linking folder…" freeze): the 24 h refresh on mount
// is a plain fetch to its own route, never a server action — Next.js runs a tab's server actions one
// after another, so a long refresh as an action held up every later click. Here the route never answers
// (a refresh that runs for an hour); the page's own server actions on mount must still come back.

test("the mount refresh goes to its own route and does not hold up the tab", async ({ page }) => {
  let refreshCalls = 0;
  await page.route("**/api/staging-sets/auto-refresh", () => { refreshCalls++; /* never answer */ });
  let actionsSent = 0;
  let actionsDone = 0;
  page.on("request", (r) => { if (r.method() === "POST" && r.headers()["next-action"]) actionsSent++; });
  page.on("response", (r) => { if (r.request().method() === "POST" && r.request().headers()["next-action"]) actionsDone++; });

  await page.goto("/staging-sets");
  await expect.poll(() => refreshCalls).toBe(1);
  // the list loads while the refresh hangs
  await expect(page.getByRole("tab", { name: /Photo Sets/i })).toBeVisible({ timeout: 20_000 });
  // the mount's server actions answer although the refresh never does (as an action, they queued behind it)
  await expect.poll(() => actionsSent, { timeout: 20_000 }).toBeGreaterThan(0);
  await expect.poll(() => actionsDone, { timeout: 20_000 }).toBe(actionsSent);
});
