import "dotenv/config";
import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";

// Rating from the photo (2026-12-02, grilling round 3): ① who takes part — the
// column and whom with follow — ② the act, ③ its card when it has a direction
// or refinements; ⏎ on a plain act sets it at once. "On this photo" lists what
// stands; 1–9 repeat what was set in the session.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const SESSION = `e2e-session-pk-${RUN}`;
const SET = `e2e-set-pk-${RUN}`;
const A = { id: `e2e-person-pka-${RUN}`, icg: `E2E-PKA-${RUN}`.toUpperCase(), name: `Ada ${RUN}`, c: `${SESSION}-ca` };
const B = { id: `e2e-person-pkb-${RUN}`, icg: `E2E-PKB-${RUN}`.toUpperCase(), name: `Bel ${RUN}`, c: `${SESSION}-cb` };
const PLAIN = { id: `e2e-act-pkplain-${RUN}`, name: `Pkplain ${RUN}` };
const POSED = { id: `e2e-act-pkposed-${RUN}`, name: `Pkposed ${RUN}`, group: `e2e-ag-pkpose-${RUN}`, wide: `e2e-al-pkwide-${RUN}` };
const SIDED = {
  id: `e2e-act-pksided-${RUN}`,
  name: `Pksided ${RUN}`,
  sides: `e2e-ag-pksides-${RUN}`,
  give: `e2e-al-pkgive-${RUN}`,
  get: `e2e-al-pkget-${RUN}`,
  partner: `e2e-ag-pkpartner-${RUN}`,
  woman: `e2e-al-pkwoman-${RUN}`,
  man: `e2e-al-pkman-${RUN}`,
};
const PHOTOS = [1, 2].map((n) => ({ id: `${SESSION}-m${n}`, caption: `Pk photo ${n} ${RUN}` }));

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  for (const p of [A, B]) {
    await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [p.id, p.icg]);
    await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${p.id}-a`, p.id, p.name]);
  }
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Pk session ${RUN}`]);
  await db.query(`INSERT INTO "Set" (id, title, type, "updatedAt") VALUES ($1, $2, 'photo', now())`, [SET, `Pk set ${RUN}`]);
  await db.query(`INSERT INTO "SetSession" ("setId", "sessionId", "isPrimary") VALUES ($1, $2, true)`, [SET, SESSION]);
  for (const p of [A, B]) {
    await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [p.c, SESSION, p.id]);
  }
  await db.query(`INSERT INTO "IntensityAct" (id, "scenarioId", name, level) VALUES ($1, 'dsit-solo', $2, 2), ($3, 'dsit-solo', $4, 2.5), ($5, 'dsit-gg', $6, 5)`, [
    PLAIN.id, PLAIN.name, POSED.id, POSED.name, SIDED.id, SIDED.name,
  ]);
  await db.query(`INSERT INTO "IntensityActletGroup" (id, "actId", name) VALUES ($1, $2, 'Pose')`, [POSED.group, POSED.id]);
  await db.query(`INSERT INTO "IntensityActlet" (id, "actId", name, points, "groupId") VALUES ($1, $2, 'Wide spread', 1, $3)`, [POSED.wide, POSED.id, POSED.group]);
  await db.query(`INSERT INTO "IntensityActletGroup" (id, "actId", name, "isSide") VALUES ($1, $2, 'Side', true)`, [SIDED.sides, SIDED.id]);
  await db.query(`INSERT INTO "IntensityActletGroup" (id, "actId", name, "isPartner", "sortOrder") VALUES ($1, $2, 'With', true, 1)`, [SIDED.partner, SIDED.id]);
  await db.query(
    `INSERT INTO "IntensityActlet" (id, "actId", name, points, "groupId", "sortOrder") VALUES ($1, $5, 'giving', 0.5, $6, 0), ($2, $5, 'receiving', 0, $6, 1), ($3, $5, 'Woman', 0, $7, 0), ($4, $5, 'Man', 0.5, $7, 1)`,
    [SIDED.give, SIDED.get, SIDED.woman, SIDED.man, SIDED.id, SIDED.sides, SIDED.partner],
  );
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
  await db.query(`DELETE FROM "ContributionAct" WHERE "contributionId" IN ($1, $2)`, [A.c, B.c]);
  await db.query(`UPDATE "Session" SET "menOnCamera" = NULL WHERE id = $1`, [SESSION]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ContributionAct" WHERE "contributionId" IN ($1, $2)`, [A.c, B.c]);
  await db.query(`DELETE FROM "SetMediaItem" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetSession" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetParticipant" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "Set" WHERE id = $1`, [SET]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "IntensityActlet" WHERE "actId" IN ($1, $2, $3)`, [PLAIN.id, POSED.id, SIDED.id]);
  await db.query(`DELETE FROM "IntensityActletGroup" WHERE "actId" IN ($1, $2, $3)`, [PLAIN.id, POSED.id, SIDED.id]);
  await db.query(`DELETE FROM "IntensityAct" WHERE id IN ($1, $2, $3)`, [PLAIN.id, POSED.id, SIDED.id]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  for (const p of [A, B]) {
    await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [p.id]);
    await db.query(`DELETE FROM "Person" WHERE id = $1`, [p.id]);
  }
  await db.end();
});

/** Per lead and act: the photos linked, each with its actlets — null without the tick */
const state = async (c: string, actId: string) => {
  const rows = await db.query<{ m: string | null; x: string | null }>(
    `SELECT cam."mediaItemId" AS m, string_agg(x."actletId", ',' ORDER BY x."actletId") AS x
       FROM "ContributionAct" ca
       LEFT JOIN "ContributionActMedia" cam ON cam."contributionActId" = ca.id
       LEFT JOIN "ContributionActMediaActlet" x ON x."contributionActId" = ca.id AND x."mediaItemId" = cam."mediaItemId"
      WHERE ca."contributionId" = $1 AND ca."actId" = $2 GROUP BY 1 ORDER BY 1`,
    [c, actId],
  );
  return rows.rows.length === 0 ? null : rows.rows.filter((r) => r.m).map((r) => `${r.m === PHOTOS[0]!.id ? "p1" : "p2"}${r.x ? `:${r.x.split(",").map((id) => id.split("-")[2]).join("+")}` : ""}`);
};

async function openPicker(page: Page, photo: number) {
  await page.goto(`/sets/${SET}`);
  await page.getByRole("button", { name: PHOTOS[photo]!.caption }).hover();
  await page.getByRole("button", { name: "Open image" }).first().click();
  await expect(page.getByRole("button", { name: "Rate an act on this photo" })).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press("a");
  const picker = page.getByTestId("photo-act-picker");
  await expect(picker).toBeVisible();
  return picker;
}

const chip = (p: { name: string; icg: string }) => `${p.name} (${p.icg})`;

test("① nobody chosen with two women; a letter chooses her — Solo; ⏎ sets a plain act at once", async ({ page }) => {
  const picker = await openPicker(page, 0);
  const who = picker.getByTestId("picker-participants");
  await expect(who).toBeFocused();
  await expect(picker.getByText("Choose who takes part")).toBeVisible();
  await page.keyboard.press("a");
  await expect(who.getByRole("button", { name: new RegExp(chip(A).replace(/[()]/g, "\\$&")) })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Enter");
  await expect(picker.getByLabel("Find an act")).toBeFocused();
  // One participant → Solo: the plain act is in the list, the partner act is not
  await expect(picker.getByRole("option", { name: PLAIN.name })).toBeVisible();
  await expect(picker.getByRole("option", { name: SIDED.name })).toHaveCount(0);
  await picker.getByLabel("Find an act").fill("pkplain");
  await page.keyboard.press("Enter");
  await expect.poll(() => state(A.c, PLAIN.id)).toEqual(["p1"]);
  expect(await state(B.c, PLAIN.id)).toBeNull();
  await expect(picker.getByTestId("on-this-photo")).toContainText(`Ada ${RUN} ${PLAIN.name}`);
});

test("③ the card: an actlet chosen with a digit, ⏎ sets act and actlet in one step", async ({ page }) => {
  const picker = await openPicker(page, 0);
  await page.keyboard.press("a");
  await page.keyboard.press("Enter");
  await picker.getByLabel("Find an act").fill("pkposed");
  await page.keyboard.press("Enter");
  const card = picker.getByTestId("act-detail-card");
  await expect(card).toBeFocused();
  await page.keyboard.press("1");
  await expect(card.getByRole("radio", { name: /Wide spread/ })).toHaveAttribute("aria-checked", "true");
  await expect(card.getByTestId("card-sum")).toContainText("3.5");
  await page.keyboard.press("Enter");
  await expect.poll(() => state(A.c, POSED.id)).toEqual([`p1:pkwide`]);
  await expect(picker.getByTestId("on-this-photo")).toContainText(`${POSED.name} · Wide spread`);
});

test("two women and a sided act: the card asks the direction; Ada → Bel gives and receives, Woman for both", async ({ page }) => {
  const picker = await openPicker(page, 0);
  await page.keyboard.press("a");
  await page.keyboard.press("b");
  await page.keyboard.press("Enter");
  await picker.getByLabel("Find an act").fill("pksided");
  await page.keyboard.press("Enter");
  const card = picker.getByTestId("act-detail-card");
  // No direction yet: ⏎ does not set it
  await page.keyboard.press("Enter");
  await expect(card.getByText("Choose the direction first.")).toBeVisible();
  expect(await state(A.c, SIDED.id)).toBeNull();
  await page.keyboard.press("1");
  await page.keyboard.press("Enter");
  await expect.poll(() => state(A.c, SIDED.id)).toEqual([`p1:pkgive+pkwoman`]);
  await expect.poll(() => state(B.c, SIDED.id)).toEqual([`p1:pkget+pkwoman`]);
  await expect(picker.getByTestId("on-this-photo")).toContainText(`Ada ${RUN} → Bel ${RUN} ${SIDED.name}`);
});

test("with a man: Ada + M1 is Partner · Man; the next photo repeats it with 1", async ({ page }) => {
  await db.query(`UPDATE "Session" SET "menOnCamera" = 1 WHERE id = $1`, [SESSION]);
  const picker = await openPicker(page, 0);
  await page.keyboard.press("Shift+A");
  await page.keyboard.press("1");
  await page.keyboard.press("Enter");
  await picker.getByLabel("Find an act").fill("pksided");
  await page.keyboard.press("Enter");
  // Man → Ada
  await page.keyboard.press("2");
  await page.keyboard.press("Enter");
  await expect.poll(() => state(A.c, SIDED.id)).toEqual([`p1:pkget+pkman`]);
  await expect(picker.getByTestId("on-this-photo")).toContainText(`Man → Ada ${RUN} ${SIDED.name}`);

  // Next photo: what was set in the session is offered — 1 sets it here
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(`2 / ${PHOTOS.length}`)).toBeVisible();
  await expect(picker.getByTestId("quick-acts")).toContainText(`Man → Ada ${RUN} ${SIDED.name}`);
  await page.keyboard.press("1");
  await expect.poll(() => state(A.c, SIDED.id)).toEqual([`p1:pkget+pkman`, `p2:pkget+pkman`]);
});

test("with a man, a side she cannot take drops out: ⏎ sets Man → Ada at once, no card", async ({ page }) => {
  await db.query(`UPDATE "Session" SET "menOnCamera" = 1 WHERE id = $1`, [SESSION]);
  await db.query(`UPDATE "IntensityActlet" SET "notWithMan" = true WHERE id = $1`, [SIDED.give]);
  try {
    const picker = await openPicker(page, 0);
    await page.keyboard.press("Shift+A");
    await page.keyboard.press("1");
    await page.keyboard.press("Enter");
    await picker.getByLabel("Find an act").fill("pksided");
    await page.keyboard.press("Enter");
    await expect.poll(() => state(A.c, SIDED.id)).toEqual([`p1:pkget+pkman`]);
    await expect(picker.getByTestId("act-detail-card")).toHaveCount(0);
    await expect(picker.getByTestId("on-this-photo")).toContainText(`Man → Ada ${RUN} ${SIDED.name}`);
    // Two women: both ways stay open — the card asks
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText(`2 / ${PHOTOS.length}`)).toBeVisible();
    await picker.getByTestId("picker-participants").focus();
    await page.keyboard.press("Shift+A");
    await page.keyboard.press("b");
    await page.keyboard.press("Enter");
    await picker.getByLabel("Find an act").fill("pksided");
    await page.keyboard.press("Enter");
    await expect(picker.getByTestId("act-detail-card").getByRole("radio", { name: `Direction Ada ${RUN} → Bel ${RUN}` })).toBeVisible();
  } finally {
    await db.query(`UPDATE "IntensityActlet" SET "notWithMan" = false WHERE id = $1`, [SIDED.give]);
  }
});

test("two men on camera: choosing M2 alone records him on the photo — his relation is the one that counts", async ({ page }) => {
  await db.query(`UPDATE "Session" SET "menOnCamera" = 2 WHERE id = $1`, [SESSION]);
  const picker = await openPicker(page, 0);
  await page.keyboard.press("Shift+A");
  await page.keyboard.press("2");
  await expect(picker.getByTestId("picker-participants").getByRole("button", { name: /^M2/ })).toHaveAttribute("aria-pressed", "true");
  await expect(picker.getByTestId("picker-participants").getByRole("button", { name: /^M1/ })).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Enter");
  await picker.getByLabel("Find an act").fill("pksided");
  await page.keyboard.press("Enter");
  await page.keyboard.press("2"); // Man → Ada
  await page.keyboard.press("Enter");
  await expect
    .poll(async () => (await db.query(`SELECT cam.men FROM "ContributionActMedia" cam JOIN "ContributionAct" ca ON ca.id = cam."contributionActId" WHERE ca."contributionId" = $1`, [A.c])).rows.map((r) => r.men))
    .toEqual([[2]]);
});
