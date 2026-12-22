import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Scale calibration round 4 (2026-12-21): a placed photo as an example — a category found or created on the card (with
// the boundary it exemplifies), a note and its Details are saved at once; the strip narrows by category. The value
// belongs to the category: creating it on a placed photo brings the photo's value along; a second photo joins and takes
// it (moved by Details); placing the second photo places the category by it; its reference photo leaving → "place
// again". The ladder lists it all. Own version, two vignettes, one boundary profile; the categories are tenant-wide and
// removed by their prefix.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-example-${RUN}`;
const CAT = `e2e-cat-${RUN}`;
const id = (s: string) => `${V}-${s}`;
let previousCurrent: string | null = null;
let boundaryId = "";

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  boundaryId = (await db.query<{ id: string }>(`SELECT id FROM "IntensitySphereBoundary" ORDER BY value LIMIT 1`)).rows[0]!.id;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent", "frozenAt") VALUES ($1, $1, true, now())`, [V]);
  await db.query(`INSERT INTO "ScaleAttribute" (id, "versionId", key, name, "sortOrder") VALUES ($1, $2, 'E', 'Exposure of her body', 0)`, [id("E"), V]);
  for (const [o, n] of ["covered", "partially uncovered", "naked"].entries()) await db.query(`INSERT INTO "ScaleLevel" (id, "attributeId", ordinal, name) VALUES ($1, $2, $3, $4)`, [id(`E${o}`), id("E"), o, n]);
  await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, vignette, "sortOrder", "boundaryId") VALUES ($1, $2, 'BOUNDARY', 'Nudity', 'Naked', 0, $3)`, [id("b"), V, boundaryId]);
  for (const [i, v] of ["Vignette one", "Vignette two"].entries()) {
    await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, vignette, "sortOrder") VALUES ($1, $2, 'PLACED', $3, $3, $4)`, [id(`p${i}`), V, v, 10 + i]);
  }
  await db.query(`INSERT INTO "ScaleRating" (id, "versionId", "profileId", value) VALUES ($1, $2, $3, 3)`, [id("r0"), V, id("p0")]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
  await db.query(`DELETE FROM "ScaleCategory" WHERE name LIKE $1`, [`${CAT}%`]);
  if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  await db.end();
});

test("a photo gets a category with its boundary, a note and Details; the strip narrows and the cross-check lists it", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.getByTestId("calibration-bucket-item").first().click();
  await expect(page.getByTestId("calibration-placement-card")).toContainText("Vignette one");

  // create a category on the spot, exemplifying the boundary
  const input = page.getByTestId("calibration-category");
  await input.fill(CAT);
  await page.getByTestId("calibration-category-boundary").selectOption(boundaryId);
  await page.getByTestId("calibration-category-create").click();
  await expect.poll(async () => (await db.query(`SELECT c.name, c."boundaryId" FROM "ScaleProfile" p JOIN "ScaleCategory" c ON c.id = p."categoryId" WHERE p.id = $1`, [id("p0")])).rows)
    .toEqual([{ name: CAT, boundaryId }]);
  await expect(page.getByTestId("calibration-example")).toContainText("Exemplifies Nudity");

  await page.getByTestId("calibration-note").fill("fingers hold open, calm pose");
  await page.getByTestId("calibration-note").press("Enter");
  await page.getByTestId("calibration-details-XL").click();
  await expect.poll(async () => (await db.query(`SELECT note, details FROM "ScaleProfile" WHERE id = $1`, [id("p0")])).rows[0])
    .toEqual({ note: "fingers hold open, calm pose", details: 5 });

  // the strip narrows by category
  await page.getByTestId("calibration-bucket-category").selectOption({ label: CAT });
  await expect(page.getByTestId("calibration-bucket-item")).toHaveCount(1);
  await page.getByTestId("calibration-bucket-category").selectOption("none");
  await expect(page.getByTestId("calibration-bucket-item")).toHaveCount(1);
  await page.getByTestId("calibration-bucket-category").selectOption("");

  // the second photo takes the existing category by typing
  await page.locator('[data-testid="calibration-bucket-item"]').nth(1).click();
  await expect(page.getByTestId("calibration-placement-card")).toContainText("Vignette two");
  await expect(page.getByTestId("calibration-category")).toHaveValue("");
  await page.getByTestId("calibration-category").fill(CAT.slice(0, 12));
  await page.getByTestId("calibration-category").press("Enter");
  await expect.poll(async () => (await db.query(`SELECT count(*)::int AS n FROM "ScaleProfile" p JOIN "ScaleCategory" c ON c.id = p."categoryId" WHERE c.name = $1`, [CAT])).rows[0].n).toBe(2);

  // the value belongs to the category: p0's own 3 came along when the category was made on it
  await expect.poll(async () => (await db.query(`SELECT r.value FROM "ScaleRating" r JOIN "ScaleCategory" c ON c.id = r."categoryId" WHERE c.name = $1`, [CAT])).rows).toEqual([{ value: 3 }]);
  await expect(page.getByTestId("calibration-unit")).toContainText(`You place the category “${CAT}”`);
  await expect(page.getByTestId("calibration-unit")).toContainText("placed by another photo");
  // the ladder: one row, both photos, p0 the reference
  const row = page.getByTestId("calibration-ladder-row").filter({ hasText: CAT });
  await expect(row).toContainText("2 photos");
  await expect(row).toContainText("3.0");
  await expect(row.locator('[data-reference="true"]')).toHaveCount(1);

  // placing the second photo places the category by it
  await page.getByTestId("calibration-ruler").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("calibration-placement-value")).toHaveText("5.0");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await db.query(`SELECT r."profileId", r.value FROM "ScaleRating" r JOIN "ScaleCategory" c ON c.id = r."categoryId" WHERE c.name = $1 ORDER BY r."createdAt"`, [CAT])).rows)
    .toEqual([{ profileId: id("p0"), value: 3 }, { profileId: id("p1"), value: 5 }]);
  await expect(row).toContainText("5.0");
  await expect(row).not.toContainText("own placements");
  await page.getByTestId("calibration-history").check();
  await expect(row).toContainText("own placements 3.0–5.0");

  // the reference photo leaves: the judgment goes with it, the category is to be placed again
  await page.getByTestId("calibration-ladder-photo").and(page.locator('[data-reference="true"]')).click();
  await expect(page.getByTestId("calibration-placement-card")).toContainText("Vignette two");
  await page.getByTestId("calibration-category-clear").click();
  await expect(page.getByTestId("calibration-ladder-again").filter({ hasText: CAT })).toContainText("5.0");
  await expect(page.getByTestId("calibration-ladder-row").filter({ hasText: "single photo" })).toContainText("5.0");
});
