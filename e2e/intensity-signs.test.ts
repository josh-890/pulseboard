import "dotenv/config";
import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";

// Intensity dimensions R1 (2026-11-30): the act picker finds an actlet by the
// words of its tags ("spagat" → Showing · Extreme); a sign marked on the photo
// in the viewer lifts the act there; an extra stands for the person in every
// session; the catalog lists signs.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const SESSION = `e2e-session-sgn-${RUN}`;
const SET = `e2e-set-sgn-${RUN}`;
const P = { id: `e2e-person-sgn-${RUN}`, icg: `E2E-SGN-${RUN}`.toUpperCase(), name: `Test Sia ${RUN}`, c: `${SESSION}-c` };
const ACT = { id: `e2e-act-sgn-${RUN}`, name: `Test showing ${RUN}` };
const EXTREME = { id: `e2e-actlet-sgn-${RUN}`, name: `Extreme ${RUN}` };
const TAGS = {
  group: `e2e-tg-sgn-${RUN}`,
  degree: `e2e-tag-sgnd-${RUN}`,
  splits: `e2e-tag-sgns-${RUN}`,
  alias: `e2e-tagalias-sgn-${RUN}`,
  spagat: `Spagatx${RUN}`,
};
const SIGN = { id: `e2e-sign-sgn-${RUN}`, name: `Aroused ${RUN}` };
const TABOO = { id: `e2e-extra-sgn-${RUN}`, name: `Taboo ${RUN}` };
const PHOTO = { id: `${SESSION}-m1`, caption: `Test sgn photo ${RUN}` };

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [P.id, P.icg]);
  await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${P.id}-a`, P.id, P.name]);
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Test session sgn ${RUN}`]);
  await db.query(`INSERT INTO "Set" (id, title, type, "updatedAt") VALUES ($1, $2, 'photo', now())`, [SET, `Test set sgn ${RUN}`]);
  await db.query(`INSERT INTO "SetSession" ("setId", "sessionId", "isPrimary") VALUES ($1, $2, true)`, [SET, SESSION]);
  await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [P.c, SESSION, P.id]);
  await db.query(`INSERT INTO "IntensityAct" (id, "scenarioId", name, level) VALUES ($1, 'dsit-solo', $2, 2)`, [ACT.id, ACT.name]);
  await db.query(`INSERT INTO "IntensityActlet" (id, "actId", name, points, "sortOrder") VALUES ($1, $2, $3, 1, 0)`, [EXTREME.id, ACT.id, EXTREME.name]);
  // The actlet implies "extreme pose"; "splits" is a kind under it, with the alias "Spagat…"
  await db.query(`INSERT INTO tag_group (id, name, slug) VALUES ($1, $2, $1)`, [TAGS.group, `Test sgn group ${RUN}`]);
  await db.query(`INSERT INTO tag_definition (id, "groupId", name, slug) VALUES ($1, $3, $4, $1), ($2, $3, $5, $2)`, [
    TAGS.degree,
    TAGS.splits,
    TAGS.group,
    `extreme pose ${RUN}`,
    `splits ${RUN}`,
  ]);
  await db.query(`UPDATE tag_definition SET "parentId" = $1 WHERE id = $2`, [TAGS.degree, TAGS.splits]);
  await db.query(`INSERT INTO tag_alias (id, "tagDefinitionId", name, "nameNorm", slug) VALUES ($1, $2, $3, lower($3), $1)`, [TAGS.alias, TAGS.splits, TAGS.spagat]);
  await db.query(`INSERT INTO "IntensityActletTag" ("actletId", "tagDefinitionId") VALUES ($1, $2)`, [EXTREME.id, TAGS.degree]);
  await db.query(`INSERT INTO "IntensitySign" (id, name, points) VALUES ($1, $2, 0.5)`, [SIGN.id, SIGN.name]);
  await db.query(`INSERT INTO "IntensityExtra" (id, name, points) VALUES ($1, $2, 1)`, [TABOO.id, TABOO.name]);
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
  await db.query(`DELETE FROM "IntensitySign" WHERE id = $1 OR name LIKE $2`, [SIGN.id, `%${RUN}%`]);
  await db.query(`DELETE FROM "PersonIntensityExtra" WHERE "personId" = $1`, [P.id]);
  await db.query(`DELETE FROM "IntensityExtra" WHERE id = $1`, [TABOO.id]);
  await db.query(`DELETE FROM tag_alias WHERE id = $1`, [TAGS.alias]);
  await db.query(`DELETE FROM tag_definition WHERE id IN ($1, $2)`, [TAGS.splits, TAGS.degree]);
  await db.query(`DELETE FROM tag_group WHERE id = $1`, [TAGS.group]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [P.id]);
  await db.query(`DELETE FROM "Person" WHERE id = $1`, [P.id]);
  await db.end();
});

async function openViewer(page: Page) {
  await page.goto(`/sets/${SET}`);
  await page.getByRole("button", { name: PHOTO.caption }).hover();
  await page.getByRole("button", { name: "Open image" }).first().click();
  await expect(page.getByRole("button", { name: "Rate an act on this photo" })).toBeVisible({ timeout: 15_000 });
}

test("the picker finds an actlet by a word of its tags; a sign on the photo lifts the act there", async ({ page }) => {
  await openViewer(page);
  await page.keyboard.press("a");
  const picker = page.getByTestId("photo-act-picker");
  await picker.getByLabel("Find an act").fill(TAGS.spagat);
  const row = picker.getByRole("option").filter({ hasText: `${ACT.name}` });
  await expect(row.getByTestId("actlet-via")).toHaveText(`· ${EXTREME.name} — via ${TAGS.spagat} → splits ${RUN}`);
  // The row opens the act's card with the actlet chosen (2026-12-02); ⏎ sets both
  await row.getByRole("button").first().click();
  await expect(picker.getByTestId("act-detail-card").getByRole("radio", { name: `${EXTREME.name} ✓` })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Enter");
  await expect
    .poll(async () => (await db.query(`SELECT 1 FROM "ContributionActMediaActlet" WHERE "actletId" = $1 AND "mediaItemId" = $2`, [EXTREME.id, PHOTO.id])).rowCount)
    .toBe(1);

  // The sign, from the act's card (2026-12-03: signs are the picker's): reopen it from "On this photo"
  await picker.getByTestId("on-this-photo").getByTitle("Open to correct it").first().click();
  const card = picker.getByTestId("act-detail-card");
  await card.getByRole("checkbox", { name: `Signs ${SIGN.name}` }).click();
  await page.keyboard.press("Enter");
  await expect
    .poll(async () => (await db.query(`SELECT 1 FROM "ContributionMediaSign" WHERE "signId" = $1 AND "mediaItemId" = $2`, [SIGN.id, PHOTO.id])).rowCount)
    .toBe(1);
  // 2 + 1 (Extreme) + 0.5 — the tile's pill, and the info panel (I) shows it, to look up only
  await expect(page.getByTestId("photo-intensity").last()).toHaveAttribute("aria-label", /^Intensity 3\.5 /);
  // The picker closed (its pill), the info panel opened
  await page.getByRole("button", { name: /rate an act/i }).first().click();
  await expect(picker).toHaveCount(0);
  await page.getByRole("button", { name: /^Info panel/ }).first().click();
  const info = page.getByTestId("photo-intensity-section");
  await expect(info.getByLabel(/^peak 3\.5 — this photo/).first()).toBeVisible();
  await expect(info.getByRole("button", { name: /^Take this photo back/ })).toHaveCount(0);
});

test("an extra stands for the person in every session — set under Edit person, shown on her Intensity tab", async ({ page }) => {
  await db.query(`INSERT INTO "ContributionAct" (id, "contributionId", "actId") VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [`${P.c}-a`, P.c, ACT.id]);
  await page.goto(`/people/${P.id}`);
  await page.locator("[data-edit-person-trigger]").first().click();
  const traits = page.getByTestId("intensity-traits-fields");
  await traits.getByRole("button", { name: new RegExp(TABOO.name) }).click();
  await page.getByRole("button", { name: "Save Changes" }).click();
  await expect
    .poll(async () => (await db.query(`SELECT 1 FROM "PersonIntensityExtra" WHERE "personId" = $1 AND "extraId" = $2`, [P.id, TABOO.id])).rowCount)
    .toBe(1);
  await page.getByRole("tab", { name: /Intensity/ }).click();
  await expect(page.getByTestId("intensity-standing")).toContainText(TABOO.name);
});

test("the catalog lists signs and adds one", async ({ page }) => {
  await page.goto("/settings/catalogs/intensity");
  const panel = page.getByTestId("intensity-signs");
  await expect(panel.getByText(SIGN.name)).toBeVisible();
  const add = panel.getByRole("textbox", { name: "Add a sign without a group" });
  await add.fill(`Second ${RUN}`);
  await add.press("Enter");
  await expect(panel.getByText(`Second ${RUN}`)).toBeVisible();
});
