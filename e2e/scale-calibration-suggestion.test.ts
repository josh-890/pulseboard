import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Scale calibration — the suggested value (2026-12-27): the card shows the model's band (teal, on the ruler and as text)
// with each set level's value alone — a level the fit has no data for is "still open" — and the nearest placed
// categories as ▲; the Suggestion switch hides it all. Own version: Anchor 0, Nudity (E 2) and Control (A 1) judged
// against each other, one placed category (p0, E 2), one unplaced photo (p1, E 2 · Z 1); categories removed by prefix.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-suggestion-${RUN}`;
const CAT = `e2e-sugg-${RUN}`;
const id = (s: string) => `${V}-${s}`;
let previousCurrent: string | null = null;

test.describe.configure({ mode: "serial", timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent", "frozenAt") VALUES ($1, $1, true, now())`, [V]);
  for (const [i, [key, name, levels]] of ([["E", "Nudity", ["covered", "partially uncovered", "naked"]], ["Z", "Display", ["not in view", "hinted"]], ["A", "Self-determination", ["free", "restricted"]]] as const).entries()) {
    await db.query(`INSERT INTO "ScaleAttribute" (id, "versionId", key, name, "sortOrder") VALUES ($1, $2, $3, $4, $5)`, [id(key), V, key, name, i]);
    for (const [o, n] of levels.entries()) await db.query(`INSERT INTO "ScaleLevel" (id, "attributeId", ordinal, name) VALUES ($1, $2, $3, $4)`, [id(`${key}${o}`), id(key), o, n]);
  }
  const profile = async (p: string, kind: string, label: string, levels: [string, number][], categoryId: string | null = null) => {
    await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, vignette, "sortOrder", "categoryId") VALUES ($1, $2, $3, $4, $5, 0, $6)`, [id(p), V, kind, label, kind === "PLACED" ? label : null, categoryId]);
    for (const [k, o] of levels) await db.query(`INSERT INTO "ScaleProfileLevel" ("profileId", "attributeId", "levelId") VALUES ($1, $2, $3)`, [id(p), id(k), id(`${k}${o}`)]);
  };
  await db.query(`INSERT INTO "ScaleCategory" (id, name) VALUES ($1, $2)`, [id("ca"), `${CAT}-a`]);
  await profile("zero", "ANCHOR", "Anchor 0", []);
  await profile("nud", "BOUNDARY", "Nudity", [["E", 2]]);
  await profile("ctl", "BOUNDARY", "Control", [["A", 1]]);
  await profile("p0", "PLACED", "Vignette p0", [["E", 2]], id("ca"));
  await profile("p1", "PLACED", "Vignette p1", [["E", 2], ["Z", 1]]);
  // Control much heavier than Anchor 0 and than Nudity; Nudity barely heavier than Anchor 0 (−1 = left heavier)
  for (const [j, l, r, s] of [["j1", "ctl", "zero", 3], ["j2", "ctl", "nud", 3], ["j3", "nud", "zero", 1]] as const)
    await db.query(`INSERT INTO "ScaleJudgment" (id, "versionId", round, "leftProfileId", "rightProfileId", choice, strength) VALUES ($1, $2, 1, $3, $4, -1, $5)`, [id(j), V, id(l), id(r), s]);
  await db.query(`INSERT INTO "ScaleRating" (id, "versionId", "profileId", "categoryId", value, "createdAt") VALUES ($1, $2, $3, $4, 2, '2026-01-01')`, [id("r0"), V, id("p0"), id("ca")]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
  await db.query(`DELETE FROM "ScaleCategory" WHERE name LIKE $1`, [`${CAT}%`]);
  if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  await db.end();
});

test("the card shows the model's band, each level alone (Z still open) and the nearest category; the switch hides it", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.locator(`[data-testid="calibration-bucket-item"][data-profile="${id("p1")}"]`).click();
  await expect(page.getByTestId("calibration-placement-card")).toContainText("Vignette p1");

  const box = page.getByTestId("calibration-suggestion");
  await expect(box.getByTestId("calibration-suggestion-value")).toHaveText(/^\d+\.\d$/, { timeout: 20_000 });
  await expect(page.getByTestId("calibration-suggestion-band")).toBeVisible();
  await expect(box.getByTestId("calibration-suggestion-parts")).toContainText("E naked");
  await expect(box.getByTestId("calibration-suggestion-open")).toContainText("Z still open");
  await expect(box.getByTestId("calibration-suggestion-neighbours")).toContainText(`${CAT}-a 2.0 ≠ Z`);
  await expect(page.locator(`[data-testid="calibration-neighbour"][data-category="${id("ca")}"]`)).toBeVisible();

  // off: no band, no ▲, no text — on again, it comes back
  await page.getByTestId("calibration-suggestion-toggle").uncheck();
  await expect(box).toHaveCount(0);
  await expect(page.getByTestId("calibration-suggestion-band")).toHaveCount(0);
  await expect(page.getByTestId("calibration-neighbours")).toHaveCount(0);
  await page.getByTestId("calibration-suggestion-toggle").check();
  await expect(page.getByTestId("calibration-suggestion-value")).toBeVisible({ timeout: 20_000 });
});
