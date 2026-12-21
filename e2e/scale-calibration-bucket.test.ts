import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Scale calibration round 4 (2026-12-21): the bucket strip shows every photo with its state and lets one be chosen; a
// grid target narrows it; the placed values stay as markers on the ruler, hovering one shows its photos and a click
// opens one; placing it again replaces its value (the old one stays). Runs on its own version with three vignettes.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-bucket-${RUN}`;
const id = (s: string) => `${V}-${s}`;
let previousCurrent: string | null = null;

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent", "frozenAt") VALUES ($1, $1, true, now())`, [V]);
  await db.query(`INSERT INTO "ScaleAttribute" (id, "versionId", key, name, "sortOrder") VALUES ($1, $2, 'U', 'Strain', 0)`, [id("U"), V]);
  for (const [o, n] of ["none", "at the entrance", "penetrated"].entries()) await db.query(`INSERT INTO "ScaleLevel" (id, "attributeId", ordinal, name) VALUES ($1, $2, $3, $4)`, [id(`U${o}`), id("U"), o, n]);
  for (const [i, v] of ["Vignette one", "Vignette two", "Vignette three"].entries()) {
    await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, vignette, "sortOrder") VALUES ($1, $2, 'PLACED', $3, $3, $4)`, [id(`p${i}`), V, v, i]);
  }
  // one placed at 4.0 (strain: penetrated), one with levels only, one new
  await db.query(`INSERT INTO "ScaleProfileLevel" ("profileId", "attributeId", "levelId") VALUES ($1, $2, $3), ($4, $2, $5)`, [id("p0"), id("U"), id("U2"), id("p1"), id("U1")]);
  await db.query(`INSERT INTO "ScaleRating" (id, "versionId", "profileId", value) VALUES ($1, $2, $3, 4)`, [id("r0"), V, id("p0")]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
  if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  await db.end();
});

test("the bucket shows every photo's state, a marker shows its photos, and a placed photo is placed again", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  const items = page.getByTestId("calibration-bucket-item");
  await expect(items).toHaveCount(3);
  await expect(page.locator('[data-testid="calibration-bucket-item"][data-status="placed"]')).toHaveCount(1);
  await expect(page.locator('[data-testid="calibration-bucket-item"][data-status="levels"]')).toHaveCount(1);
  await page.getByTestId("calibration-bucket-filter-open").click();
  await expect(items).toHaveCount(2);
  await page.getByTestId("calibration-bucket-filter-all").click();

  // a marker at 4.0 shows the placed photo on hover; a click opens it
  const marker = page.getByTestId("calibration-marker");
  await expect(marker).toHaveCount(1);
  await marker.hover();
  const photos = page.getByTestId("calibration-marker-photos");
  await expect(photos).toBeVisible();
  await expect(photos).toContainText("U2");
  await photos.getByRole("button").first().click();
  await expect(page.getByTestId("calibration-placement-card")).toContainText("Vignette one");
  await expect(page.getByTestId("calibration-placed-at")).toContainText("4.0");

  // placed again: the new value counts, the old one stays
  await page.getByTestId("calibration-ruler").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await db.query(`SELECT value FROM "ScaleRating" WHERE "versionId" = $1 ORDER BY value`, [V])).rows).toEqual([{ value: 4 }, { value: 5 }]);
  await expect(page.locator('[data-testid="calibration-bucket-item"][data-status="placed"]')).toContainText("5.0");

  // a target of the Wanted photos grid narrows the strip
  await page.getByTestId("coverage-U1").click();
  await expect(items).toHaveCount(1);
  await expect(page.getByTestId("calibration-bucket-cell")).toContainText("at the entrance");
  await page.getByTestId("calibration-bucket-cell").click();
  await expect(items).toHaveCount(3);
});
