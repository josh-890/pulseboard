import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Scale calibration v2, round 4 (2026-12-21): a placed profile (here a vignette) is set on the ruler with the arrow keys
// and taken with Enter; a corrected level is saved at once; Backspace takes the value back. Runs on its own version.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-place-${RUN}`;
const id = (s: string) => `${V}-${s}`;
let previousCurrent: string | null = null;

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent", "frozenAt") VALUES ($1, $1, true, now())`, [V]);
  await db.query(`INSERT INTO "ScaleAttribute" (id, "versionId", key, name, "sortOrder") VALUES ($1, $2, 'Z', 'Putting on display', 0)`, [id("Z"), V]);
  for (const [o, n] of ["lets it be seen", "shows", "exposes"].entries()) await db.query(`INSERT INTO "ScaleLevel" (id, "attributeId", ordinal, name) VALUES ($1, $2, $3, $4)`, [id(`Z${o}`), id("Z"), o, n]);
  await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, vignette, "sortOrder") VALUES ($1, $2, 'PLACED', 'Test vignette', 'She shows herself on a test stage', 0)`, [id("p"), V]);
  await db.query(`INSERT INTO "ScaleProfileLevel" ("profileId", "attributeId", "levelId") VALUES ($1, $2, $3)`, [id("p"), id("Z"), id("Z1")]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
  if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  await db.end();
});

test("a vignette is placed on the ruler, a level corrected, the value taken and taken back", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await expect(page.getByTestId("calibration-placement-card")).toContainText("She shows herself on a test stage");
  // correct Z: shows → exposes
  await page.getByTestId("calibration-level-Z").selectOption("2");
  await expect.poll(async () => (await db.query(`SELECT l.ordinal FROM "ScaleProfileLevel" pl JOIN "ScaleLevel" l ON l.id = pl."levelId" WHERE pl."profileId" = $1`, [id("p")])).rows).toEqual([{ ordinal: 2 }]);
  // the ruler: the first arrow starts at 5.0, Shift+→ adds 0.5
  const ruler = page.getByTestId("calibration-ruler");
  await ruler.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.getByTestId("calibration-placement-value")).toHaveText("5.5");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await db.query(`SELECT value FROM "ScaleRating" WHERE "versionId" = $1`, [V])).rows).toEqual([{ value: 5.5 }]);
  await expect(page.getByTestId("calibration-round-4")).toContainText("1 /");
  // Backspace takes it back
  await page.locator("body").press("Backspace");
  await expect.poll(async () => (await db.query(`SELECT count(*)::int AS n FROM "ScaleRating" WHERE "versionId" = $1`, [V])).rows[0].n).toBe(0);
});
