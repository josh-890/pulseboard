import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Scale calibration (2026-12-21): every axis explains itself on hover (what it measures, what not, each level, the
// photo's level marked) and every boundary on the ruler (what kind of action, its levels). Runs on its own version.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-help-${RUN}`;
const id = (s: string) => `${V}-${s}`;
let previousCurrent: string | null = null;
let boundary: { id: string; title: string } | undefined;

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  boundary = (await db.query<{ id: string; title: string }>(`SELECT id, title FROM "IntensitySphereBoundary" WHERE title = 'Nudity' LIMIT 1`)).rows[0];
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent", "frozenAt") VALUES ($1, $1, true, now())`, [V]);
  await db.query(`INSERT INTO "ScaleAttribute" (id, "versionId", key, name, "sortOrder") VALUES ($1, $2, 'E', 'Exposure of her body', 0)`, [id("E"), V]);
  for (const [o, n] of ["covered", "partially uncovered", "naked"].entries()) await db.query(`INSERT INTO "ScaleLevel" (id, "attributeId", ordinal, name) VALUES ($1, $2, $3, $4)`, [id(`E${o}`), id("E"), o, n]);
  await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, vignette, "sortOrder") VALUES ($1, $2, 'PLACED', 'Help vignette', 'Help vignette', 0)`, [id("p"), V]);
  await db.query(`INSERT INTO "ScaleProfileLevel" ("profileId", "attributeId", "levelId") VALUES ($1, $2, $3)`, [id("p"), id("E"), id("E2")]);
  if (boundary) {
    await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, "boundaryId", "sortOrder") VALUES ($1, $2, 'BOUNDARY', 'Nudity', $3, 1)`, [id("b"), V, boundary.id]);
    await db.query(`INSERT INTO "ScaleProfileLevel" ("profileId", "attributeId", "levelId") VALUES ($1, $2, $3)`, [id("b"), id("E"), id("E2")]);
  }
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
  if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  await db.end();
});

test("an axis and a boundary explain themselves on hover", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.getByRole("button", { name: /Exposure of her body/ }).hover();
  const help = page.getByTestId("scale-help-E");
  await expect(help).toBeVisible();
  await expect(help).toContainText("state of nudity");
  await expect(help).toContainText("Shoes, stockings");
  // the level set on this photo is marked
  await expect(help.locator("li[aria-current=true]").first()).toContainText("Naked");
  // the level select keeps its own name
  await expect(page.getByTestId("calibration-level-E")).toHaveAccessibleName(/Exposure of her body/);
  test.skip(!boundary, "no live boundary 'Nudity' on this database");
  await page.getByTestId("calibration-landmark").filter({ hasText: "Nudity" }).first().hover();
  const lm = page.getByTestId("calibration-landmark-help");
  await expect(lm).toContainText("from dressed to naked");
  await expect(lm).toContainText("E2");
});
