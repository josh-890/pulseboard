import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Scale calibration — the compare workspace (2026-12-22). Inside a category: the reference photo against each of its
// photos (←/→), the axis strip, "make reference" at the photo's own value (no value changes), moving a photo out.
// Between categories: the line-up, picking a pair, cycling one side, swapping the values (X) and a nudge. History off
// hides the evidence. Own version with vignettes; categories are tenant-wide and removed by their prefix.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-compare-${RUN}`;
const CAT = `e2e-cmp-${RUN}`;
const id = (s: string) => `${V}-${s}`;
let previousCurrent: string | null = null;

test.describe.configure({ mode: "serial", timeout: 90_000 });

const rows = async (sql: string, args: unknown[]) => (await db.query(sql, args)).rows;

test.beforeAll(async () => {
  await db.connect();
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent", "frozenAt") VALUES ($1, $1, true, now())`, [V]);
  await db.query(`INSERT INTO "ScaleAttribute" (id, "versionId", key, name, "sortOrder") VALUES ($1, $2, 'E', 'Exposure of her body', 0)`, [id("E"), V]);
  for (const [o, n] of ["covered", "partially uncovered", "naked"].entries()) await db.query(`INSERT INTO "ScaleLevel" (id, "attributeId", ordinal, name) VALUES ($1, $2, $3, $4)`, [id(`E${o}`), id("E"), o, n]);
  await db.query(`INSERT INTO "ScaleCategory" (id, name) VALUES ($1, $2), ($3, $4)`, [id("ca"), `${CAT}-a`, id("cb"), `${CAT}-b`]);
  // p0 p1 p2 in A (p0 the reference at 3), p3 in B (at 5), p4 alone (at 4)
  const ps: [string, string | null, number | null, number][] = [["p0", "ca", 3, 1], ["p1", "ca", 5, 2], ["p2", "ca", null, 1], ["p3", "cb", null, 2], ["p4", null, null, 1]];
  for (const [i, [p, c, d, e]] of ps.entries()) {
    await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, vignette, "sortOrder", "categoryId", details) VALUES ($1, $2, 'PLACED', $3, $3, $4, $5, $6)`, [id(p), V, `Vignette ${p}`, 10 + i, c ? id(c) : null, d]);
    await db.query(`INSERT INTO "ScaleProfileLevel" ("profileId", "attributeId", "levelId") VALUES ($1, $2, $3)`, [id(p), id("E"), id(`E${e}`)]);
  }
  // a fixed old time: the column has no time zone and the database's now() is local — the app's placements must come later
  await db.query(`INSERT INTO "ScaleRating" (id, "versionId", "profileId", "categoryId", value, "createdAt") VALUES ($1, $2, $3, $4, 3, '2026-01-01'), ($5, $2, $6, $7, 5, '2026-01-01 00:00:01'), ($8, $2, $9, NULL, 4, '2026-01-01 00:00:02')`,
    [id("r0"), V, id("p0"), id("ca"), id("r3"), id("p3"), id("cb"), id("r4"), id("p4")]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
  await db.query(`DELETE FROM "ScaleCategory" WHERE name LIKE $1`, [`${CAT}%`]);
  if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  await db.end();
});

test("inside a category: reference against each photo, make reference keeps the values, move a photo out", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.getByTestId("calibration-ladder-row").filter({ hasText: `${CAT}-a` }).getByTestId("calibration-ladder-compare").click();

  const dialog = page.getByTestId("calibration-compare");
  await expect(dialog.getByTestId("calibration-compare-inside")).toBeVisible();
  await expect(dialog.getByTestId("calibration-compare-left")).toHaveAttribute("data-photo", id("p0"));
  await expect(dialog.getByTestId("calibration-compare-right")).toHaveAttribute("data-photo", id("p1"));
  await expect(dialog.locator('[data-testid="calibration-axis-diff-row"][data-key="E"]')).toHaveAttribute("data-change", "up");
  await expect(dialog.getByTestId("calibration-axis-diff-details")).toHaveAttribute("data-change", "up");
  await expect(dialog.getByTestId("calibration-axis-diff-details")).toContainText("XL");
  // the level texts of both sides, mirrored; an equal axis shows its text once
  await expect(dialog.locator('[data-testid="calibration-axis-diff-row"][data-key="E"]')).toContainText("partially uncovered");
  await expect(dialog.locator('[data-testid="calibration-axis-diff-row"][data-key="E"]')).toContainText("naked");
  // p1 = 3 + δ(XL) − δ(M) = 3.6
  await expect(dialog.getByTestId("calibration-compare-right")).toContainText("3.6");

  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByTestId("calibration-compare-right")).toHaveAttribute("data-photo", id("p2"));
  await expect(dialog.getByTestId("calibration-axis-diff")).toHaveAttribute("data-changed", "0");
  await expect(dialog.locator('[data-testid="calibration-axis-diff-row"][data-key="E"]')).toHaveText(/E = partially uncovered/);
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByTestId("calibration-compare-right")).toHaveAttribute("data-photo", id("p1"));

  // p1 becomes the reference at its own 3.6: the ★ moves, p0 keeps 3.0
  await dialog.getByTestId("calibration-compare-make-reference").click();
  await expect.poll(() => rows(`SELECT "profileId", value, "categoryId" FROM "ScaleRating" WHERE "versionId" = $1 AND "profileId" = $2`, [V, id("p1")])).toEqual([{ profileId: id("p1"), value: 3.6, categoryId: id("ca") }]);
  await expect(dialog.getByTestId("calibration-compare-left")).toHaveAttribute("data-photo", id("p1"));
  await expect(dialog.getByTestId("calibration-compare-right")).toHaveAttribute("data-photo", id("p0"));
  await expect(dialog.getByTestId("calibration-compare-right")).toContainText("3.0");

  // p0 moves to B
  await dialog.getByTestId("calibration-compare-move").selectOption(id("cb"));
  await expect.poll(async () => (await rows(`SELECT "categoryId" FROM "ScaleProfile" WHERE id = $1`, [id("p0")]))[0].categoryId).toBe(id("cb"));
  await expect(dialog.getByTestId("calibration-compare-right")).toHaveAttribute("data-photo", id("p2"));
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("between categories: line-up, a pair, cycling one side, swap and nudge; History shows the evidence", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.getByTestId("calibration-ladder-lineup").click();

  const dialog = page.getByTestId("calibration-compare");
  const items = dialog.getByTestId("calibration-lineup-item");
  await expect(items).toHaveCount(3); // A 3.6 · p4 4.0 · B 5.0
  await expect(items.nth(0)).toHaveAttribute("data-unit", id("ca"));
  await items.nth(2).click(); // B replaces A → p4 | B
  await items.nth(0).click(); // A replaces p4 → A | B
  await expect(items.nth(0)).toHaveAttribute("data-side", "L");
  await expect(items.nth(2)).toHaveAttribute("data-side", "R");
  await expect(dialog.getByTestId("calibration-compare-left")).toHaveAttribute("data-photo", id("p1"));
  await expect(dialog.getByTestId("calibration-compare-right")).toHaveAttribute("data-photo", id("p3"));
  await expect(dialog.getByTestId("calibration-compare-relation")).toHaveText("<");

  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByTestId("calibration-compare-right")).toHaveAttribute("data-photo", id("p0"));
  await expect(dialog.locator('[data-testid="calibration-axis-diff-row"][data-key="E"]')).toHaveAttribute("data-change", "down");

  // X swaps the values through both reference photos
  await page.keyboard.press("x");
  await expect.poll(() => rows(`SELECT "profileId", value FROM "ScaleRating" WHERE "versionId" = $1 ORDER BY "createdAt" DESC LIMIT 2`, [V]))
    .toEqual(expect.arrayContaining([{ profileId: id("p1"), value: 5 }, { profileId: id("p3"), value: 3.6 }]));
  await expect(dialog.getByTestId("calibration-compare-relation")).toHaveText(">");

  await dialog.getByTestId("calibration-compare-right-up").click();
  await expect.poll(async () => (await rows(`SELECT value FROM "ScaleRating" WHERE "versionId" = $1 AND "profileId" = $2 ORDER BY "createdAt" DESC LIMIT 1`, [V, id("p3")]))[0].value).toBe(3.7);

  await page.keyboard.press("Escape");
  // History off: no evidence; on: B's own placements (p0 3.0, p3 3.7)
  const b = page.getByTestId("calibration-ladder-row").filter({ hasText: `${CAT}-b` });
  await expect(b).not.toContainText("own placements");
  await page.getByTestId("calibration-history").check();
  await expect(b).toContainText("own placements 3.0–3.7");
});
