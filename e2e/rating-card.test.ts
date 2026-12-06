import "dotenv/config";
import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";

// The new rating card (ADR-0036 round 6, S3): switched on in the rate panel; ① the women marked on the photo and the
// session's men; Display · Showing set for her alone goes on to the next photo; a DP from the presets with two men
// keeps the card on the photo (Set & stay); an act on the photo is tapped and deleted. Own fixtures on the DEV DB.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const SESSION = `e2e-session-rc-${RUN}`;
const SET = `e2e-set-rc-${RUN}`;
const A = { id: `e2e-person-rca-${RUN}`, icg: `E2E-RCA-${RUN}`.toUpperCase(), name: `Ada ${RUN}`, c: `${SESSION}-ca` };
const PHOTOS = [1, 2].map((n) => ({ id: `${SESSION}-m${n}`, caption: `Rc photo ${n} ${RUN}` }));

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [A.id, A.icg]);
  await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${A.id}-a`, A.id, A.name]);
  await db.query(`INSERT INTO "Session" (id, name, "menOnCamera", "updatedAt") VALUES ($1, $2, 2, now())`, [SESSION, `Rc session ${RUN}`]);
  await db.query(`INSERT INTO "Set" (id, title, type, "updatedAt") VALUES ($1, $2, 'photo', now())`, [SET, `Rc set ${RUN}`]);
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
  await db.query(`DELETE FROM "PhotoAct" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SetMediaItem" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetSession" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetParticipant" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "Set" WHERE id = $1`, [SET]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SessionMan" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [A.id]);
  await db.query(`DELETE FROM "Person" WHERE id = $1`, [A.id]);
  await db.end();
});

const acts = async () =>
  (await db.query<{ m: string | null; step: string | null; fills: string | null }>(
    `SELECT pa."mediaItemId" m, st.code step,
            (SELECT string_agg(f.opening || ':' || COALESCE('M' || f."manPosition", f."fillingId"), ',' ORDER BY f.opening) FROM "PhotoActFill" f WHERE f."photoActId" = pa.id) fills
       FROM "PhotoAct" pa LEFT JOIN "IntensityStep" st ON st.id = pa."stepId" WHERE pa."sessionId" = $1 ORDER BY pa."createdAt"`,
    [SESSION],
  )).rows.map((r) => `${r.m === PHOTOS[0]!.id ? "p1" : "p2"}:${r.step ?? r.fills}`);

async function openCard(page: Page) {
  await page.goto(`/sets/${SET}`);
  await page.evaluate(() => localStorage.setItem("rating-card-new", "1"));
  await page.reload();
  await page.getByRole("button", { name: PHOTOS[0]!.caption }).hover();
  await page.getByRole("button", { name: "Open image" }).first().click();
  await expect(page.getByRole("button", { name: "Rate an act on this photo" })).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press("a");
  const card = page.getByTestId("rating-card");
  await expect(card).toBeVisible({ timeout: 15_000 });
  return card;
}

test("sets Showing for her alone, a DP from the presets, and deletes an act", async ({ page }) => {
  const card = await openCard(page);
  // Alone and no men chosen: she is chosen; Display · Showing is the start
  await expect(card.getByRole("button", { name: A.name, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(card.getByRole("tab", { name: "Display" })).toHaveAttribute("aria-selected", "true");
  await card.getByRole("button", { name: "Set", exact: true }).click();
  await expect.poll(acts).toEqual(["p1:D4"]);

  // Photo 2: the suggestion; M1 + M2 → Sexual · Penetration · Presets · DP → Set & stay
  await expect(card.getByText("suggestion")).toBeVisible();
  await card.getByRole("button", { name: "M1", exact: true }).click();
  await card.getByRole("button", { name: "M2", exact: true }).click();
  await card.getByRole("tab", { name: "Sexual" }).click();
  await card.getByRole("button", { name: "Penetration", exact: true }).click();
  await card.getByRole("tab", { name: "Presets" }).click();
  await card.getByRole("button", { name: /^DP/ }).click();
  await expect(card.getByText("8", { exact: true }).first()).toBeVisible();
  await card.getByRole("button", { name: "Set & stay" }).click();
  await expect.poll(acts).toEqual(["p1:D4", "p2:PUSSY:M1,ANUS:M2"]);

  // The act stands on the photo: tap it, delete it
  await card.getByTitle("Tap to change or delete this act").filter({ hasText: "Sexual · DP" }).click();
  await card.getByRole("button", { name: "Delete" }).click();
  await expect.poll(acts).toEqual(["p1:D4"]);
});
