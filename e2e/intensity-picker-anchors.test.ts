import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// S4 (2026-12-04): resting on an act in the picker shows its anchors beside the
// list — the band's actlets, the level, who is on it; without an anchor, recent
// photos stand in as samples.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const SESSION = `e2e-session-pa-${RUN}`;
const SET = `e2e-set-pa-${RUN}`;
const A = { id: `e2e-person-paa-${RUN}`, icg: `E2E-PAA-${RUN}`.toUpperCase(), name: `Paa ${RUN}`, c: `${SESSION}-ca` };
const ANCHORED = { id: `e2e-act-pa1-${RUN}`, name: `Paanchored ${RUN}`, actlet: `e2e-al-pa1-${RUN}` };
const SAMPLED = { id: `e2e-act-pa2-${RUN}`, name: `Pasampled ${RUN}` };
const PHOTOS = [`${SESSION}-m1`, `${SESSION}-m2`, `${SESSION}-m3`];
const CAPTION = `Pa photo ${RUN}`;
// A word only the actlet's description holds (not the run id — the first test searches that)
const WORD = `zq${[...RUN].reverse().join("")}`;

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [A.id, A.icg]);
  await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${A.id}-a`, A.id, A.name]);
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Pa session ${RUN}`]);
  await db.query(`INSERT INTO "Set" (id, title, type, "updatedAt") VALUES ($1, $2, 'photo', now())`, [SET, `Pa set ${RUN}`]);
  await db.query(`INSERT INTO "SetSession" ("setId", "sessionId", "isPrimary") VALUES ($1, $2, true)`, [SET, SESSION]);
  await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [A.c, SESSION, A.id]);
  await db.query(`INSERT INTO "IntensityAct" (id, "scenarioId", name, level) VALUES ($1, 'dsit-solo', $2, 2), ($3, 'dsit-solo', $4, 3)`, [ANCHORED.id, ANCHORED.name, SAMPLED.id, SAMPLED.name]);
  await db.query(`INSERT INTO "IntensityActlet" (id, "actId", name, points, "sortOrder", description) VALUES ($1, $2, 'Arched', 0.5, 1, $3)`, [ANCHORED.actlet, ANCHORED.id, `Bent back, ${WORD}`]);
  for (const [i, id] of PHOTOS.entries()) {
    await db.query(
      `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", caption, "fileRef", "createdAt", "updatedAt")
       VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 400, 600, $4, 'e2e/none.jpg', now(), now())`,
      [id, SESSION, `${id}.jpg`, i === 0 ? CAPTION : null],
    );
    await db.query(`INSERT INTO "SetMediaItem" ("setId", "mediaItemId", "sortOrder") VALUES ($1, $2, $3)`, [SET, id, i]);
  }
  await db.query(`INSERT INTO "ContributionAct" (id, "contributionId", "actId") VALUES ($1, $2, $3), ($4, $2, $5)`, [`${A.c}-a1`, A.c, ANCHORED.id, `${A.c}-a2`, SAMPLED.id]);
  // Anchored: m2 the anchor of "· Arched", m3 rated but no anchor. Sampled: m3 only, no anchor.
  await db.query(
    `INSERT INTO "ContributionActMedia" ("contributionActId", "mediaItemId", "isAnchor") VALUES ($1, $3, true), ($1, $4, false), ($2, $4, false)`,
    [`${A.c}-a1`, `${A.c}-a2`, PHOTOS[1], PHOTOS[2]],
  );
  await db.query(`INSERT INTO "ContributionActMediaActlet" ("contributionActId", "mediaItemId", "actletId") VALUES ($1, $2, $3)`, [`${A.c}-a1`, PHOTOS[1], ANCHORED.actlet]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ContributionAct" WHERE "contributionId" = $1`, [A.c]);
  await db.query(`DELETE FROM "SetMediaItem" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetSession" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetParticipant" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "Set" WHERE id = $1`, [SET]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "IntensityAct" WHERE id IN ($1, $2)`, [ANCHORED.id, SAMPLED.id]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [A.id]);
  await db.query(`DELETE FROM "Person" WHERE id = $1`, [A.id]);
  await db.end();
});

test("resting on an act shows its anchors; without one, recent photos as samples", async ({ page }) => {
  await page.goto(`/sets/${SET}`);
  await page.getByRole("button", { name: CAPTION }).hover();
  await page.getByRole("button", { name: "Open image" }).first().click();
  await expect(page.getByRole("button", { name: "Rate an act on this photo" })).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press("a");
  const picker = page.getByTestId("photo-act-picker");
  await expect(picker).toBeVisible();
  await picker.getByRole("textbox").fill(RUN);

  const preview = page.getByTestId("act-anchors");
  await picker.getByRole("button", { name: ANCHORED.name }).hover();
  await expect(preview).toBeVisible();
  await expect(preview).toContainText(`${ANCHORED.name} · anchors`);
  await expect(preview.getByTestId("act-anchor")).toHaveCount(1);
  await expect(preview.getByTestId("act-anchor")).toContainText("Arched");
  await expect(preview.getByTestId("act-anchor")).toContainText(`${A.name} (${A.icg})`);
  await expect(preview.getByTestId("act-anchor")).toContainText("2.5");
  await page.screenshot({ path: `test-results/picker-anchors-${RUN}.png` });

  await picker.getByRole("button", { name: SAMPLED.name }).hover();
  await expect(preview).toContainText(`${SAMPLED.name} · recent photos — no anchor set yet`);
  await expect(preview.getByTestId("act-anchor")).toHaveCount(1);
  await expect(preview.getByTestId("act-anchor")).toContainText("the act alone");

  // Leaving the list puts it away; ↓ from the search shows it again
  await page.mouse.move(5, 5);
  await expect(preview).toHaveCount(0);
  await picker.getByRole("textbox").focus();
  await page.keyboard.press("ArrowDown");
  await expect(preview).toBeVisible();
  await page.keyboard.type("x");
  await expect(preview).toHaveCount(0);
});

test("an actlet's description finds it in the picker search", async ({ page }) => {
  await page.goto(`/sets/${SET}`);
  await page.getByRole("button", { name: CAPTION }).hover();
  await page.getByRole("button", { name: "Open image" }).first().click();
  await expect(page.getByRole("button", { name: "Rate an act on this photo" })).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press("a");
  const picker = page.getByTestId("photo-act-picker");
  await picker.getByRole("textbox").fill(WORD);
  await expect(picker.getByTestId("actlet-via")).toHaveText(`· Arched — “${WORD}”`);
});
