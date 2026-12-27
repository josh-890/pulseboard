import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Scale calibration — the workbench (2026-12-23). The card: axes first, Details under them, then the category strip —
// every category as a tile, nearest to the photo's levels first (or by value), a click puts the photo in. Compare
// between categories: a name edited in place (Ctrl+Z takes it back), a value typed (Undo takes it back), a level chosen
// in the strip and taken over from the other side, a single photo named into a new category. Own version with vignettes;
// categories are tenant-wide and removed by their prefix.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-workbench-${RUN}`;
const CAT = `e2e-wb-${RUN}`;
const id = (s: string) => `${V}-${s}`;
let previousCurrent: string | null = null;

test.describe.configure({ mode: "serial", timeout: 90_000 });

const rows = async (sql: string, args: unknown[]) => (await db.query(sql, args)).rows;
const level = async (p: string, key: string) =>
  (await rows(`SELECT l.ordinal FROM "ScaleProfileLevel" pl JOIN "ScaleLevel" l ON l.id = pl."levelId" JOIN "ScaleAttribute" a ON a.id = pl."attributeId" WHERE pl."profileId" = $1 AND a.key = $2`, [id(p), key]))[0]?.ordinal ?? 0;
const latest = async (p: string) => (await rows(`SELECT value FROM "ScaleRating" WHERE "profileId" = $1 ORDER BY "createdAt" DESC LIMIT 1`, [id(p)]))[0]?.value;

test.beforeAll(async () => {
  await db.connect();
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent", "frozenAt") VALUES ($1, $1, true, now())`, [V]);
  for (const [i, [key, name, levels]] of ([["E", "Nudity", ["covered", "partially uncovered", "naked"]], ["Z", "Display", ["not in view", "incidental", "shown"]], ["VP", "Pussy", ["not in view / not relevant", "closed"]]] as const).entries()) {
    await db.query(`INSERT INTO "ScaleAttribute" (id, "versionId", key, name, "sortOrder") VALUES ($1, $2, $3, $4, $5)`, [id(key), V, key, name, i]);
    for (const [o, n] of levels.entries()) await db.query(`INSERT INTO "ScaleLevel" (id, "attributeId", ordinal, name) VALUES ($1, $2, $3, $4)`, [id(`${key}${o}`), id(key), o, n]);
  }
  await db.query(`INSERT INTO "ScaleCategory" (id, name) VALUES ($1, $2), ($3, $4), ($5, $6)`, [id("ca"), `${CAT}-a`, id("cb"), `${CAT}-b`, id("cc"), `${CAT}-c`]);
  // A: p0 (reference, E1 Z1) at 3 and p1 (E1 Z2) · B: p2 (E2 Z2) at 5 · p3 alone (E2 Z2) at 4 · C empty
  const ps: [string, string | null, number, number][] = [["p0", "ca", 1, 1], ["p1", "ca", 1, 2], ["p2", "cb", 2, 2], ["p3", null, 2, 2]];
  for (const [i, [p, c, e, z]] of ps.entries()) {
    await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, vignette, "sortOrder", "categoryId") VALUES ($1, $2, 'PLACED', $3, $3, $4, $5)`, [id(p), V, `Vignette ${p}`, 10 + i, c ? id(c) : null]);
    // every photo VP 1 (Z ≤ 2: seen only by the way — the hint shows); the same everywhere, so the fit stays E-only
    await db.query(`INSERT INTO "ScaleProfileLevel" ("profileId", "attributeId", "levelId") VALUES ($1, $2, $3), ($1, $4, $5), ($1, $6, $7)`, [id(p), id("E"), id(`E${e}`), id("Z"), id(`Z${z}`), id("VP"), id("VP1")]);
  }
  await db.query(`INSERT INTO "ScaleRating" (id, "versionId", "profileId", "categoryId", value, "createdAt") VALUES ($1, $2, $3, $4, 3, '2026-01-01'), ($5, $2, $6, $7, 5, '2026-01-01 00:00:01'), ($8, $2, $9, NULL, 4, '2026-01-01 00:00:02')`,
    [id("r0"), V, id("p0"), id("ca"), id("r2"), id("p2"), id("cb"), id("r3"), id("p3")]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
  await db.query(`DELETE FROM "ScaleCategory" WHERE name LIKE $1`, [`${CAT}%`]);
  if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  await db.end();
});

test("the card: Details under the axes, the categories as tiles nearest first, a click puts the photo in", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  const items = page.getByTestId("calibration-bucket-item");
  await expect(items).toHaveCount(4);
  for (let i = 0; i < 4; i++) {
    await items.nth(i).click();
    if ((await page.getByTestId("calibration-placement-card").textContent())?.includes("Vignette p3")) break;
  }
  await expect(page.getByTestId("calibration-placement-card")).toContainText("Vignette p3");

  // VP graded although Z ≤ 2 and nothing happens there: a hint, no lock
  await expect(page.getByTestId("calibration-by-the-way-VP")).toBeVisible();
  await expect(page.getByTestId("calibration-level-VP")).toBeEnabled();

  await page.getByTestId("calibration-details-L").click();
  await expect.poll(async () => (await rows(`SELECT details FROM "ScaleProfile" WHERE id = $1`, [id("p3")]))[0].details).toBe(4);

  const strip = page.getByTestId("calibration-category-strip");
  const tiles = strip.getByTestId("calibration-category-option");
  await page.getByTestId("calibration-category-sort-similar").click();
  // B fits every axis, A differs on E (its photos E1), C has no photo — at the end
  await expect(tiles.nth(0)).toHaveAttribute("data-category", id("cb"));
  await expect(tiles.nth(0).getByTestId("calibration-category-fit")).toHaveText("= all");
  await expect(tiles.nth(1)).toHaveAttribute("data-category", id("ca"));
  await expect(tiles.nth(1).getByTestId("calibration-category-fit")).toHaveText("≠ E");
  await expect(strip.locator(`[data-category="${id("cc")}"]`)).toContainText("no photo yet");
  await page.getByTestId("calibration-category-sort-value").click();
  await expect(tiles.nth(0)).toHaveAttribute("data-category", id("ca"));
  await expect(tiles.nth(1)).toHaveAttribute("data-category", id("cb"));

  await strip.locator(`[data-category="${id("cb")}"]`).click();
  await expect.poll(async () => (await rows(`SELECT "categoryId" FROM "ScaleProfile" WHERE id = $1`, [id("p3")]))[0].categoryId).toBe(id("cb"));
  await expect(strip.getByTestId("calibration-category-current")).toContainText(`${CAT}-b`);

  // in a category, a click on another tile asks first (2026-12-27): Esc keeps it, Move moves, Ctrl+Z takes it back
  const cat = async () => (await rows(`SELECT "categoryId" FROM "ScaleProfile" WHERE id = $1`, [id("p3")]))[0].categoryId;
  const tileA = strip.locator(`[data-testid="calibration-category-option"][data-category="${id("ca")}"]`);
  const ask = strip.getByTestId("calibration-category-ask");
  await tileA.click();
  await expect(ask).toBeVisible();
  await expect(ask).toContainText(`from “${CAT}-b”`);
  await expect(ask.getByTestId("calibration-category-ask-move")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(ask).toHaveCount(0);
  expect(await cat()).toBe(id("cb"));
  await tileA.click();
  await page.keyboard.press("Enter");
  await expect.poll(cat).toBe(id("ca"));
  await expect(page.getByTestId("calibration-card-undo-line")).toContainText(`“${CAT}-b” → “${CAT}-a”`);
  await page.keyboard.press("Control+z");
  await expect.poll(cat).toBe(id("cb"));
  await expect(strip.getByTestId("calibration-category-current")).toContainText(`${CAT}-b`);
  // back alone for the next test
  await strip.getByTestId("calibration-category-clear").click();
  await expect.poll(async () => (await rows(`SELECT "categoryId" FROM "ScaleProfile" WHERE id = $1`, [id("p3")]))[0].categoryId).toBeNull();
  await page.getByTestId("calibration-details-L").click();
  await expect.poll(async () => (await rows(`SELECT details FROM "ScaleProfile" WHERE id = $1`, [id("p3")]))[0].details).toBeNull();
});

test("between categories: rename, type a value, edit and take over levels, undo; a single photo is named into a category", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.getByTestId("calibration-ladder-lineup").click();
  const dialog = page.getByTestId("calibration-compare");
  // A 3.0 | p3 4.0 (B 5.0 after)
  await expect(dialog.getByTestId("calibration-compare-left")).toHaveAttribute("data-photo", id("p0"));
  await expect(dialog.getByTestId("calibration-compare-right")).toHaveAttribute("data-photo", id("p3"));

  // VP seen only by the way on both: the strip marks it
  await expect(dialog.getByTestId("calibration-axis-by-the-way").first()).toBeVisible();

  // rename A in place, Ctrl+Z takes it back
  await dialog.getByTestId("calibration-compare-left-name-edit").click();
  await dialog.getByTestId("calibration-compare-left-name-input").fill(`${CAT}-a2`);
  await dialog.getByTestId("calibration-compare-left-name-input").press("Enter");
  await expect.poll(async () => (await rows(`SELECT name FROM "ScaleCategory" WHERE id = $1`, [id("ca")]))[0].name).toBe(`${CAT}-a2`);
  await expect(dialog.getByTestId("calibration-compare-last-edit")).toContainText(`→ “${CAT}-a2”`);
  await page.keyboard.press("Control+z");
  await expect.poll(async () => (await rows(`SELECT name FROM "ScaleCategory" WHERE id = $1`, [id("ca")]))[0].name).toBe(`${CAT}-a`);

  // type A's value; Undo deletes the new placement
  await dialog.getByTestId("calibration-compare-left-value").fill("3.4");
  await dialog.getByTestId("calibration-compare-left-value").press("Enter");
  await expect.poll(() => latest("p0")).toBe(3.4);
  await expect(dialog.getByTestId("calibration-compare-left-value")).toHaveValue("3.4");
  await dialog.getByTestId("calibration-compare-undo").click();
  await expect.poll(() => latest("p0")).toBe(3);
  await expect(dialog.getByTestId("calibration-compare-left-value")).toHaveValue("3.0");

  // E differs (p0 E1 · p3 E2): the right takes the left's level, then back with Ctrl+Z
  const e = dialog.locator('[data-testid="calibration-axis-diff-row"][data-key="E"]');
  await expect(e).toHaveAttribute("data-change", "up");
  await e.getByTestId("calibration-axis-take-right").click();
  await expect.poll(() => level("p3", "E")).toBe(1);
  await expect(e).toHaveAttribute("data-change", "same");
  await page.keyboard.press("Control+z");
  await expect.poll(() => level("p3", "E")).toBe(2);
  // choose the left photo's Z in the strip
  await dialog.locator('[data-testid="calibration-axis-edit-left"][data-key="Z"]').selectOption("2");
  await expect.poll(() => level("p0", "Z")).toBe(2);
  await expect(dialog.getByTestId("calibration-compare-last-edit")).toContainText("Z 1→2");

  // the single photo on the right is named into a new category; the pair follows it
  await dialog.getByTestId("calibration-compare-right-name-new").click();
  await dialog.getByTestId("calibration-compare-right-name-input").fill(`${CAT}-n`);
  await dialog.getByTestId("calibration-compare-right-name-input").press("Enter");
  await expect.poll(async () => (await rows(`SELECT c.name FROM "ScaleProfile" p JOIN "ScaleCategory" c ON c.id = p."categoryId" WHERE p.id = $1`, [id("p3")]))[0]?.name).toBe(`${CAT}-n`);
  await expect(dialog.getByTestId("calibration-compare-right-name")).toHaveText(`${CAT}-n`);
  await expect(dialog.getByTestId("calibration-compare-right")).toHaveAttribute("data-photo", id("p3"));
});

test("one photo in a category (2026-12-24): Compare opens the single workbench — its axes in place, undo, → Between", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  // after the test before, p3 alone in the category "-n"
  await page.getByTestId("calibration-ladder-row").filter({ hasText: `${CAT}-n` }).getByTestId("calibration-ladder-compare").click();
  const dialog = page.getByTestId("calibration-compare");
  await expect(dialog.getByTestId("calibration-compare-single")).toBeVisible();
  await expect(dialog.getByTestId("calibration-compare-left")).toHaveAttribute("data-photo", id("p3"));
  const e = dialog.locator('[data-testid="calibration-axis-edit-row"][data-key="E"]').getByTestId("calibration-axis-edit-level");
  await e.selectOption("1");
  await expect.poll(() => level("p3", "E")).toBe(1);
  await page.keyboard.press("Control+z");
  await expect.poll(() => level("p3", "E")).toBe(2);
  await dialog.getByTestId("calibration-compare-inside-between").click();
  await expect(dialog.getByTestId("calibration-compare-tab-between")).toHaveAttribute("aria-selected", "true");
});
