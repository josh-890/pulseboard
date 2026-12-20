import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Contradictions in the scale calibration (2026-12-20): an answer that closes a circle shows a notice at once; the
// dialog shows the judgments involved, a changed answer resolves it and is kept as a revision; "Keep as intended"
// takes it off the open count. Runs on its own version, the previous current one restored after.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-issues-${RUN}`;
const id = (s: string) => `${V}-${s}`;
let previousCurrent: string | null = null;

test.describe.configure({ mode: "serial", timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent", "frozenAt") VALUES ($1, $1, true, now())`, [V]);
  await db.query(`INSERT INTO "ScaleAttribute" (id, "versionId", key, name) VALUES ($1, $2, 'W', 'Dignity')`, [id("W"), V]);
  for (const o of [0, 1, 2, 3]) await db.query(`INSERT INTO "ScaleLevel" (id, "attributeId", ordinal, name) VALUES ($1, $2, $3, $4)`, [id(`W${o}`), id("W"), o, `w${o}`]);
  for (const [i, b] of ["Alpha", "Beta", "Gamma"].entries()) {
    await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, "sortOrder") VALUES ($1, $2, 'BOUNDARY', $3, $4)`, [id(b), V, `Test ${b}`, i + 1]);
    await db.query(`INSERT INTO "ScaleProfileLevel" ("profileId", "attributeId", "levelId") VALUES ($1, $2, $3)`, [id(b), id("W"), id(`W${i + 1}`)]);
  }
  // Alpha > Beta, Beta > Gamma — the third pair (Alpha, Gamma) is left for the page
  await db.query(`INSERT INTO "ScaleJudgment" (id, "versionId", round, "leftProfileId", "rightProfileId", choice, strength) VALUES ($1, $2, 1, $3, $4, -1, 1), ($5, $2, 1, $4, $6, -1, 1)`,
    [id("j1"), V, id("Alpha"), id("Beta"), id("j2"), id("Gamma")]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
  if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  await db.end();
});

test("an answer that closes a circle: notice, dialog, a changed answer resolves it and is kept as a revision", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-1").click();
  await expect(page.getByTestId("calibration-round-1")).toContainText("2 / 3");
  // Gamma heavier than Alpha closes the circle
  const leftIsGamma = (await page.getByTestId("calibration-card-left").getByRole("heading").innerText()).includes("Gamma");
  await page.keyboard.press(leftIsGamma ? "2" : "6");
  const notice = page.getByTestId("calibration-notice");
  await expect(notice).toContainText("Contradiction");
  await expect(page.getByTestId("calibration-issues")).toContainText("1");

  await page.getByTestId("calibration-notice-resolve").click();
  const dialog = page.getByTestId("calibration-issue-dialog");
  await expect(dialog.locator("li")).toHaveCount(3);
  await expect(page.getByTestId("calibration-issue-status")).toContainText("Still open");
  // change Beta vs Gamma to equal — the circle is gone
  const row = dialog.locator("li").filter({ hasText: "Test Beta" }).filter({ hasText: "Test Gamma" });
  await row.getByRole("button", { name: "=" }).click();
  await expect(page.getByTestId("calibration-issue-status")).toContainText("Resolved");
  await expect.poll(async () => (await db.query(`SELECT "oldChoice", "newChoice", reason FROM "ScaleJudgmentRevision" WHERE "judgmentId" = $1`, [id("j2")])).rows)
    .toEqual([{ oldChoice: -1, newChoice: 0, reason: "CYCLE" }]);
  await page.getByTestId("calibration-issue-close").click();
  await expect(page.getByTestId("calibration-issues")).toHaveCount(0);
});

test("a circle kept as intended is no longer open", async ({ page }) => {
  await db.query(`UPDATE "ScaleJudgment" SET choice = -1, strength = 1 WHERE id = $1`, [id("j2")]);
  await page.goto("/atlas/intensity/calibration");
  await expect(page.getByTestId("calibration-issues")).toContainText("1");
  await page.getByTestId("calibration-issues").click();
  await page.getByTestId("calibration-issue-list").getByRole("button").filter({ hasText: "Test" }).first().click();
  await page.getByTestId("calibration-issue-dialog").getByRole("button", { name: "Keep as intended" }).click();
  await expect(page.getByTestId("calibration-issue-status")).toContainText("Kept as intended");
  await page.getByTestId("calibration-issue-close").click();
  await expect(page.getByTestId("calibration-issues")).toContainText("0");
  expect((await db.query(`SELECT kind FROM "ScaleIssueAccepted" WHERE "versionId" = $1`, [V])).rows).toEqual([{ kind: "CYCLE" }]);
});
