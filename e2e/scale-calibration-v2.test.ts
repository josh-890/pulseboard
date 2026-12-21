import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Scale calibration v2 (2026-12-21): the categories of a nominal attribute (H attitude) have no order, so round 2
// asks them against each other instead of taking the higher category as heavier. Runs on its own version.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-v2-${RUN}`;
const id = (s: string) => `${V}-${s}`;
let previousCurrent: string | null = null;

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent", "frozenAt") VALUES ($1, $1, true, now())`, [V]);
  for (const [i, [k, name, nominal, levels]] of ([["H", "Attitude", true, ["neutral", "playful", "nasty"]], ["S", "Pain", false, ["none", "light"]]] as const).entries()) {
    await db.query(`INSERT INTO "ScaleAttribute" (id, "versionId", key, name, "sortOrder", nominal) VALUES ($1, $2, $3, $4, $5, $6)`, [id(k), V, k, name, i, nominal]);
    for (const [o, n] of levels.entries()) await db.query(`INSERT INTO "ScaleLevel" (id, "attributeId", ordinal, name) VALUES ($1, $2, $3, $4)`, [id(`${k}${o}`), id(k), o, n]);
  }
  for (const [k, o] of [["H", 1], ["H", 2], ["S", 1]] as const) {
    await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, "sortOrder") VALUES ($1, $2, 'SYNTHETIC', $3, 0)`, [id(`p${k}${o}`), V, `${k}${o}`]);
    await db.query(`INSERT INTO "ScaleProfileLevel" ("profileId", "attributeId", "levelId") VALUES ($1, $2, $3)`, [id(`p${k}${o}`), id(k), id(`${k}${o}`)]);
  }
  // pain outweighs both attitudes — the attitudes among themselves are still open
  await db.query(`INSERT INTO "ScaleJudgment" (id, "versionId", round, "leftProfileId", "rightProfileId", choice, strength) VALUES ($1, $2, 2, $3, $4, -1, 1), ($5, $2, 2, $3, $6, -1, 1)`,
    [id("j1"), V, id("pS1"), id("pH1"), id("j2"), id("pH2")]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
  if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  await db.end();
});

test("two categories of a nominal attribute are asked against each other, without a recommendation", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-2").click();
  await expect(page.getByTestId("calibration-round-2")).toContainText("1 open");
  const left = page.getByTestId("calibration-card-left"), right = page.getByTestId("calibration-card-right");
  await expect(left).toContainText("Attitude");
  await expect(right).toContainText("Attitude");
  await expect(page.locator("body")).toContainText(/playful/);
  await expect(page.locator("body")).toContainText(/nasty/);
  await expect(page.getByTestId("calibration-recommended")).toHaveCount(0);
  await page.keyboard.press("4");
  await expect.poll(async () => (await db.query(`SELECT count(*)::int AS n FROM "ScaleJudgment" WHERE "versionId" = $1`, [V])).rows[0].n).toBe(3);
  await expect(page.getByTestId("calibration-round-2")).toContainText("0 open");
});
