import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Presentation (2026-12-04, round 4): an act on a ladder with presentation shows
// Region (Pussy by default), Exposure (Clear, the anchor beneath) and Details (the
// size icons) in its card; ⏎ stores them on the photo, checked, and the value and
// the labels follow. A camera tag on the photo suggests its Details size.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const SESSION = `e2e-session-pr-${RUN}`;
const SET = `e2e-set-pr-${RUN}`;
const A = { id: `e2e-person-pra-${RUN}`, icg: `E2E-PRA-${RUN}`.toUpperCase(), name: `Pra ${RUN}`, c: `${SESSION}-ca` };
const LADDER = `e2e-ladder-pr-${RUN}`;
const ACT = {
  id: `e2e-act-pr-${RUN}`,
  name: `Prshow ${RUN}`,
  region: `e2e-ag-prregion-${RUN}`,
  pussy: `e2e-al-prpussy-${RUN}`,
  anus: `e2e-al-pranus-${RUN}`,
  delta: `e2e-al-prdelta-${RUN}`,
};
const PHOTO = { id: `${SESSION}-m1`, caption: `Pr photo ${RUN}` };
const MATRIX = [
  [-1, -0.5, -0.5, -0.5, 0, 0, 0],
  [-0.5, -0.5, 0, 0, 0.5, 0.5, 1],
  [-0.5, 0, 0.5, 0.5, 1, 1, 1.5],
  [-0.5, 0, 0.5, 1, 1.5, 1.5, 2],
];
const ANCHORS = ["held back", "free in view", "pushed forward", "nothing held back"];

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [A.id, A.icg]);
  await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${A.id}-a`, A.id, A.name]);
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Pr session ${RUN}`]);
  await db.query(`INSERT INTO "Set" (id, title, type, "updatedAt") VALUES ($1, $2, 'photo', now())`, [SET, `Pr set ${RUN}`]);
  await db.query(`INSERT INTO "SetSession" ("setId", "sessionId", "isPrimary") VALUES ($1, $2, true)`, [SET, SESSION]);
  await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [A.c, SESSION, A.id]);
  await db.query(`INSERT INTO "IntensityLadder" (id, name, presentation, "presentationMatrix", "exposureAnchors") VALUES ($1, $2, true, $3, $4)`, [
    LADDER,
    `Pr ladder ${RUN}`,
    JSON.stringify(MATRIX),
    JSON.stringify(ANCHORS),
  ]);
  await db.query(`INSERT INTO "IntensityAct" (id, "scenarioId", name, level, "ladderId") VALUES ($1, 'dsit-solo', $2, 2, $3)`, [ACT.id, ACT.name, LADDER]);
  await db.query(`INSERT INTO "IntensityActletGroup" (id, "actId", name, "sortOrder", "isRegion") VALUES ($1, $2, 'Region', -1, true)`, [ACT.region, ACT.id]);
  await db.query(
    `INSERT INTO "IntensityActlet" (id, "actId", name, points, "groupId", "sortOrder") VALUES ($1, $4, 'Pussy', 0, $5, 1), ($2, $4, 'Anus', 1.5, $5, 2), ($3, $4, 'Delta', 1.5, $5, 3)`,
    [ACT.pussy, ACT.anus, ACT.delta, ACT.id, ACT.region],
  );
  await db.query(
    `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", caption, "fileRef", "createdAt", "updatedAt")
     VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 400, 600, $4, 'e2e/none.jpg', now(), now())`,
    [PHOTO.id, SESSION, `${PHOTO.id}.jpg`, PHOTO.caption],
  );
  await db.query(`INSERT INTO "SetMediaItem" ("setId", "mediaItemId", "sortOrder") VALUES ($1, $2, 0)`, [SET, PHOTO.id]);
  // The camera tag close-up on the photo suggests XL
  await db.query(`INSERT INTO media_item_tag ("mediaItemId", "tagDefinitionId") SELECT $1, id FROM tag_definition WHERE name = 'close-up' LIMIT 1`, [PHOTO.id]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ContributionAct" WHERE "contributionId" = $1`, [A.c]);
  await db.query(`DELETE FROM media_item_tag WHERE "mediaItemId" = $1`, [PHOTO.id]);
  await db.query(`DELETE FROM "SetMediaItem" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetSession" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetParticipant" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "Set" WHERE id = $1`, [SET]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "IntensityAct" WHERE id = $1`, [ACT.id]);
  await db.query(`DELETE FROM "IntensityLadder" WHERE id = $1`, [LADDER]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [A.id]);
  await db.query(`DELETE FROM "Person" WHERE id = $1`, [A.id]);
  await db.end();
});

test("the card sets Region, Exposure and Details in one ⏎ — stored checked, the value and the labels follow", async ({ page }) => {
  await page.goto(`/sets/${SET}`);
  await page.getByRole("button", { name: PHOTO.caption }).hover();
  await page.getByRole("button", { name: "Open image" }).first().click();
  await expect(page.getByRole("button", { name: "Rate an act on this photo" })).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press("a");
  const picker = page.getByTestId("photo-act-picker");
  await expect(picker).toBeVisible();
  await picker.getByRole("textbox").fill(`Prshow ${RUN}`);
  await page.keyboard.press("Enter");

  const card = page.getByTestId("act-detail-card");
  await expect(card).toBeVisible();
  // Region first as checkboxes, Pussy by default; Exposure Clear with its anchor; Details unsaid, XL suggested by the tag
  await expect(card.getByRole("checkbox", { name: "Region Pussy" })).toHaveAttribute("aria-checked", "true");
  await expect(card.getByRole("checkbox", { name: "Region Anus" })).toHaveAttribute("aria-checked", "false");
  await expect(card.getByRole("radio", { name: "Exposure Clear" })).toHaveAttribute("aria-checked", "true");
  await expect(card.getByTestId("card-hint")).toHaveText("free in view");
  await expect(card.getByRole("radio", { name: "Details —" })).toHaveAttribute("aria-checked", "true");
  await expect(card.getByRole("radio", { name: "Details XL" })).toHaveAttribute("data-suggested", "true");
  await expect(card.getByRole("radio", { name: "Details XXS" })).toHaveAttribute("title", "XXS — The subject a detail of a wide scene — the figure small in the frame");

  // One click chooses on a line not yet active — the options do not shift under the pointer
  const m = card.getByRole("radio", { name: "Details M" });
  const before = await m.boundingBox();
  await page.mouse.move(before!.x + before!.width / 2, before!.y + before!.height / 2);
  await page.mouse.down();
  expect(await m.boundingBox()).toEqual(before);
  await page.mouse.up();
  await expect(m).toHaveAttribute("aria-checked", "true");
  await card.focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  // Delta (digit 3) ticks Pussy and Anus too; then Exposure Emphasised (digit 3), Details XL (digit 6)
  await page.keyboard.press("3");
  await expect(card.getByRole("checkbox", { name: "Region Anus" })).toHaveAttribute("aria-checked", "true");
  await expect(card.getByRole("checkbox", { name: "Region as one view (Delta)" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("3");
  await expect(card.getByTestId("card-hint")).toHaveText("pushed forward");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("6");
  // 2 + the highest region 1.5 (not 3) + Emphasised · XL 1 = 4.5
  await expect(card.getByTestId("card-sum")).toContainText("4.5");
  await card.screenshot({ path: `test-results/presentation-card-${RUN}.png` });
  await page.keyboard.press("Enter");

  await expect
    .poll(async () =>
      (
        await db.query<{ exposure: number | null; details: number | null; checked: boolean }>(
          `SELECT cam.exposure, cam.details, cam."exposureChecked" AS checked FROM "ContributionActMedia" cam JOIN "ContributionAct" ca ON ca.id = cam."contributionActId" WHERE ca."contributionId" = $1`,
          [A.c],
        )
      ).rows,
    )
    .toEqual([{ exposure: 2, details: 5, checked: true }]);
  const marks = await db.query<{ n: string }>(
    `SELECT count(*) AS n FROM "ContributionActMediaActlet" x JOIN "ContributionAct" ca ON ca.id = x."contributionActId" WHERE ca."contributionId" = $1`,
    [A.c],
  );
  expect(Number(marks.rows[0]!.n)).toBe(3);
  // "On this photo" names it — Delta stands for Pussy and Anus
  await expect(page.getByTestId("on-this-photo")).toContainText("Delta · Emphasised · XL");
  await expect(page.getByTestId("on-this-photo")).not.toContainText("Pussy");
});
