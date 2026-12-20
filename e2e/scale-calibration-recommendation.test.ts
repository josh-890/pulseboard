import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// The recommendation on the bar (2026-12-20): from the two profiles' literature-based priors, a ▼ above its answer and
// the reasons below; each judgment stores the recommendation it was given. Runs on its own version.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-rec-${RUN}`;
const id = (s: string) => `${V}-${s}`;
let previousCurrent: string | null = null;

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent") VALUES ($1, $1, true)`, [V]);
  await db.query(`INSERT INTO "ScaleAttribute" (id, "versionId", key, name) VALUES ($1, $2, 'W', 'Dignity')`, [id("W"), V]);
  for (const o of [0, 1, 2]) await db.query(`INSERT INTO "ScaleLevel" (id, "attributeId", ordinal, name) VALUES ($1, $2, $3, $4)`, [id(`W${o}`), id("W"), o, `w${o}`]);
  for (const [i, [b, prior, why]] of ([["Low", 3, "Shamed: dignity touched."], ["High", 8.5, "Deliberately humiliated."]] as const).entries()) {
    await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, "sortOrder", "priorValue", "priorRationale") VALUES ($1, $2, 'BOUNDARY', $3, $4, $5, $6)`, [id(b), V, `Test ${b}`, i + 1, prior, why]);
    await db.query(`INSERT INTO "ScaleProfileLevel" ("profileId", "attributeId", "levelId") VALUES ($1, $2, $3)`, [id(b), id("W"), id(`W${i + 1}`)]);
  }
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
  if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  await db.end();
});

test("the ▼ stands on 'much' towards the heavier side, the reasons below, and the judgment keeps it", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-1").click();
  const highLeft = (await page.getByTestId("calibration-card-left").getByRole("heading").innerText()).includes("High");
  const marker = page.getByTestId("calibration-recommended");
  await expect(marker).toBeVisible();
  // much: the first answer when the heavier is left, the last when right
  await expect(page.getByTestId(`calibration-answer-${highLeft ? "1" : "7"}`)).toHaveAccessibleName(/recommended/);
  const rationale = page.getByTestId("calibration-rationale");
  await expect(rationale).toContainText("Test High weighs much heavier");
  await expect(rationale).toContainText("Deliberately humiliated.");
  await expect(rationale).toContainText("Shamed: dignity touched.");
  // answer against the recommendation: equal
  await page.keyboard.press("4");
  await expect.poll(async () => (await db.query(`SELECT choice, "recommendedChoice", "recommendedStrength" FROM "ScaleJudgment" WHERE "versionId" = $1`, [V])).rows)
    .toEqual([{ choice: 0, recommendedChoice: highLeft ? -1 : 1, recommendedStrength: 2 }]);
});
