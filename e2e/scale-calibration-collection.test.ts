import "dotenv/config";
import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Scale calibration v2.1, round 4 (2026-12-21): the photos of the collection "Kalibrierung" are taken into the current
// version on a click; the coverage counts a photo once its levels are set. Runs on its own version and a temporary
// collection (skipped when a real "Kalibrierung" exists on this database).

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-coll-${RUN}`;
const id = (s: string) => `${V}-${s}`;
const COLL = randomUUID();
let previousCurrent: string | null = null;
let skip = false;

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  skip = (await db.query(`SELECT 1 FROM "MediaCollection" WHERE name = 'Kalibrierung'`)).rowCount! > 0;
  if (skip) return;
  const media = (await db.query<{ id: string }>(`SELECT id FROM "MediaItem" ORDER BY "createdAt" LIMIT 1`)).rows[0];
  if (!media) { skip = true; return; }
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent", "frozenAt") VALUES ($1, $1, true, now())`, [V]);
  for (const [i, [k, name, levels]] of ([["E", "Exposure of her body", ["covered", "partially uncovered", "naked"]], ["VP", "Pussy — what is seen", ["not in view", "natural", "apart", "gaping"]], ["Z", "Display", ["not in view", "hinted", "incidental", "shown"]]] as const).entries()) {
    await db.query(`INSERT INTO "ScaleAttribute" (id, "versionId", key, name, "sortOrder") VALUES ($1, $2, $3, $4, $5)`, [id(k), V, k, name, i]);
    for (const [o, n] of levels.entries()) await db.query(`INSERT INTO "ScaleLevel" (id, "attributeId", ordinal, name) VALUES ($1, $2, $3, $4)`, [id(`${k}${o}`), id(k), o, n]);
  }
  await db.query(`INSERT INTO "MediaCollection" (id, name, "updatedAt") VALUES ($1, 'Kalibrierung', now())`, [COLL]);
  await db.query(`INSERT INTO "MediaCollectionItem" ("collectionId", "mediaItemId") VALUES ($1, $2)`, [COLL, media.id]);
});

test.afterAll(async () => {
  if (!skip) {
    await db.query(`DELETE FROM "MediaCollectionItem" WHERE "collectionId" = $1`, [COLL]);
    await db.query(`DELETE FROM "MediaCollection" WHERE id = $1`, [COLL]);
    await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
    if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  }
  await db.end();
});

test("a collection photo is taken on a click, and counts in the coverage once its levels are set", async ({ page }) => {
  test.skip(skip, "a real collection \"Kalibrierung\" exists here, or there is no photo");
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await expect(page.getByTestId("coverage-VP2-Z3")).toContainText("0/2");
  await expect(page.getByTestId("coverage-VP5-Z3")).toHaveAttribute("data-asked", "false");
  await page.getByTestId("calibration-collection-take").click();
  await expect(page.getByTestId("calibration-placement-card")).toBeVisible();
  await expect(page.getByTestId("calibration-collection")).toContainText("All photos");
  await page.getByTestId("calibration-level-E").selectOption("2");
  await page.getByTestId("calibration-level-VP").selectOption("2");
  // Z 0: seen only by the way — outside the core
  await expect(page.getByTestId("coverage-VP-outside")).toContainText("1");
  await page.getByTestId("calibration-level-Z").selectOption("3");
  await expect(page.getByTestId("coverage-VP2-Z3")).toContainText("1/2");
  await expect(page.getByTestId("coverage-VP-outside")).toHaveCount(0);
  await expect.poll(async () => (await db.query(`SELECT count(*)::int AS n FROM "ScaleProfileLevel" pl JOIN "ScaleProfile" p ON p.id = pl."profileId" WHERE p."versionId" = $1`, [V])).rows[0].n).toBe(3);
});
