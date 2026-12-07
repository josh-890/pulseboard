import "dotenv/config";
import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";

// The gallery panel in the spheres model (ADR-0036 round 6, S5b): two photos selected → the card sets the same act on
// each (one photo act per photo); with nothing selected the panel lists her acts grouped and her photos without an
// act; the peak and the sidebar summary read the cached value. Own fixtures; the dev Setting intensity-model is set to
// spheres for the test and put back afterwards.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const SESSION = `e2e-session-sph-${RUN}`;
const SET = `e2e-set-sph-${RUN}`;
const A = { id: `e2e-person-spha-${RUN}`, icg: `E2E-SPHA-${RUN}`.toUpperCase(), name: `Ada ${RUN}`, c: `${SESSION}-ca` };
const PHOTOS = [1, 2, 3].map((n) => ({ id: `${SESSION}-m${n}`, caption: `Sph photo ${n} ${RUN}` }));
let modelBefore: string | null = null;

test.describe.configure({ timeout: 120_000 });

test.beforeAll(async () => {
  await db.connect();
  modelBefore = (await db.query<{ value: string }>(`SELECT value FROM "Setting" WHERE key = 'intensity-model'`)).rows[0]?.value ?? null;
  await db.query(`INSERT INTO "Setting" (key, value, "updatedAt") VALUES ('intensity-model', 'spheres', now()) ON CONFLICT (key) DO UPDATE SET value = 'spheres'`);
  await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [A.id, A.icg]);
  await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${A.id}-a`, A.id, A.name]);
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Sph session ${RUN}`]);
  await db.query(`INSERT INTO "Set" (id, title, type, "updatedAt") VALUES ($1, $2, 'photo', now())`, [SET, `Sph set ${RUN}`]);
  await db.query(`INSERT INTO "SetSession" ("setId", "sessionId", "isPrimary") VALUES ($1, $2, true)`, [SET, SESSION]);
  await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [A.c, SESSION, A.id]);
  for (const [i, m] of PHOTOS.entries()) {
    await db.query(
      `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", caption, "fileRef", "createdAt", "updatedAt")
       VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 400, 600, $4, 'e2e/none.jpg', now() - ($5 || ' minutes')::interval, now())`,
      [m.id, SESSION, `${m.id}.jpg`, m.caption, String(i)],
    );
    await db.query(`INSERT INTO "SetMediaItem" ("setId", "mediaItemId", "sortOrder") VALUES ($1, $2, $3)`, [SET, m.id, i]);
  }
});

test.afterAll(async () => {
  if (modelBefore === null) await db.query(`DELETE FROM "Setting" WHERE key = 'intensity-model'`);
  else await db.query(`UPDATE "Setting" SET value = $1 WHERE key = 'intensity-model'`, [modelBefore]);
  await db.query(`DELETE FROM "PhotoAct" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SetMediaItem" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetSession" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetParticipant" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "Set" WHERE id = $1`, [SET]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [A.id]);
  await db.query(`DELETE FROM "Person" WHERE id = $1`, [A.id]);
  await db.end();
});

const acts = async () =>
  (await db.query<{ m: string; step: string; v: number | null }>(
    `SELECT pa."mediaItemId" m, st.code step, pp.value v FROM "PhotoAct" pa JOIN "IntensityStep" st ON st.id = pa."stepId"
       JOIN "PhotoActParticipant" pp ON pp."photoActId" = pa.id WHERE pa."sessionId" = $1 ORDER BY pa."mediaItemId"`,
    [SESSION],
  )).rows.map((r) => `${PHOTOS.findIndex((p) => p.id === r.m) + 1}:${r.step}:${r.v}`);
const tile = (page: Page, n: number) => page.locator(`[data-media-id="${PHOTOS[n]!.id}"]`);

test("two photos selected get one act each; the panel groups them; Undo takes both back", async ({ page, context }) => {
  await context.addCookies([{ name: "pulseboard-intensity-panel", value: "1", url: "http://localhost:3000" }]);
  await page.goto(`/sets/${SET}`);
  const panel = page.getByRole("region", { name: "Intensity panel" });
  await expect(panel).toBeVisible({ timeout: 20_000 });
  await expect(panel.getByTestId("peak-row").filter({ hasText: A.name })).toContainText("Not rated yet");

  await tile(page, 0).click({ modifiers: ["Control"] });
  await tile(page, 1).click({ modifiers: ["Control"] });
  const card = panel.getByTestId("rating-card");
  await expect(card).toBeVisible();
  await expect(card.getByRole("button", { name: A.name, exact: true })).toHaveAttribute("aria-pressed", "true");
  await card.getByRole("button", { name: "Set on 2" }).click();
  await expect.poll(acts).toEqual(["1:D4:2", "2:D4:2"]);
  // The tiles follow the photo acts: the pill with the value, the crown on her peak photo, nothing on the third
  await expect(tile(page, 0).getByTestId("photo-intensity")).toHaveAttribute("aria-label", /Intensity 2 — Display · Showing herself · Showing/);
  await expect(page.getByTestId("peak-crown")).toHaveCount(1);
  await expect(tile(page, 2).getByTestId("photo-intensity")).toHaveCount(0);

  // Nothing selected: her acts grouped (one row, 2 photos) and the photo without an act; the peak follows
  await page.keyboard.press("Escape");
  const list = panel.getByTestId("panel-acts");
  await expect(list).toBeVisible();
  await expect(list.getByRole("button", { name: /Display · Showing herself · Showing/ })).toContainText("2");
  await expect(list.getByRole("button", { name: /1 photo without an act/ })).toBeVisible();
  await expect(panel.getByTestId("peak-row").filter({ hasText: A.name }).getByLabel("peak 2")).toBeVisible();

  // The group selects its photos; the card sets them again — Undo takes both back
  await list.getByRole("button", { name: /Display · Showing herself · Showing/ }).click();
  await card.getByRole("button", { name: "Set on 2" }).click();
  await expect.poll(async () => (await acts()).length).toBe(4);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(acts).toEqual(["1:D4:2", "2:D4:2"]);
});
