import "dotenv/config";
import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";

// Rating an act where it is seen (2026-11-28): in the set's viewer, A opens the
// picker — the people on the photo, the column it suggests (two women → G-G),
// a search across every column — and a pick ticks the act for the chosen
// people and links the photo in one step; Undo takes it back; ← → page while
// the picker stays open.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const SESSION = `e2e-session-pin-${RUN}`;
const SET = `e2e-set-pin-${RUN}`;
const A = { id: `e2e-person-pina-${RUN}`, icg: `E2E-PINA-${RUN}`.toUpperCase(), name: `Test Ada ${RUN}`, c: `${SESSION}-ca` };
const B = { id: `e2e-person-pinb-${RUN}`, icg: `E2E-PINB-${RUN}`.toUpperCase(), name: `Test Bel ${RUN}`, c: `${SESSION}-cb` };
const SOLO_ACT = { id: `e2e-act-pins-${RUN}`, name: `Test solo act ${RUN}` };
const GG_ACT = { id: `e2e-act-ping-${RUN}`, name: `Test gg act ${RUN}` };
const GIVE = { id: `e2e-act-ping-give-${RUN}`, name: `Test rim ${RUN} (giving)` };
const GET = { id: `e2e-act-ping-get-${RUN}`, name: `Test rim ${RUN} (receiving)` };
const EXTRA = { id: `e2e-extra-pin-${RUN}`, name: `Test extra pin ${RUN}` };
const PHOTOS = [1, 2, 3].map((n) => ({ id: `${SESSION}-m${n}`, caption: `Test pin photo ${n} ${RUN}` }));

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  for (const p of [A, B]) {
    await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [p.id, p.icg]);
    await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${p.id}-a`, p.id, p.name]);
  }
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Test session pin ${RUN}`]);
  await db.query(`INSERT INTO "Set" (id, title, type, "updatedAt") VALUES ($1, $2, 'photo', now())`, [SET, `Test set pin ${RUN}`]);
  await db.query(`INSERT INTO "SetSession" ("setId", "sessionId", "isPrimary") VALUES ($1, $2, true)`, [SET, SESSION]);
  for (const p of [A, B]) {
    await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [p.c, SESSION, p.id]);
  }
  await db.query(`INSERT INTO "IntensityAct" (id, "scenarioId", name, level) VALUES ($1, 'dsit-solo', $2, 2), ($3, 'dsit-gg', $4, 5)`, [
    SOLO_ACT.id,
    SOLO_ACT.name,
    GG_ACT.id,
    GG_ACT.name,
  ]);
  await db.query(`INSERT INTO "IntensityAct" (id, "scenarioId", name, level) VALUES ($1, 'dsit-gg', $2, 6), ($3, 'dsit-gg', $4, 5.5)`, [GIVE.id, GIVE.name, GET.id, GET.name]);
  await db.query(`INSERT INTO "IntensityExtra" (id, name, points, "sortOrder") VALUES ($1, $2, 1, 999)`, [EXTRA.id, EXTRA.name]);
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
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "SetMediaItem" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetSession" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetParticipant" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "Set" WHERE id = $1`, [SET]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "IntensityAct" WHERE id IN ($1, $2, $3, $4)`, [SOLO_ACT.id, GG_ACT.id, GIVE.id, GET.id]);
  await db.query(`DELETE FROM "IntensityExtra" WHERE id = $1`, [EXTRA.id]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  for (const p of [A, B]) {
    await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [p.id]);
    await db.query(`DELETE FROM "Person" WHERE id = $1`, [p.id]);
  }
  await db.end();
});

/** Per lead: the act ticked, with the photos linked to it */
const state = async (c: string, actId: string) => {
  const rows = await db.query<{ id: string; m: string | null }>(
    `SELECT ca.id, cam."mediaItemId" AS m FROM "ContributionAct" ca LEFT JOIN "ContributionActMedia" cam ON cam."contributionActId" = ca.id
     WHERE ca."contributionId" = $1 AND ca."actId" = $2 ORDER BY 2`,
    [c, actId],
  );
  return rows.rows.length === 0 ? null : rows.rows.flatMap((r) => (r.m ? [r.m] : []));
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

test("A: the photo's people and column; a pick ticks and links in one step; Undo takes it back", async ({ page }) => {
  const picker = await openViewer(page, 0);
  // Both women on the photo: G-G is suggested; the first is chosen
  await expect(picker.getByRole("tab", { name: "G-G" })).toHaveAttribute("aria-selected", "true");
  await expect(picker.getByRole("button", { name: `${A.name} (${A.icg})` })).toHaveAttribute("aria-pressed", "true");
  await expect(picker.getByRole("button", { name: `${B.name} (${B.icg})` })).toHaveAttribute("aria-pressed", "false");
  // The column's act is offered; the search finds the Solo one too
  await expect(picker.getByRole("button", { name: GG_ACT.name })).toBeVisible();
  await picker.getByLabel("Find an act").fill(GG_ACT.name);
  await page.keyboard.press("Enter");
  await expect.poll(() => state(A.c, GG_ACT.id)).toEqual([PHOTOS[0]!.id]);
  expect(await state(B.c, GG_ACT.id)).toBeNull();
  await expect(picker.getByRole("button", { name: `${GG_ACT.name}, ticked, this photo linked` })).toBeVisible();

  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => state(A.c, GG_ACT.id)).toBeNull();
});

test("the picker stays open: → pages on, the same act links the next photo; both people at once", async ({ page }) => {
  const picker = await openViewer(page, 0);
  await picker.getByRole("button", { name: `${B.name} (${B.icg})` }).click();
  await picker.getByLabel("Find an act").fill(SOLO_ACT.name);
  await page.keyboard.press("Enter");
  await expect.poll(() => state(A.c, SOLO_ACT.id)).toEqual([PHOTOS[0]!.id]);
  await expect.poll(() => state(B.c, SOLO_ACT.id)).toEqual([PHOTOS[0]!.id]);

  // Clear the search: ← → page the viewer, the picker and the people stay
  await picker.getByLabel("Find an act").fill("");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(`2 / ${PHOTOS.length}`)).toBeVisible();
  await expect(picker).toBeVisible();
  await picker.getByLabel("Find an act").fill(SOLO_ACT.name);
  await expect(picker.getByRole("button", { name: `${SOLO_ACT.name}, ticked` })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect.poll(() => state(A.c, SOLO_ACT.id)).toEqual([PHOTOS[0]!.id, PHOTOS[1]!.id].sort());
  await expect.poll(() => state(B.c, SOLO_ACT.id)).toEqual([PHOTOS[0]!.id, PHOTOS[1]!.id].sort());

  // Picking it again takes this photo back — the tick stays
  await page.keyboard.press("Enter");
  await expect.poll(() => state(A.c, SOLO_ACT.id)).toEqual([PHOTOS[0]!.id]);
  // Esc closes the picker only, not the viewer
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await expect(page.getByText(`2 / ${PHOTOS.length}`)).toBeVisible();
});

test("the panel docks beside the photo; acts already ticked here are quick picks — 1–9 link them", async ({ page }) => {
  const picker = await openViewer(page, 0);
  // Docked: the photo re-fits beside the panel, never under it
  const panel = (await page.getByTestId("lightbox-rate-panel").boundingBox())!;
  // The viewer's photo: the largest image of it on screen (its grid tile sits behind)
  const left = await page.getByRole("img", { name: PHOTOS[0]!.caption }).evaluateAll((els) => {
    const boxes = els.map((e) => e.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height);
    return boxes[0]!.left;
  });
  expect(left).toBeGreaterThanOrEqual(panel.x + panel.width);

  await picker.getByLabel("Find an act").fill(SOLO_ACT.name);
  await page.keyboard.press("Enter");
  await expect.poll(() => state(A.c, SOLO_ACT.id)).toEqual([PHOTOS[0]!.id]);
  // Ticked now: on the next photo it is quick pick 1 — the digit links it
  await picker.getByLabel("Find an act").fill("");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(`2 / ${PHOTOS.length}`)).toBeVisible();
  const quick = picker.getByTestId("quick-acts");
  await expect(quick.getByRole("button", { name: `1: ${SOLO_ACT.name}, 1 photo` })).toBeVisible();
  await page.keyboard.press("1");
  await expect.poll(() => state(A.c, SOLO_ACT.id)).toEqual([PHOTOS[0]!.id, PHOTOS[1]!.id].sort());
  await expect(quick.getByRole("button", { name: `1: ${SOLO_ACT.name}, 2 photos, this photo linked` })).toBeVisible();
  // Again: takes this photo back
  await page.keyboard.press("1");
  await expect.poll(() => state(A.c, SOLO_ACT.id)).toEqual([PHOTOS[0]!.id]);
});

test("⇧A arms an act, P links it on each photo while paging, ⇧P takes it off; the info panel lists it", async ({ page }) => {
  const picker = await openViewer(page, 0);
  await page.getByRole("radio", { name: /Arm for P/ }).click();
  await picker.getByLabel("Find an act").fill(SOLO_ACT.name);
  await page.keyboard.press("Enter");
  await expect(picker).toHaveCount(0);
  await expect(page.getByTestId("armed-act")).toContainText(SOLO_ACT.name);
  // Arming does not rate this photo
  expect(await state(A.c, SOLO_ACT.id)).toBeNull();

  await page.keyboard.press("p");
  await expect.poll(() => state(A.c, SOLO_ACT.id)).toEqual([PHOTOS[0]!.id]);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("p");
  await expect.poll(() => state(A.c, SOLO_ACT.id)).toEqual([PHOTOS[0]!.id, PHOTOS[1]!.id].sort());
  await page.keyboard.press("Shift+P");
  await expect.poll(() => state(A.c, SOLO_ACT.id)).toEqual([PHOTOS[0]!.id]);

  // The info panel (I): Ada's acts, this photo's marked — × takes it back
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("i");
  const section = page.getByTestId("photo-intensity-section");
  await expect(section.getByRole("list", { name: `Acts of ${A.name} (${A.icg})` })).toContainText(SOLO_ACT.name);
  await section.getByRole("button", { name: `Take this photo back from ${SOLO_ACT.name} — ${A.name} (${A.icg})` }).click();
  await expect.poll(() => state(A.c, SOLO_ACT.id)).toEqual([]);
});

test("a grid selection: Act… rates the act on every selected photo of the people chosen", async ({ page }) => {
  await page.goto(`/sets/${SET}`);
  // The first click can land before the page is interactive — click until the selection bar shows
  const act = page.getByRole("button", { name: "Act…" });
  await expect(async () => {
    if (!(await act.isVisible())) await page.getByRole("button", { name: "Select all", exact: true }).click();
    await expect(act).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 20_000 });
  await act.click();
  const picker = page.getByTestId("photo-act-picker");
  await picker.getByRole("button", { name: `${B.name} (${B.icg})` }).click();
  await picker.getByLabel("Find an act").fill(GG_ACT.name);
  await page.keyboard.press("Enter");
  const all = PHOTOS.map((m) => m.id).sort();
  await expect.poll(() => state(A.c, GG_ACT.id)).toEqual(all);
  await expect.poll(() => state(B.c, GG_ACT.id)).toEqual(all);
});

test("⇧⏎ rates the act and unfolds its extras to refine for the one person chosen", async ({ page }) => {
  const picker = await openViewer(page, 0);
  await picker.getByLabel("Find an act").fill(SOLO_ACT.name);
  await page.keyboard.press("Shift+Enter");
  await expect.poll(() => state(A.c, SOLO_ACT.id)).toEqual([PHOTOS[0]!.id]);
  await picker.getByRole("button", { name: `${EXTRA.name} for ${SOLO_ACT.name} — ${A.name} (${A.icg})` }).click();
  await expect
    .poll(async () =>
      (
        await db.query(
          `SELECT cae.mode FROM "ContributionActExtra" cae JOIN "ContributionAct" ca ON ca.id = cae."contributionActId" WHERE ca."contributionId" = $1 AND cae."extraId" = $2`,
          [A.c, EXTRA.id],
        )
      ).rows,
    )
    .toEqual([{ mode: "ADD" }]);
});

test("a giving/receiving pair is one row; each person's side decides which act she gets; ⇄ swaps; sides last while paging", async ({ page }) => {
  const picker = await openViewer(page, 0);
  await picker.getByRole("button", { name: `${B.name} (${B.icg})` }).click();
  await picker.getByLabel("Find an act").fill(`Test rim ${RUN}`);
  // One row for the pair
  await expect(picker.getByRole("option")).toHaveCount(1);
  const ada = picker.getByRole("radiogroup", { name: `Test Ada ${RUN}'s side` });
  const bel = picker.getByRole("radiogroup", { name: `Test Bel ${RUN}'s side` });
  // Receiving unless set: Ada gives
  await expect(bel.getByRole("radio", { name: "receiving" })).toHaveAttribute("aria-checked", "true");
  await ada.getByRole("radio", { name: "giving" }).click();
  await page.keyboard.press("Enter");
  await expect.poll(() => state(A.c, GIVE.id)).toEqual([PHOTOS[0]!.id]);
  await expect.poll(() => state(B.c, GET.id)).toEqual([PHOTOS[0]!.id]);
  expect(await state(A.c, GET.id)).toBeNull();
  expect(await state(B.c, GIVE.id)).toBeNull();

  // Next photo: the sides stay; ⇄ swaps them
  await picker.getByLabel("Find an act").fill("");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(`2 / ${PHOTOS.length}`)).toBeVisible();
  await picker.getByLabel("Find an act").fill(`Test rim ${RUN}`);
  await expect(ada.getByRole("radio", { name: "giving" })).toHaveAttribute("aria-checked", "true");
  await picker.getByRole("button", { name: "Swap sides" }).click();
  await expect(bel.getByRole("radio", { name: "giving" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Enter");
  await expect.poll(() => state(B.c, GIVE.id)).toEqual([PHOTOS[1]!.id]);
  await expect.poll(() => state(A.c, GET.id)).toEqual([PHOTOS[1]!.id]);
});

test("arming a pair keeps the sides: P paints giving on the one and receiving on the other", async ({ page }) => {
  const picker = await openViewer(page, 0);
  await page.getByRole("radio", { name: /Arm for P/ }).click();
  await picker.getByRole("button", { name: `${B.name} (${B.icg})` }).click();
  await picker.getByLabel("Find an act").fill(`Test rim ${RUN}`);
  await picker.getByRole("radiogroup", { name: `Test Bel ${RUN}'s side` }).getByRole("radio", { name: "giving" }).click();
  await picker.getByLabel("Find an act").press("Enter");
  await expect(page.getByTestId("armed-act")).toContainText(`Test rim ${RUN} · Test Ada ${RUN} receiving, Test Bel ${RUN} giving`);
  await expect(picker).toHaveCount(0);
  await page.keyboard.press("p");
  await expect.poll(() => state(B.c, GIVE.id)).toEqual([PHOTOS[0]!.id]);
  await expect.poll(() => state(A.c, GET.id)).toEqual([PHOTOS[0]!.id]);
});
