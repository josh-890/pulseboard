import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Scale calibration — the photo viewer (2026-12-22): a double-click on a calibration photo opens it full screen (read
// only, zoomable); no key reaches the page behind it; Esc closes only the viewer (Compare stays open). Own version with
// three placed photos of existing media items (only read); categories are tenant-wide and removed by their prefix.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-viewer-${RUN}`;
const CAT = `e2e-view-${RUN}`;
const id = (s: string) => `${V}-${s}`;
let previousCurrent: string | null = null;

test.describe.configure({ mode: "serial", timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  const media = (await db.query<{ id: string }>(`SELECT id FROM "MediaItem" WHERE variants->>'view_1200' IS NOT NULL ORDER BY id LIMIT 3`)).rows.map((r) => r.id);
  if (media.length < 3) throw new Error("needs three media items with a view variant");
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent", "frozenAt") VALUES ($1, $1, true, now())`, [V]);
  await db.query(`INSERT INTO "ScaleAttribute" (id, "versionId", key, name, "sortOrder") VALUES ($1, $2, 'E', 'Exposure of her body', 0)`, [id("E"), V]);
  for (const [o, n] of ["covered", "partially uncovered", "naked"].entries()) await db.query(`INSERT INTO "ScaleLevel" (id, "attributeId", ordinal, name) VALUES ($1, $2, $3, $4)`, [id(`E${o}`), id("E"), o, n]);
  await db.query(`INSERT INTO "ScaleCategory" (id, name) VALUES ($1, $2)`, [id("ca"), `${CAT}-a`]);
  for (const [i, p] of ["p0", "p1", "p2"].entries()) {
    await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, "sortOrder", "categoryId", "mediaItemId") VALUES ($1, $2, 'PLACED', $3, $4, $5, $6)`, [id(p), V, `Photo ${p}`, 10 + i, id("ca"), media[i]]);
    await db.query(`INSERT INTO "ScaleProfileLevel" ("profileId", "attributeId", "levelId") VALUES ($1, $2, $3)`, [id(p), id("E"), id(`E${Math.min(i + 1, 2)}`)]);
  }
  await db.query(`INSERT INTO "ScaleRating" (id, "versionId", "profileId", "categoryId", value, "createdAt") VALUES ($1, $2, $3, $4, 3, '2026-01-01')`, [id("r0"), V, id("p0"), id("ca")]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
  await db.query(`DELETE FROM "ScaleCategory" WHERE name LIKE $1`, [`${CAT}%`]);
  if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  await db.end();
});

test("double-click on the card's photo opens the viewer, Esc closes it", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.getByTestId("calibration-bucket-item").first().click();
  const viewer = page.getByTestId("calibration-viewer");
  await expect(viewer).toHaveCount(0);
  await page.getByTestId("calibration-placement-photo").dblclick();
  await expect(viewer).toBeVisible();
  await expect(viewer.locator("img").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  await expect(page.getByTestId("calibration-placement-card")).toBeVisible();

  // from the ladder too; the close button closes
  await page.getByTestId("calibration-ladder-photo").first().dblclick();
  await expect(viewer).toBeVisible();
  await viewer.getByTestId("calibration-viewer-close").click();
  await expect(viewer).toHaveCount(0);
});

test("from Compare: keys do not reach Compare, Esc closes only the viewer", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.getByTestId("calibration-ladder-row").filter({ hasText: `${CAT}-a` }).getByTestId("calibration-ladder-compare").click();
  const compare = page.getByTestId("calibration-compare");
  await expect(compare.getByTestId("calibration-compare-right")).toHaveAttribute("data-photo", id("p1"));

  await compare.getByTestId("calibration-compare-left").locator("img").dblclick();
  const viewer = page.getByTestId("calibration-viewer");
  await expect(viewer).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  await expect(compare).toBeVisible();
  await expect(compare.getByTestId("calibration-compare-right")).toHaveAttribute("data-photo", id("p1"));
});

test("browsing (2026-12-24): ←/→ go through the row the photo was opened in, Enter / Assess put it on the card", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  const bucket = (p: string) => page.locator(`[data-testid="calibration-bucket-item"][data-profile="${id(p)}"]`);
  const viewer = page.getByTestId("calibration-viewer");

  // the bucket: all three in its order, stops at the end
  const order = await page.getByTestId("calibration-bucket-item").evaluateAll((els) => els.map((e) => e.getAttribute("data-profile")!));
  expect(order).toHaveLength(3);
  await page.locator(`[data-testid="calibration-bucket-item"][data-profile="${order[0]}"]`).dblclick();
  await expect(viewer).toHaveAttribute("data-photo", order[0]);
  await expect(viewer.getByTestId("calibration-viewer-position")).toHaveText("1 / 3");
  await expect(viewer.getByTestId("calibration-viewer-prev")).toBeDisabled();
  await page.keyboard.press("ArrowRight");
  await expect(viewer).toHaveAttribute("data-photo", order[1]);
  await viewer.getByTestId("calibration-viewer-next").click();
  await expect(viewer).toHaveAttribute("data-photo", order[2]);
  await page.keyboard.press("ArrowRight");
  await expect(viewer).toHaveAttribute("data-photo", order[2]);
  await expect(viewer.getByTestId("calibration-viewer-position")).toHaveText("3 / 3");
  // Enter: the photo shown goes on the card
  await page.keyboard.press("Enter");
  await expect(viewer).toHaveCount(0);
  await expect(page.locator(`[data-testid="calibration-bucket-item"][data-profile="${order[2]}"]`)).toHaveAttribute("aria-current", "true");

  // from Compare: browse the category, Assess closes Compare too
  await page.getByTestId("calibration-ladder-row").filter({ hasText: `${CAT}-a` }).getByTestId("calibration-ladder-compare").click();
  const compare = page.getByTestId("calibration-compare");
  await compare.getByTestId("calibration-compare-right").locator("img").dblclick();
  await expect(viewer).toHaveAttribute("data-photo", id("p1"));
  await page.keyboard.press("ArrowLeft");
  await expect(viewer).toHaveAttribute("data-photo", id("p0"));
  await viewer.getByTestId("calibration-viewer-assess").click();
  await expect(viewer).toHaveCount(0);
  await expect(compare).toHaveCount(0);
  await expect(bucket("p0")).toHaveAttribute("aria-current", "true");
});
