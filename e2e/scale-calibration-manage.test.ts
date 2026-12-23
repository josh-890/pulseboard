import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Scale calibration — managing the photos (2026-12-23): the Manage view marks photos and removes them from the
// calibration and the collection "Kalibrierung"; untouched ones go at once with an undo, worked ones after a confirmation
// listing what goes, the reference photo of a placed category is protected; the card removes its photo too. Own version
// and own collection (skipped when the database already has a "Kalibrierung" — never touch the user's); media items only read.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-manage-${RUN}`;
const CAT = `e2e-manage-${RUN}`;
const COLL = `${V}-coll`;
const id = (s: string) => `${V}-${s}`;
let previousCurrent: string | null = null;
let media: string[] = [];
let skip = false;

test.describe.configure({ mode: "serial", timeout: 90_000 });

const inCollection = async () => (await db.query<{ m: string }>(`SELECT "mediaItemId" m FROM "MediaCollectionItem" WHERE "collectionId" = $1`, [COLL])).rows.map((r) => r.m).sort();
const profiles = async () => (await db.query<{ m: string }>(`SELECT "mediaItemId" m FROM "ScaleProfile" WHERE "versionId" = $1 AND "mediaItemId" IS NOT NULL`, [V])).rows.map((r) => r.m).sort();

test.beforeAll(async () => {
  await db.connect();
  skip = ((await db.query(`SELECT 1 FROM "MediaCollection" WHERE name = 'Kalibrierung'`)).rowCount ?? 0) > 0;
  if (skip) return;
  media = (await db.query<{ id: string }>(`SELECT id FROM "MediaItem" WHERE variants->>'view_1200' IS NOT NULL AND "sessionId" IS NOT NULL ORDER BY id LIMIT 5`)).rows.map((r) => r.id);
  if (media.length < 5) throw new Error("needs five media items with a view variant");
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent", "frozenAt") VALUES ($1, $1, true, now())`, [V]);
  await db.query(`INSERT INTO "ScaleAttribute" (id, "versionId", key, name, "sortOrder") VALUES ($1, $2, 'E', 'Exposure of her body', 0)`, [id("E"), V]);
  for (const [o, n] of ["covered", "partially uncovered", "naked"].entries()) await db.query(`INSERT INTO "ScaleLevel" (id, "attributeId", ordinal, name) VALUES ($1, $2, $3, $4)`, [id(`E${o}`), id("E"), o, n]);
  await db.query(`INSERT INTO "ScaleCategory" (id, name) VALUES ($1, $2)`, [id("ca"), `${CAT}-a`]);
  await db.query(`INSERT INTO "MediaCollection" (id, name, "updatedAt") VALUES ($1, 'Kalibrierung', now())`, [COLL]);
  // p0, p1, p4 untouched · p2 worked (E 2) · p3 the reference of a placed category
  for (const [i, m] of media.entries()) {
    await db.query(`INSERT INTO "MediaCollectionItem" ("collectionId", "mediaItemId", "sortOrder") VALUES ($1, $2, $3)`, [COLL, m, i]);
    await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, "sortOrder", "categoryId", "mediaItemId") VALUES ($1, $2, 'PLACED', 'Photo', $3, $4, $5)`, [id(`p${i}`), V, 10 + i, i === 3 ? id("ca") : null, m]);
  }
  await db.query(`INSERT INTO "ScaleProfileLevel" ("profileId", "attributeId", "levelId") VALUES ($1, $2, $3)`, [id("p2"), id("E"), id("E2")]);
  await db.query(`INSERT INTO "ScaleRating" (id, "versionId", "profileId", "categoryId", value, "createdAt") VALUES ($1, $2, $3, $4, 3, '2026-01-01')`, [id("r3"), V, id("p3"), id("ca")]);
});

test.afterAll(async () => {
  if (!skip) {
    await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
    await db.query(`DELETE FROM "ScaleCategory" WHERE name LIKE $1`, [`${CAT}%`]);
    await db.query(`DELETE FROM "MediaCollectionItem" WHERE "collectionId" = $1`, [COLL]);
    await db.query(`DELETE FROM "MediaCollection" WHERE id = $1`, [COLL]);
    if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  }
  await db.end();
});

test("Manage: untouched photos go at once with an undo, the reference is protected, worked ones ask first", async ({ page }) => {
  test.skip(skip, "the database has a collection “Kalibrierung” — not touched");
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.getByTestId("calibration-manage-open").click();
  const manage = page.getByTestId("calibration-manage");
  const item = (p: string) => manage.locator(`[data-testid="calibration-manage-item"][data-profile="${id(p)}"]`);
  await expect(manage.getByTestId("calibration-manage-item")).toHaveCount(5);
  await expect(item("p3")).toHaveAttribute("data-kind", "protected");
  await expect(item("p2")).toHaveAttribute("data-kind", "worked");
  await expect(item("p3")).toHaveAttribute("aria-disabled", "true");
  await item("p3").click({ force: true });
  await expect(item("p3")).toHaveAttribute("aria-pressed", "false");

  // two untouched: removed at once, then taken back
  await item("p0").click();
  await item("p1").click();
  await expect(manage.getByTestId("calibration-manage-summary")).toContainText("2 untouched · 0 worked");
  await manage.getByTestId("calibration-manage-remove").click();
  await expect.poll(inCollection).toEqual([media[2], media[3], media[4]].sort());
  await expect.poll(profiles).toEqual([media[2], media[3], media[4]].sort());
  await expect(manage.getByTestId("calibration-manage-item")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await page.getByTestId("calibration-remove-undo").click();
  await expect.poll(inCollection).toEqual([...media].sort());
  await expect.poll(profiles).toEqual([...media].sort());

  // a worked one: the confirmation lists what goes
  await page.getByTestId("calibration-manage-open").click();
  await item("p2").click();
  await manage.getByTestId("calibration-manage-remove").click();
  await expect(manage.getByTestId("calibration-manage-loss")).toContainText("levels E 2");
  await manage.getByTestId("calibration-manage-confirm-remove").click();
  await expect.poll(profiles).toEqual(media.filter((_, i) => i !== 2).sort());
  await expect.poll(inCollection).toEqual(media.filter((_, i) => i !== 2).sort());
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("calibration-remove-undo")).toHaveCount(0);
});

test("the card removes its photo; the reference photo's button is disabled", async ({ page }) => {
  test.skip(skip, "the database has a collection “Kalibrierung” — not touched");
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.locator(`[data-testid="calibration-bucket-item"][data-profile="${id("p3")}"]`).click();
  await expect(page.getByTestId("calibration-card-remove")).toBeDisabled();
  await page.locator(`[data-testid="calibration-bucket-item"][data-profile="${id("p4")}"]`).click();
  await page.getByTestId("calibration-card-remove").click();
  await expect.poll(profiles).not.toContain(media[4]);
  await expect.poll(inCollection).not.toContain(media[4]);
  await expect(page.locator(`[data-testid="calibration-bucket-item"][data-profile="${id("p4")}"]`)).toHaveCount(0);
});
