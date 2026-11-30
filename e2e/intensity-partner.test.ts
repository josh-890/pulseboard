import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Intensity dimensions R2b (2026-12-01): an act done with a woman or a man has a
// partner group (Woman / Man); the picker shows "with Woman | Man" per person,
// kept while paging, and a pick marks her partner on the photo.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const SESSION = `e2e-session-ptn-${RUN}`;
const SET = `e2e-set-ptn-${RUN}`;
const P = { id: `e2e-person-ptn-${RUN}`, icg: `E2E-PTN-${RUN}`.toUpperCase(), name: `Test Pia ${RUN}`, c: `${SESSION}-c` };
const ACT = { id: `e2e-act-ptn-${RUN}`, name: `Test kissing ${RUN}` };
const GROUP = `e2e-alg-ptn-${RUN}`;
const WOMAN = `e2e-actlet-ptnw-${RUN}`;
const MAN = `e2e-actlet-ptnm-${RUN}`;
const PHOTO = { id: `${SESSION}-m1`, caption: `Test ptn photo ${RUN}` };

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [P.id, P.icg]);
  await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${P.id}-a`, P.id, P.name]);
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Test session ptn ${RUN}`]);
  await db.query(`INSERT INTO "Set" (id, title, type, "updatedAt") VALUES ($1, $2, 'photo', now())`, [SET, `Test set ptn ${RUN}`]);
  await db.query(`INSERT INTO "SetSession" ("setId", "sessionId", "isPrimary") VALUES ($1, $2, true)`, [SET, SESSION]);
  await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [P.c, SESSION, P.id]);
  await db.query(`INSERT INTO "IntensityAct" (id, "scenarioId", name, level) VALUES ($1, 'dsit-solo', $2, 2)`, [ACT.id, ACT.name]);
  await db.query(`INSERT INTO "IntensityActletGroup" (id, "actId", name, "isPartner") VALUES ($1, $2, 'Partner', true)`, [GROUP, ACT.id]);
  await db.query(
    `INSERT INTO "IntensityActlet" (id, "actId", name, points, "groupId", "sortOrder") VALUES ($1, $3, 'Woman', 0, $4, 0), ($2, $3, 'Man', 0.5, $4, 1)`,
    [WOMAN, MAN, ACT.id, GROUP],
  );
  await db.query(
    `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", caption, "fileRef", "createdAt", "updatedAt")
     VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 400, 600, $4, 'e2e/none.jpg', now(), now())`,
    [PHOTO.id, SESSION, `${PHOTO.id}.jpg`, PHOTO.caption],
  );
  await db.query(`INSERT INTO "SetMediaItem" ("setId", "mediaItemId", "sortOrder") VALUES ($1, $2, 0)`, [SET, PHOTO.id]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "SetMediaItem" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetSession" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetParticipant" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "Set" WHERE id = $1`, [SET]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "IntensityAct" WHERE id = $1`, [ACT.id]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [P.id]);
  await db.query(`DELETE FROM "Person" WHERE id = $1`, [P.id]);
  await db.end();
});

test("the picker sets whom she does it with — Man marks Man on the photo and lifts the act", async ({ page }) => {
  await page.goto(`/sets/${SET}`);
  await page.getByRole("button", { name: PHOTO.caption }).hover();
  await page.getByRole("button", { name: "Open image" }).first().click();
  await expect(page.getByRole("button", { name: "Rate an act on this photo" })).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press("a");
  const picker = page.getByTestId("photo-act-picker");
  await picker.getByLabel("Find an act").fill(ACT.name);
  const partners = picker.getByTestId("photo-act-partners");
  await expect(partners.getByRole("radio", { name: "Woman" })).toHaveAttribute("aria-checked", "true");
  await partners.getByRole("radio", { name: "Man", exact: true }).click();
  await picker.getByRole("option").filter({ hasText: ACT.name }).getByRole("button").first().click();
  await expect
    .poll(async () => (await db.query(`SELECT "actletId" FROM "ContributionActMediaActlet" WHERE "mediaItemId" = $1`, [PHOTO.id])).rows.map((r) => r.actletId))
    .toEqual([MAN]);
  // Woman / Man is no chip of its own
  await expect(picker.getByRole("button", { name: /^Man/ })).toHaveCount(0);
});
