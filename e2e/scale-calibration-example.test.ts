import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Scale calibration round 4 (2026-12-21): a placed photo as an example — a category found or created on the card (with
// the boundary it exemplifies), a note and its Details are saved at once; the strip narrows by category; the categories
// cross-check lists the category with its placements and the boundary's position. Own version, two vignettes, one
// boundary profile; the categories are tenant-wide and removed by their prefix.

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

  // the cross-check
  const row = page.getByTestId("calibration-category-row").filter({ hasText: CAT });
  await expect(row).toContainText("1/2 placed");
  await expect(row).toContainText("median 3.0");
});
