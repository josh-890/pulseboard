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
const Q = { id: `e2e-person-aclq-${RUN}`, icg: `E2E-ACLQ-${RUN}`.toUpperCase(), name: `Test Bel ${RUN}`, c: `${SESSION}-cq` };
// An act with sides (2026-11-29): giving / receiving as actlets of a side group
const SIDED = { id: `e2e-act-acls-${RUN}`, name: `Test rim ${RUN}`, group: `e2e-actletgroup-acls-${RUN}`, give: `e2e-actlet-aclg-${RUN}`, get: `e2e-actlet-aclr-${RUN}` };
const ACT = { id: `e2e-act-acl-${RUN}`, name: `Test flaunt ${RUN}` };
const BONUS = { id: `e2e-actlet-aclb-${RUN}`, name: `Wide spread ${RUN}` };
const PRECISE = { id: `e2e-actlet-aclp-${RUN}`, name: `Close view ${RUN}` };
const PHOTOS = [1, 2].map((n) => ({ id: `${SESSION}-m${n}`, caption: `Test acl photo ${n} ${RUN}` }));

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  for (const x of [P, Q]) {
    await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [x.id, x.icg]);
    await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${x.id}-a`, x.id, x.name]);
  }
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Test session acl ${RUN}`]);
  await db.query(`INSERT INTO "Set" (id, title, type, "updatedAt") VALUES ($1, $2, 'photo', now())`, [SET, `Test set acl ${RUN}`]);
  await db.query(`INSERT INTO "SetSession" ("setId", "sessionId", "isPrimary") VALUES ($1, $2, true)`, [SET, SESSION]);
  for (const x of [P, Q]) {
    await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [x.c, SESSION, x.id]);
  }
  await db.query(`INSERT INTO "IntensityAct" (id, "scenarioId", name, level) VALUES ($1, 'dsit-gg', $2, 5.5)`, [SIDED.id, SIDED.name]);
  await db.query(`INSERT INTO "IntensityActletGroup" (id, "actId", name, "isSide") VALUES ($1, $2, 'Side', true)`, [SIDED.group, SIDED.id]);
  await db.query(`INSERT INTO "IntensityActlet" (id, "actId", name, points, "groupId", "sortOrder") VALUES ($1, $3, 'receiving', 0, $4, 0), ($2, $3, 'giving', 0.5, $4, 1)`, [
    SIDED.get,
    SIDED.give,
    SIDED.id,
    SIDED.group,
  ]);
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
  await db.query(`DELETE FROM "ContributionAct" WHERE "contributionId" IN ($1, $2)`, [P.c, Q.c]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "SetMediaItem" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetSession" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetParticipant" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "Set" WHERE id = $1`, [SET]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "IntensityAct" WHERE id IN ($1, $2)`, [ACT.id, SIDED.id]); // their actlets go with them
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  for (const x of [P, Q]) {
    await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [x.id]);
    await db.query(`DELETE FROM "Person" WHERE id = $1`, [x.id]);
  }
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

/** Per person: the photos marked with an actlet */
const marked = async (c: string, actletId: string) =>
  (
    await db.query<{ m: string }>(
      `SELECT mk."mediaItemId" AS m FROM "ContributionActMediaActlet" mk JOIN "ContributionAct" ca ON ca.id = mk."contributionActId"
       WHERE ca."contributionId" = $1 AND mk."actletId" = $2 ORDER BY 1`,
      [c, actletId],
    )
  ).rows.map((r) => r.m);

test("an act with sides: each person's side picks her side actlet in one step; ⇄ swaps; switching takes the other side off", async ({ page }) => {
  const picker = await openViewer(page, 0);
  await picker.getByRole("button", { name: `${Q.name} (${Q.icg})` }).click();
  // On the G-G tab the sides stand above the list whatever is hovered — no rows shift under the pointer
  await picker.getByRole("tab", { name: "G-G" }).click();
  const sides = picker.getByRole("group", { name: "Who gives, who receives" });
  await expect(sides).toBeVisible();
  const before = await picker.getByRole("option").first().boundingBox();
  await picker.getByRole("option").first().hover();
  await expect(sides).toBeVisible();
  expect((await picker.getByRole("option").first().boundingBox())?.y).toBe(before?.y);
  await picker.getByLabel("Find an act").fill(SIDED.name);
  await expect(picker.getByRole("option")).toHaveCount(1);
  // The sides are set per person, not as chips
  await expect(picker.getByTestId("actlet-chips")).toHaveCount(0);
  const ada = picker.getByRole("radiogroup", { name: `${P.name}'s side` });
  const bel = picker.getByRole("radiogroup", { name: `${Q.name}'s side` });
  await expect(bel.getByRole("radio", { name: "receiving" })).toHaveAttribute("aria-checked", "true");
  await ada.getByRole("radio", { name: "giving" }).click();
  await page.keyboard.press("Enter");
  await expect.poll(() => marked(P.c, SIDED.give)).toEqual([PHOTOS[0]!.id]);
  await expect.poll(() => marked(Q.c, SIDED.get)).toEqual([PHOTOS[0]!.id]);
  // Ada's photo value: 5.5 + 0.5
  await expect(page.getByTestId("photo-intensity").last()).toHaveAttribute("aria-label", new RegExp(`^Intensity 6 — ${SIDED.name} · giving`));

  // ⇄ and pick again on the same photo: the sides switch, the old ones go
  await picker.getByRole("button", { name: "Swap sides" }).click();
  await page.keyboard.press("Enter");
  await expect.poll(() => marked(P.c, SIDED.get)).toEqual([PHOTOS[0]!.id]);
  await expect.poll(() => marked(P.c, SIDED.give)).toEqual([]);
  await expect.poll(() => marked(Q.c, SIDED.give)).toEqual([PHOTOS[0]!.id]);
  await expect.poll(() => marked(Q.c, SIDED.get)).toEqual([]);
});
