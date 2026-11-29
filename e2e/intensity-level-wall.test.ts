import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// The Level wall (2026-11-29): a row per level, a column per scenario, every
// act and act · actlet combination rated at its level; pointing at one lights
// up its act's family; the panel moves it (level, points).

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const POSE = { id: `e2e-act-wall1-${RUN}`, name: `Wall pose ${RUN}` };
const KISS = { id: `e2e-act-wall2-${RUN}`, name: `Wall kiss ${RUN}` };
const GAP = { id: `e2e-act-wall3-${RUN}`, name: `Wall gap ${RUN}` };
const ARCH = { id: `e2e-actlet-wall-${RUN}`, name: `Arched ${RUN}` };
const PERSON = { id: `e2e-person-wall-${RUN}`, icg: `E2E-WALL-${RUN}`.toUpperCase(), session: `e2e-session-wall-${RUN}` };
const C = `${PERSON.session}-c`;
const PHOTOS = [0, 1, 2].map((i) => `e2e-media-wall${i}-${RUN}`);

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(
    `INSERT INTO "IntensityAct" (id, "scenarioId", name, level) VALUES ($1, 'dsit-solo', $2, 2), ($3, 'dsit-gg', $4, 2.5), ($5, 'dsit-gb', $6, 5)`,
    [POSE.id, POSE.name, KISS.id, KISS.name, GAP.id, GAP.name],
  );
  await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [PERSON.id, PERSON.icg]);
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, 'Test session wall', now())`, [PERSON.session]);
  await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [C, PERSON.session, PERSON.id]);
  for (const id of PHOTOS) {
    await db.query(
      `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", "fileRef", "updatedAt")
       VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 400, 600, 'e2e/none.jpg', now())`,
      [id, PERSON.session, `${id}.jpg`],
    );
  }
});

test.beforeEach(async () => {
  // Fresh: Arched at +0.5; pose on photos 0 (plain) and 1 (arched), kiss on photo 2
  await db.query(`DELETE FROM "IntensityActlet" WHERE id = $1`, [ARCH.id]);
  await db.query(`DELETE FROM "ContributionAct" WHERE "contributionId" = $1`, [C]);
  await db.query(`UPDATE "IntensityAct" SET level = 2 WHERE id = $1`, [POSE.id]);
  await db.query(`INSERT INTO "IntensityActlet" (id, "actId", name, points, "sortOrder") VALUES ($1, $2, $3, 0.5, 0)`, [ARCH.id, POSE.id, ARCH.name]);
  await db.query(`INSERT INTO "ContributionAct" (id, "contributionId", "actId") VALUES ($1, $2, $3), ($4, $2, $5)`, [`${C}-p`, C, POSE.id, `${C}-k`, KISS.id]);
  await db.query(`INSERT INTO "ContributionActActlet" ("contributionActId", "actletId") VALUES ($1, $2)`, [`${C}-p`, ARCH.id]);
  await db.query(`INSERT INTO "ContributionActMedia" ("contributionActId", "mediaItemId") VALUES ($1, $2), ($1, $3), ($4, $5)`, [`${C}-p`, PHOTOS[0], PHOTOS[1], `${C}-k`, PHOTOS[2]]);
  await db.query(`INSERT INTO "ContributionActMediaActlet" ("contributionActId", "mediaItemId", "actletId") VALUES ($1, $2, $3)`, [`${C}-p`, PHOTOS[1], ARCH.id]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ContributionAct" WHERE "contributionId" = $1`, [C]);
  await db.query(`DELETE FROM "IntensityAct" WHERE id = ANY($1)`, [[POSE.id, KISS.id, GAP.id]]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [PERSON.session]);
  await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [PERSON.session]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [PERSON.session]);
  await db.query(`DELETE FROM "Person" WHERE id = $1`, [PERSON.id]);
  await db.end();
});

const row = (page: import("@playwright/test").Page, level: number) => page.locator(`[data-testid="wall-row"][data-level="${level}"]`);

test("the wall puts each act and combination at its level, per scenario; pointing lights up the act's family", async ({ page }) => {
  await page.goto("/atlas");
  await page.getByRole("link", { name: "Level wall" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Level wall" })).toBeVisible();

  const pose = page.locator(`[data-testid="wall-entry"][data-act="${POSE.id}"]`);
  const kiss = page.locator(`[data-testid="wall-entry"][data-act="${KISS.id}"]`);
  await expect(row(page, 2).locator(`[data-act="${POSE.id}"]`)).toContainText(POSE.name);
  await expect(row(page, 2.5).locator(`[data-act="${POSE.id}"]`)).toContainText(`+0.5 ${ARCH.name}`);
  await expect(row(page, 2.5).locator(`[data-act="${KISS.id}"]`)).toContainText(KISS.name);
  // Rising: 2 above 2.5; Falling turns it round
  const levels = () => page.getByTestId("wall-row").evaluateAll((rs) => rs.map((r) => Number(r.getAttribute("data-level"))));
  expect((await levels()).indexOf(2)).toBeLessThan((await levels()).indexOf(2.5));
  await page.getByRole("button", { name: "Falling" }).click();
  await expect.poll(async () => (await levels()).indexOf(2) > (await levels()).indexOf(2.5)).toBe(true);
  await page.getByRole("button", { name: "Rising" }).click();

  // Pointing at the pose lights its family, dims the kiss
  await pose.first().hover();
  await expect(kiss).toHaveClass(/opacity-30/);
  await expect(pose.nth(1)).not.toHaveClass(/opacity-30/);

  // Gaps on request
  await expect(page.locator(`[data-act="${GAP.id}"]`)).toHaveCount(0);
  await page.getByRole("button", { name: "Show catalog gaps" }).click();
  await expect(row(page, 5).locator(`[data-act="${GAP.id}"]`)).toContainText("no photos");
  await page.getByRole("button", { name: "Show catalog gaps" }).click();
});

test("the panel moves an entry: an actlet's points, then the act's level — it shows in its new row", async ({ page }) => {
  await page.goto("/atlas/intensity/levels");
  await row(page, 2.5).locator(`[data-act="${POSE.id}"]`).click();
  const panel = page.getByTestId("wall-panel");
  await expect(panel).toContainText(`${POSE.name} · ${ARCH.name}`);
  await expect(panel).toContainText("moves 1 entry on the wall");

  const points = panel.getByLabel(`Points of ${ARCH.name}`);
  await points.fill("1");
  await points.press("Enter");
  await expect(row(page, 3).locator(`[data-act="${POSE.id}"]`)).toContainText(`+1 ${ARCH.name}`);
  expect((await db.query(`SELECT points FROM "IntensityActlet" WHERE id = $1`, [ARCH.id])).rows[0].points).toBe(1);

  const level = panel.getByLabel(`Level of ${POSE.name}`);
  await level.fill("3");
  await level.press("Enter");
  await expect(row(page, 3).locator(`[data-act="${POSE.id}"]`)).toContainText(POSE.name);
  await expect(row(page, 4).locator(`[data-act="${POSE.id}"]`)).toContainText(`+1 ${ARCH.name}`);
  // The panel follows its entry; Escape closes it
  await expect(panel.getByText("4", { exact: true }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});
