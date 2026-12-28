import { test, expect } from "@playwright/test";

// The Refresh button (2026-12-28): the full refresh runs in the background on the server — the
// button starts it and returns at once, shows "Refresh running since …" and is locked while it runs,
// and the list reloads when it is done. Page load starts nothing. The route is stubbed: a real full
// refresh would rewrite the dev caches for minutes.

test("Refresh starts the background run, shows since when, unlocks and reloads when done", async ({ page }) => {
  test.setTimeout(90_000); // the page polls every 15 s
  let posts = 0;
  let running = false;
  const startedAt = "2026-12-28T09:12:00.000Z";
  await page.route("**/api/staging-sets/full-refresh", async (route) => {
    if (route.request().method() === "POST") { posts++; running = true; }
    await route.fulfill({ json: { started: true, running: running ? { reason: "manual", startedAt } : null, last: null } });
  });

  await page.goto("/staging-sets");
  await expect(page.getByRole("tab", { name: /Photo Sets/i })).toBeVisible({ timeout: 20_000 });
  expect(posts).toBe(0); // page load starts nothing

  const button = page.getByTestId("staging-full-refresh");
  await button.click();
  await expect(page.getByTestId("staging-full-refresh-running")).toContainText("Refresh running since");
  await expect(button).toBeDisabled();
  expect(posts).toBe(1);

  // the run ends → the next poll unlocks the button and reloads the list
  running = false;
  const reload = page.waitForRequest((r) => r.url().includes("/api/staging-sets?") && r.method() === "GET", { timeout: 25_000 });
  await expect(page.getByTestId("staging-full-refresh-running")).toHaveCount(0, { timeout: 25_000 });
  await expect(button).toBeEnabled();
  await reload;
});
