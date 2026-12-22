import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Scale calibration — managing the categories (2026-12-22): create, rename and describe in place, delete only an empty
// one, merge one into another (a placed target keeps its value; an unplaced one takes the source's through its
// reference photo). Own version with vignettes; categories are tenant-wide and removed by their prefix.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-cats-${RUN}`;
const CAT = `e2e-cats-${RUN}`;
const id = (s: string) => `${V}-${s}`;
let previousCurrent: string | null = null;

test.describe.configure({ timeout: 90_000 });

const rows = async (sql: string, args: unknown[]) => (await db.query(sql, args)).rows;

test.beforeAll(async () => {
  await db.connect();
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent", "frozenAt") VALUES ($1, $1, true, now())`, [V]);
  await db.query(`INSERT INTO "ScaleCategory" (id, name) VALUES ($1, $2), ($3, $4), ($5, $6)`, [id("a"), `${CAT}-a`, id("b"), `${CAT}-b`, id("c"), `${CAT}-c`]);
  // A: p0 (reference, 3) + p1 · B: p2 (unplaced) · C: empty
  for (const [i, [p, c]] of ([["p0", "a"], ["p1", "a"], ["p2", "b"]] as const).entries()) {
    await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, vignette, "sortOrder", "categoryId") VALUES ($1, $2, 'PLACED', $3, $3, $4, $5)`, [id(p), V, `Vignette ${p}`, 10 + i, id(c)]);
  }
  await db.query(`INSERT INTO "ScaleRating" (id, "versionId", "profileId", "categoryId", value, "createdAt") VALUES ($1, $2, $3, $4, 3, '2026-01-01')`, [id("r0"), V, id("p0"), id("a")]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
  await db.query(`DELETE FROM "ScaleCategory" WHERE name LIKE $1`, [`${CAT}%`]);
  if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  await db.end();
});

test("create, rename, describe, delete an empty one, merge into a placed and into an unplaced category", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.getByTestId("calibration-categories-section").locator("summary").click();
  await page.getByTestId("calibration-categories-search").fill(CAT);
  const row = (c: string) => page.getByTestId("calibration-category-row").and(page.locator(`[data-category="${id(c)}"]`));
  await expect(page.getByTestId("calibration-category-row")).toHaveCount(3);
  await expect(row("a").getByTestId("calibration-category-value")).toHaveText("3.0");
  await expect(row("a").getByTestId("calibration-category-count")).toHaveText("2 photos");

  // + New
  await page.getByTestId("calibration-categories-new").click();
  await page.getByTestId("calibration-categories-new-name").fill(`${CAT}-new`);
  await page.getByTestId("calibration-categories-new-name").press("Enter");
  await expect.poll(async () => (await rows(`SELECT count(*)::int AS n FROM "ScaleCategory" WHERE name = $1`, [`${CAT}-new`]))[0].n).toBe(1);
  const created = (await rows(`SELECT id FROM "ScaleCategory" WHERE name = $1`, [`${CAT}-new`]))[0].id as string;

  // rename and describe in place
  await row("c").getByTestId("calibration-category-name").click();
  await page.getByTestId("calibration-category-name-input").fill(`${CAT}-c2`);
  await page.getByTestId("calibration-category-name-input").press("Enter");
  await expect.poll(async () => (await rows(`SELECT name FROM "ScaleCategory" WHERE id = $1`, [id("c")]))[0].name).toBe(`${CAT}-c2`);
  await row("a").getByTestId("calibration-category-description").click();
  await page.getByTestId("calibration-category-description-input").fill("outer labia slightly open, hands out of view");
  await page.getByTestId("calibration-category-description-input").press("Enter");
  await expect.poll(async () => (await rows(`SELECT description FROM "ScaleCategory" WHERE id = $1`, [id("a")]))[0].description).toBe("outer labia slightly open, hands out of view");
  await expect(row("a")).toContainText("outer labia slightly open");

  // delete: only the empty one
  await expect(row("a").getByTestId("calibration-category-delete")).toBeDisabled();
  await row("c").getByTestId("calibration-category-delete").click();
  await expect.poll(async () => (await rows(`SELECT count(*)::int AS n FROM "ScaleCategory" WHERE id = $1`, [id("c")]))[0].n).toBe(0);

  // merge B (unplaced) into A (placed): A keeps 3.0
  await row("b").getByTestId("calibration-category-merge").click();
  await page.getByTestId("calibration-category-merge-target").selectOption(id("a"));
  await expect(page.getByTestId("calibration-category-merge-preview")).toContainText("keeps its value 3.0");
  await page.getByTestId("calibration-category-merge-confirm").click();
  await expect.poll(async () => (await rows(`SELECT "categoryId" FROM "ScaleProfile" WHERE id = $1`, [id("p2")]))[0].categoryId).toBe(id("a"));
  await expect.poll(async () => (await rows(`SELECT count(*)::int AS n FROM "ScaleCategory" WHERE id = $1`, [id("b")]))[0].n).toBe(0);
  await expect(row("a").getByTestId("calibration-category-count")).toHaveText("3 photos");

  // merge A (placed) into the new, empty one: it takes 3.0 through A's reference photo
  await row("a").getByTestId("calibration-category-merge").click();
  await page.getByTestId("calibration-category-merge-target").selectOption(created);
  await expect(page.getByTestId("calibration-category-merge-preview")).toContainText("takes the value 3.0");
  await page.getByTestId("calibration-category-merge-confirm").click();
  await expect.poll(() => rows(`SELECT "profileId", value FROM "ScaleRating" WHERE "categoryId" = $1`, [created])).toEqual([{ profileId: id("p0"), value: 3 }]);
  const nrow = page.getByTestId("calibration-category-row").and(page.locator(`[data-category="${created}"]`));
  await expect(nrow.getByTestId("calibration-category-count")).toHaveText("3 photos");
  await expect(nrow.getByTestId("calibration-category-value")).toHaveText("3.0");
  await expect(page.getByTestId("calibration-category-row")).toHaveCount(1);
});
