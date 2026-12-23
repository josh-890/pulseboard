import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";
import { VP_LEVELS } from "../src/lib/scale-anchors";

// Scale calibration — VP opening stages with anatomy anchors (2026-12-22): a placed photo at VP 1–3 shows the stage's
// three anchors (covering · taut inner · slack inner) with their signs and example photos; "this photo" marks it as an
// anchor's example (at most two per stage and anchor); a change of its VP stage drops the example with a notice; from
// stage 4 no anchors. Own version with vignettes.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-anchors-${RUN}`;
const id = (s: string) => `${V}-${s}`;
let previousCurrent: string | null = null;

test.describe.configure({ mode: "serial", timeout: 90_000 });

const examples = async (profile: string) =>
  (await db.query(`SELECT e.anchor, l.ordinal FROM "ScaleLevelExample" e JOIN "ScaleLevel" l ON l.id = e."levelId" WHERE e."profileId" = $1`, [profile])).rows;

test.beforeAll(async () => {
  await db.connect();
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent", "frozenAt") VALUES ($1, $1, true, now())`, [V]);
  await db.query(`INSERT INTO "ScaleAttribute" (id, "versionId", key, name, "sortOrder") VALUES ($1, $2, 'VP', 'Pussy — how far opened', 0)`, [id("VP"), V]);
  for (const [o, n] of VP_LEVELS.entries()) await db.query(`INSERT INTO "ScaleLevel" (id, "attributeId", ordinal, name) VALUES ($1, $2, $3, $4)`, [id(`VP${o}`), id("VP"), o, n]);
  for (const i of [0, 1, 2]) {
    await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, vignette, "sortOrder") VALUES ($1, $2, 'PLACED', $3, $3, $4)`, [id(`p${i}`), V, `Vignette ${i}`, 10 + i]);
    await db.query(`INSERT INTO "ScaleProfileLevel" ("profileId", "attributeId", "levelId") VALUES ($1, $2, $3)`, [id(`p${i}`), id("VP"), id("VP3")]);
  }
  // "covering" at stage 3 is full already: p1 and p2
  for (const i of [1, 2]) await db.query(`INSERT INTO "ScaleLevelExample" (id, "levelId", "profileId", anchor) VALUES ($1, $2, $3, 'G1')`, [id(`e${i}`), id("VP3"), id(`p${i}`)]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
  if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  await db.end();
});

test("the anchors of a stage: mark an example, a full anchor refuses, a stage change drops it", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  // the strip's order is shuffled: open the photo without an example
  const items = page.getByTestId("calibration-bucket-item");
  await expect(items).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    await items.nth(i).click();
    if ((await page.getByTestId("calibration-placement-card").textContent())?.includes("Vignette 0")) break;
  }
  await expect(page.getByTestId("calibration-placement-card")).toContainText("Vignette 0");

  const anchors = page.getByTestId("calibration-anchors-VP");
  const anchor = (k: string) => anchors.getByTestId("calibration-anchor").and(page.locator(`[data-anchor="${k}"]`));
  await expect(anchors.getByTestId("calibration-anchor")).toHaveCount(3);
  await expect(anchor("G1").getByTestId("calibration-anchor-example")).toHaveCount(2);
  await expect(anchor("G1").getByTestId("calibration-anchor-mark")).toBeDisabled();
  await expect(anchor("G2")).toContainText("the groove between them");

  await anchor("G2").getByTestId("calibration-anchor-mark").click();
  await expect.poll(() => examples(id("p0"))).toEqual([{ anchor: "G2", ordinal: 3 }]);
  await expect(anchor("G2").getByTestId("calibration-anchor-mark")).toHaveText("✓ example");
  await expect(anchor("G2").getByTestId("calibration-anchor-example")).toHaveCount(1);

  // another anchor moves the mark (one per photo and axis)
  await anchor("G3").getByTestId("calibration-anchor-mark").click();
  await expect.poll(() => examples(id("p0"))).toEqual([{ anchor: "G3", ordinal: 3 }]);
  await expect(anchor("G2").getByTestId("calibration-anchor-example")).toHaveCount(0);

  // stage 4: no anchors, the example is dropped
  await page.getByTestId("calibration-level-VP").selectOption("4");
  await expect(page.getByTestId("calibration-notice")).toContainText("VP 3 · G3");
  await expect.poll(() => examples(id("p0"))).toEqual([]);
  await expect(anchors).toHaveCount(0);
  // the other photos' examples stay
  await expect.poll(() => examples(id("p1"))).toEqual([{ anchor: "G1", ordinal: 3 }]);
});

test("the anchor guide: every anatomy × stage 1–3 with the full sign, the photo's stage and example marked", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  const items = page.getByTestId("calibration-bucket-item");
  await expect(items).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    await items.nth(i).click();
    if ((await page.getByTestId("calibration-placement-card").textContent())?.includes("Vignette 1")) break;
  }
  await page.getByTestId("calibration-anchor-guide-open-VP").click();
  const guide = page.getByTestId("calibration-anchor-guide-VP");
  await expect(guide.getByTestId("calibration-anchor-guide-row")).toHaveCount(3);
  await expect(guide.getByTestId("calibration-anchor-guide-cell")).toHaveCount(9);
  await expect(guide.locator('[data-anchor="G2"]')).toContainText("classic flush");
  await expect(guide.locator('[data-anchor="G2"] [data-stage="3"]')).toContainText("the inner labia stand free as two ridges, the groove between them");
  await expect(guide.getByTestId("calibration-anchor-guide-order")).toContainText("Must the outer labia part before the inner labia show?");
  await expect(guide.getByTestId("calibration-anchor-guide-glance-row")).toHaveCount(3);
  await expect(guide.locator('[data-glance="G2"]')).toContainText("Seam");
  await expect(guide.locator('[data-glance="G2"]')).toContainText("groove");
  await expect(guide.getByTestId("calibration-anchor-guide-glance")).toContainText("hold together when opened?");
  await expect(guide.locator('[data-testid="calibration-anchor-guide-row"][data-anchor="G3"] th')).toContainText("Drape (slack inner)");
  await expect(guide.getByTestId("calibration-anchor-guide-rules")).toContainText("read the less opened side");
  await expect(guide.locator('th[aria-current="true"]')).toContainText("VP 3");
  // p1 is G1's example at stage 3
  await expect(guide.locator('[data-mine="true"]')).toHaveCount(1);
  await expect(guide.locator('[data-anchor="G1"] [data-stage="3"]')).toHaveAttribute("data-mine", "true");
  await page.keyboard.press("Escape");
  await expect(guide).toHaveCount(0);
});
