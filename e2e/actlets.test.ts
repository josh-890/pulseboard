import "dotenv/config";
import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";

// Actlets (2026-11-29): an act's own refinements and bonuses. In the viewer
// (A) a picked act shows its actlet chips; a chip (or ⌥1) marks the photo —
// ticking and linking the act where missing — and lifts the photo's level;
// unlinking the photo takes the mark with it; the session panel ticks them;
// act + actlet becomes a quick pick of its own.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const SESSION = `e2e-session-acl-${RUN}`;
const SET = `e2e-set-acl-${RUN}`;
const P = { id: `e2e-person-acl-${RUN}`, icg: `E2E-ACL-${RUN}`.toUpperCase(), name: `Test Ada ${RUN}`, c: `${SESSION}-c` };
const ACT = { id: `e2e-act-acl-${RUN}`, name: `Test flaunt ${RUN}` };
const BONUS = { id: `e2e-actlet-aclb-${RUN}`, name: `Wide spread ${RUN}` };
const PRECISE = { id: `e2e-actlet-aclp-${RUN}`, name: `Close view ${RUN}` };
const PHOTOS = [1, 2].map((n) => ({ id: `${SESSION}-m${n}`, caption: `Test acl photo ${n} ${RUN}` }));

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [P.id, P.icg]);
  await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${P.id}-a`, P.id, P.name]);
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Test session acl ${RUN}`]);
  await db.query(`INSERT INTO "Set" (id, title, type, "updatedAt") VALUES ($1, $2, 'photo', now())`, [SET, `Test set acl ${RUN}`]);
  await db.query(`INSERT INTO "SetSession" ("setId", "sessionId", "isPrimary") VALUES ($1, $2, true)`, [SET, SESSION]);
  await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [P.c, SESSION, P.id]);
  await db.query(`INSERT INTO "IntensityAct" (id, "scenarioId", name, level) VALUES ($1, 'dsit-solo', $2, 2.5)`, [ACT.id, ACT.name]);
  await db.query(`INSERT INTO "IntensityActlet" (id, "actId", name, points, "sortOrder") VALUES ($1, $2, $3, 1, 0), ($4, $2, $5, 0, 1)`, [
    BONUS.id,
    ACT.id,
    BONUS.name,
    PRECISE.id,
    PRECISE.name,
  ]);
  for (const [i, m] of PHOTOS.entries()) {
    await db.query(
      `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", caption, "fileRef", "createdAt", "updatedAt")
       VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 400, 600, $4, 'e2e/none.jpg', now() - ($5 || ' minutes')::interval, now())`,
      [m.id, SESSION, `${m.id}.jpg`, m.caption, String(i)],
    );
    await db.query(`INSERT INTO "SetMediaItem" ("setId", "mediaItemId", "sortOrder") VALUES ($1, $2, $3)`, [SET, m.id, i]);
  }
});

test.beforeEach(async () => {
  await db.query(`DELETE FROM "ContributionAct" WHERE "contributionId" = $1`, [P.c]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "SetMediaItem" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetSession" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetParticipant" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "Set" WHERE id = $1`, [SET]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "IntensityAct" WHERE id = $1`, [ACT.id]); // its actlets go with it
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [P.id]);
  await db.query(`DELETE FROM "Person" WHERE id = $1`, [P.id]);
  await db.end();
});

/** The actlet's ticks, and the photos marked with it */
const actletState = async (actletId: string) => {
  const ticks = await db.query(`SELECT 1 FROM "ContributionActActlet" WHERE "actletId" = $1`, [actletId]);
  const marks = await db.query<{ m: string }>(`SELECT "mediaItemId" AS m FROM "ContributionActMediaActlet" WHERE "actletId" = $1 ORDER BY 1`, [actletId]);
  return { ticks: ticks.rowCount, photos: marks.rows.map((r) => r.m) };
};

async function openViewer(page: Page, photo: number) {
  await page.goto(`/sets/${SET}`);
  await page.getByRole("button", { name: PHOTOS[photo]!.caption }).hover();
  await page.getByRole("button", { name: "Open image" }).first().click();
  await expect(page.getByRole("button", { name: "Rate an act on this photo" })).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press("a");
  const picker = page.getByTestId("photo-act-picker");
  await expect(picker).toBeVisible();
  return picker;
}

test("in the viewer an act's actlet chips mark the photo — ticking the act — and lift its level; unlinking takes the mark", async ({ page }) => {
  const picker = await openViewer(page, 0);
  await picker.getByLabel("Find an act").fill(ACT.name);
  const chips = picker.getByTestId("actlet-chips");
  await expect(chips.getByRole("button", { name: `${ACT.name} · ${BONUS.name} +1` })).toBeVisible();
  // ⌥1: the first actlet — the act is ticked and linked in the same step
  await page.keyboard.press("Alt+1");
  await expect.poll(() => actletState(BONUS.id)).toEqual({ ticks: 1, photos: [PHOTOS[0]!.id] });
  await expect(chips.getByRole("button", { name: `${ACT.name} · ${BONUS.name} +1, marked on this photo` })).toBeVisible();
  // The photo's level: 2.5 + 1
  await expect(page.getByTestId("photo-intensity").last()).toHaveAttribute("aria-label", new RegExp(`^Intensity 3\\.5 — ${ACT.name} · ${BONUS.name}`));
  // Act + actlet is a quick pick of its own
  await picker.getByLabel("Find an act").fill("");
  await expect(picker.getByTestId("quick-acts").getByRole("button", { name: new RegExp(`${ACT.name} · ${BONUS.name}, 1 photo, this photo linked`) })).toBeVisible();

  // Unlinking the photo from the act takes the actlet's mark with it; the tick stays
  await picker.getByLabel("Find an act").fill(ACT.name);
  await page.keyboard.press("Enter");
  await expect.poll(() => actletState(BONUS.id)).toEqual({ ticks: 1, photos: [] });
});

test("the session panel ticks an actlet without a photo — the session's value rises; unticking takes its marks", async ({ page }) => {
  const picker = await openViewer(page, 0);
  await picker.getByLabel("Find an act").fill(ACT.name);
  await picker.getByTestId("actlet-chips").getByRole("button", { name: new RegExp(PRECISE.name) }).click();
  await expect.poll(() => actletState(PRECISE.id)).toEqual({ ticks: 1, photos: [PHOTOS[0]!.id] });

  await page.goto(`/sessions/${SESSION}`);
  await page.getByRole("button", { name: /^Intensity/ }).first().click();
  const panel = page.getByTestId("panel-actlets");
  await panel.getByRole("checkbox", { name: `${ACT.name} · ${BONUS.name}` }).check();
  await expect.poll(() => actletState(BONUS.id)).toEqual({ ticks: 1, photos: [] });
  await expect(page.getByRole("button", { name: new RegExp(`${P.name}.*3\\.5`) }).first()).toBeVisible();
  // Unticking the precise one takes its mark off the photo too
  await panel.getByRole("checkbox", { name: `${ACT.name} · ${PRECISE.name}` }).uncheck();
  await expect.poll(() => actletState(PRECISE.id)).toEqual({ ticks: 0, photos: [] });
});
