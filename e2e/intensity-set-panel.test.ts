import "dotenv/config";
import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";

// Rating from the gallery (2026-12-02, grilling round 3 — U2): with the panel
// open a click opens the viewer with the picker docked (as always, 2026-12-03);
// Ctrl-click or the checkbox selects, and the panel's picker rates the selection.
// Each person's peak sits on top with its photo; the peak tile wears a crown;
// the gallery shows all · rated · unrated, sorts by level, focuses a person.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const SESSION = `e2e-session-sp-${RUN}`;
const SET = `e2e-set-sp-${RUN}`;
const A = { id: `e2e-person-spa-${RUN}`, icg: `E2E-SPA-${RUN}`.toUpperCase(), name: `Ada ${RUN}`, c: `${SESSION}-ca` };
const B = { id: `e2e-person-spb-${RUN}`, icg: `E2E-SPB-${RUN}`.toUpperCase(), name: `Bel ${RUN}`, c: `${SESSION}-cb` };
const LOW = { id: `e2e-act-splow-${RUN}`, name: `Splow ${RUN}` };
const HIGH = { id: `e2e-act-sphigh-${RUN}`, name: `Sphigh ${RUN}` };
const PHOTOS = [1, 2, 3].map((n) => ({ id: `${SESSION}-m${n}`, caption: `Sp photo ${n} ${RUN}` }));

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  for (const p of [A, B]) {
    await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [p.id, p.icg]);
    await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${p.id}-a`, p.id, p.name]);
  }
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Sp session ${RUN}`]);
  await db.query(`INSERT INTO "Set" (id, title, type, "updatedAt") VALUES ($1, $2, 'photo', now())`, [SET, `Sp set ${RUN}`]);
  await db.query(`INSERT INTO "SetSession" ("setId", "sessionId", "isPrimary") VALUES ($1, $2, true)`, [SET, SESSION]);
  for (const p of [A, B]) {
    await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [p.c, SESSION, p.id]);
  }
  await db.query(`INSERT INTO "IntensityAct" (id, "scenarioId", name, level) VALUES ($1, 'dsit-solo', $2, 2), ($3, 'dsit-solo', $4, 4)`, [LOW.id, LOW.name, HIGH.id, HIGH.name]);
  for (const [i, m] of PHOTOS.entries()) {
    await db.query(
      `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", caption, "fileRef", "createdAt", "updatedAt")
       VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 400, 600, $4, 'e2e/none.jpg', now() - ($5 || ' minutes')::interval, now())`,
      [m.id, SESSION, `${m.id}.jpg`, m.caption, String(i)],
    );
    await db.query(`INSERT INTO "SetMediaItem" ("setId", "mediaItemId", "sortOrder") VALUES ($1, $2, $3)`, [SET, m.id, i]);
  }
});

test.beforeEach(async ({ context }) => {
  await db.query(`DELETE FROM "ContributionAct" WHERE "contributionId" IN ($1, $2)`, [A.c, B.c]);
  // The panel opens as it was left — open
  await context.addCookies([{ name: "pulseboard-intensity-panel", value: "1", url: "http://localhost:3000" }]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ContributionAct" WHERE "contributionId" IN ($1, $2)`, [A.c, B.c]);
  await db.query(`DELETE FROM "SetMediaItem" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetSession" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetParticipant" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "Set" WHERE id = $1`, [SET]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "IntensityAct" WHERE id IN ($1, $2)`, [LOW.id, HIGH.id]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  for (const p of [A, B]) {
    await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [p.id]);
    await db.query(`DELETE FROM "Person" WHERE id = $1`, [p.id]);
  }
  await db.end();
});

/** An act of a lead linked to photos (by index) */
async function link(c: string, actId: string, photos: number[]) {
  const id = `${c}-${actId}`;
  await db.query(`INSERT INTO "ContributionAct" (id, "contributionId", "actId") VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [id, c, actId]);
  for (const n of photos) await db.query(`INSERT INTO "ContributionActMedia" ("contributionActId", "mediaItemId") VALUES ($1, $2)`, [id, PHOTOS[n]!.id]);
}
const linked = async (c: string, actId: string) =>
  (
    await db.query<{ m: string }>(
      `SELECT cam."mediaItemId" AS m FROM "ContributionActMedia" cam JOIN "ContributionAct" ca ON ca.id = cam."contributionActId" WHERE ca."contributionId" = $1 AND ca."actId" = $2 ORDER BY 1`,
      [c, actId],
    )
  ).rows.map((r) => PHOTOS.findIndex((p) => p.id === r.m));

async function openSet(page: Page) {
  await page.goto(`/sets/${SET}`);
  const panel = page.getByRole("region", { name: "Intensity panel" });
  await expect(panel).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: PHOTOS[0]!.caption, exact: true })).toBeVisible();
  return panel;
}
const tile = (page: Page, n: number) => page.locator(`[data-media-id="${PHOTOS[n]!.id}"]`);
const order = async (page: Page) =>
  (await page.locator("[data-media-id]").evaluateAll((els) => els.map((e) => e.getAttribute("data-media-id")))).map((id) => PHOTOS.findIndex((p) => p.id === id));

test("Ctrl-click selects (no viewer); the panel's picker rates it; the crown and the peak photo follow", async ({ page }) => {
  const panel = await openSet(page);
  await tile(page, 0).click({ modifiers: ["Control"] });
  await expect(page.getByRole("button", { name: "Rate an act on this photo" })).toHaveCount(0);
  await expect(panel.getByTestId("picker-target")).toContainText("1 photo");
  const picker = panel.getByTestId("photo-act-picker");
  await expect(picker.getByTestId("picker-participants")).toBeFocused();
  await page.keyboard.press("a");
  await page.keyboard.press("Enter");
  await picker.getByLabel("Find an act").fill("sphigh");
  await page.keyboard.press("Enter");
  await expect.poll(() => linked(A.c, HIGH.id)).toEqual([0]);

  // The crown on her peak tile, her peak with its photo on top
  await expect(tile(page, 0).getByTestId("peak-crown")).toHaveAttribute("aria-label", new RegExp(`Peak of ${A.name}`));
  const row = panel.getByTestId("peak-row").filter({ hasText: A.name });
  await expect(row.getByLabel("peak 4")).toBeVisible();
  // Another photo selected, then the peak photo brings the selection back to it
  await tile(page, 2).click({ modifiers: ["Control"] });
  await expect(tile(page, 2)).toHaveClass(/ring-2/);
  await row.getByRole("button", { name: new RegExp(`The peak photo of ${A.name}`) }).click();
  await expect(tile(page, 0)).toHaveClass(/ring-2/);
  await expect(tile(page, 2)).not.toHaveClass(/ring-2/);
});

test("all · rated · unrated, and sorted by level", async ({ page }) => {
  await link(A.c, LOW.id, [0]);
  await link(A.c, HIGH.id, [1]);
  await openSet(page);
  await tile(page, 0).click({ modifiers: ["Control"] });
  const filter = page.getByTestId("rated-filter").first();
  await filter.getByRole("radio", { name: "Unrated", exact: true }).click();
  await expect.poll(() => order(page)).toEqual([2]);
  await filter.getByRole("radio", { name: "Rated", exact: true }).click();
  await expect.poll(() => order(page)).toEqual([0, 1]);
  await filter.getByRole("radio", { name: "All", exact: true }).click();
  await expect.poll(() => order(page)).toEqual([0, 1, 2]);

  await page.getByRole("combobox").filter({ hasText: /User defined|A → Z|Newest|Oldest|Largest|Level/ }).first().click();
  await page.getByRole("option", { name: "Level" }).click();
  await expect.poll(() => order(page)).toEqual([1, 0, 2]);
  await page.getByRole("combobox").filter({ hasText: "Level" }).first().click();
  await page.getByRole("option", { name: "User defined" }).click();
});

test("focus on a person: her photos with acts stay bright, the others dim", async ({ page }) => {
  await link(A.c, LOW.id, [0]);
  await link(B.c, HIGH.id, [1]);
  const panel = await openSet(page);
  await panel.getByRole("button", { name: new RegExp(`Focus the gallery on ${A.name}`) }).click();
  await expect(tile(page, 0)).not.toHaveAttribute("data-dimmed");
  await expect(tile(page, 1)).toHaveAttribute("data-dimmed", "true");
  await expect(tile(page, 2)).toHaveAttribute("data-dimmed", "true");
  await panel.getByRole("button", { name: new RegExp(`Focus the gallery on ${A.name}`) }).click();
  await expect(tile(page, 1)).not.toHaveAttribute("data-dimmed");
});

test("a click opens the viewer with the picker docked, as with the panel closed; her acts show their photos", async ({ page }) => {
  await link(A.c, LOW.id, [0, 2]);
  const panel = await openSet(page);
  // Nothing selected: Ada's acts, with their photos
  await expect(panel.getByTestId("her-acts").getByTestId("act-thumbs").getByRole("button")).toHaveCount(2);
  await tile(page, 1).click();
  await expect(page.getByTestId("lightbox-rate-panel")).toBeVisible({ timeout: 15_000 });
});

test("Esc closes the panel first, the next Esc goes back to the list; keys in the panel stay in it", async ({ page }) => {
  // Reached from the list, so Esc on the set means "back to the list"
  await page.goto(`/sets?type=all&q=${encodeURIComponent(RUN)}`);
  await page.getByRole("heading", { name: `Sp set ${RUN}`, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/sets/${SET}`));
  const panel = page.getByRole("region", { name: "Intensity panel" });
  await expect(panel).toBeVisible({ timeout: 20_000 });

  // ← in the picker's participant row does not page to another set
  await tile(page, 0).click({ modifiers: ["Control"] });
  await expect(panel.getByTestId("picker-participants")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(page).toHaveURL(new RegExp(`/sets/${SET}`));

  // Esc in the panel closes it; the selection's Esc clears, then Esc closes from the page too
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/sets/${SET}`));
  await page.keyboard.press("Escape"); // the selection
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/sets(\?|$)/);
});

test("men on camera unfold: a note and a relation per man; the picker's chip shows the note", async ({ page }) => {
  // A Relation group of our own while dev has none
  const group = `e2e-xg-rel-${RUN}`;
  const partner = `e2e-x-relpartner-${RUN}`;
  const had = (await db.query(`SELECT 1 FROM "IntensityExtraGroup" WHERE name = 'Relation'`)).rowCount;
  if (!had) {
    await db.query(`INSERT INTO "IntensityExtraGroup" (id, name) VALUES ($1, 'Relation')`, [group]);
    await db.query(`INSERT INTO "IntensityExtra" (id, name, points, "groupId") VALUES ($1, $2, -0.5, $3)`, [partner, `Life partner ${RUN}`, group]);
  }
  await db.query(`UPDATE "Session" SET "menOnCamera" = 1 WHERE id = $1`, [SESSION]);
  try {
    const panel = await openSet(page);
    const men = panel.getByTestId("men-on-camera");
    await men.getByRole("button", { name: "Men on camera — notes and relation" }).click();
    await men.getByLabel("Note on M1").fill("the blond one");
    await men.getByLabel("Note on M1").press("Enter");
    if (!had) await men.getByRole("radio", { name: `M1 Life partner ${RUN}` }).click();
    await expect
      .poll(async () => (await db.query(`SELECT note, "relationExtraId" AS r FROM "SessionMan" WHERE "sessionId" = $1`, [SESSION])).rows)
      .toEqual([{ note: "the blond one", r: had ? null : partner }]);
    // The picker: M1 the blond one
    await tile(page, 0).click({ modifiers: ["Control"] });
    await expect(panel.getByTestId("picker-participants").getByRole("button", { name: /M1\s*the blond one/ })).toBeVisible();
    // One man fewer: he goes with his note
    await men.getByRole("button", { name: "One man fewer" }).click();
    await expect.poll(async () => (await db.query(`SELECT 1 FROM "SessionMan" WHERE "sessionId" = $1`, [SESSION])).rowCount).toBe(0);
  } finally {
    await db.query(`DELETE FROM "SessionMan" WHERE "sessionId" = $1`, [SESSION]);
    await db.query(`UPDATE "Session" SET "menOnCamera" = NULL WHERE id = $1`, [SESSION]);
    if (!had) {
      await db.query(`DELETE FROM "IntensityExtra" WHERE id = $1`, [partner]);
      await db.query(`DELETE FROM "IntensityExtraGroup" WHERE id = $1`, [group]);
    }
  }
});

test("a relation from the Connections is named where the value is explained — the tile's hover, the peak strip", async ({ page }) => {
  const extra = `e2e-x-twin-${RUN}`;
  const role = `e2e-role-twin-${RUN}`;
  await db.query(`INSERT INTO "IntensityExtra" (id, name, points) VALUES ($1, $2, 1.5)`, [extra, `Twin bonus ${RUN}`]);
  await db.query(`INSERT INTO "RelationshipRole" (id, name, slug, "inverseName", "isSymmetric", "intensityExtraId") VALUES ($1, $2, $3, $2, true, $4)`, [
    role,
    `Twin ${RUN}`,
    `twin-${RUN}`,
    extra,
  ]);
  await db.query(`INSERT INTO "PersonRelationship" (id, "personId", "toPersonId", "roleId") VALUES ($1, $2, $3, $4)`, [`${role}-r`, A.id, B.id, role]);
  try {
    // Both do the low act (2) on photo 1: twins, +1.5 → 3.5
    await link(A.c, LOW.id, [0]);
    await link(B.c, LOW.id, [0]);
    const panel = await openSet(page);
    await expect(tile(page, 0).getByTestId("photo-intensity")).toHaveAttribute("aria-label", new RegExp(`Intensity 3\\.5 — .*Twin ${RUN} with Bel ${RUN} \\+1\\.5`));
    const rowOf = (p: typeof A) => panel.getByTestId("peak-row").filter({ has: page.getByRole("button", { name: new RegExp(`^${p.name} \\(`) }) });
    await expect(rowOf(A).getByTestId("peak-relation")).toContainText(`Twin ${RUN} with Bel ${RUN} +1.5`);
    await expect(rowOf(B).getByTestId("peak-relation")).toContainText(`Twin ${RUN} with Ada ${RUN} +1.5`);
    // Panel closed: the sidebar's intensity box names it too
    await panel.getByRole("button", { name: "Close the intensity panel" }).click();
    await expect(page.getByTestId("summary-relation").first()).toContainText(`${LOW.name} · Twin ${RUN} with`);
  } finally {
    await db.query(`DELETE FROM "PersonRelationship" WHERE "roleId" = $1`, [role]);
    await db.query(`DELETE FROM "RelationshipRole" WHERE id = $1`, [role]);
    await db.query(`DELETE FROM "IntensityExtra" WHERE id = $1`, [extra]);
  }
});
