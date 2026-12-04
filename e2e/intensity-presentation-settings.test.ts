import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Presentation, round 4 P3 (2026-12-04): a ladder's Exposure × Details table is
// edited in Settings → Intensity (the ladder's Presentation), an act says its own
// anchors, and the Atlas lists the carried-over Exposure grades to check.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const LADDER = { id: `e2e-ladder-ps-${RUN}`, name: `Psladder ${RUN}` };
const ACT = { id: `e2e-act-ps-${RUN}`, name: `Psshow ${RUN}` };
const SESSION = `e2e-session-ps-${RUN}`;
const A = { id: `e2e-person-psa-${RUN}`, icg: `E2E-PSA-${RUN}`.toUpperCase(), name: `Psa ${RUN}`, c: `${SESSION}-ca` };
const PHOTO = `${SESSION}-m1`;
const MATRIX = [
  [-1, -0.5, -0.5, -0.5, 0, 0, 0],
  [-0.5, -0.5, 0, 0, 0.5, 0.5, 1],
  [-0.5, 0, 0.5, 0.5, 1, 1, 1.5],
  [-0.5, 0, 0.5, 1, 1.5, 1.5, 2],
];

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "IntensityLadder" (id, name, presentation, "presentationMatrix", "exposureAnchors", "sortOrder") VALUES ($1, $2, true, $3, $4, 99)`, [
    LADDER.id,
    LADDER.name,
    JSON.stringify(MATRIX),
    JSON.stringify(["held back", "free", "pushed", "all"]),
  ]);
  await db.query(`INSERT INTO "IntensityAct" (id, "scenarioId", name, level, "ladderId") VALUES ($1, 'dsit-solo', $2, 2, $3)`, [ACT.id, ACT.name, LADDER.id]);
  await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [A.id, A.icg]);
  await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${A.id}-a`, A.id, A.name]);
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Ps session ${RUN}`]);
  await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [A.c, SESSION, A.id]);
  await db.query(
    `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", "fileRef", "createdAt", "updatedAt")
     VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 400, 600, 'e2e/none.jpg', now(), now())`,
    [PHOTO, SESSION, `${PHOTO}.jpg`],
  );
  await db.query(`INSERT INTO "ContributionAct" (id, "contributionId", "actId") VALUES ($1, $2, $3)`, [`${A.c}-act`, A.c, ACT.id]);
  // A grade carried over from a Pose actlet — unchecked
  await db.query(`INSERT INTO "ContributionActMedia" ("contributionActId", "mediaItemId", exposure, "exposureChecked") VALUES ($1, $2, 2, false)`, [`${A.c}-act`, PHOTO]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ContributionAct" WHERE "contributionId" = $1`, [A.c]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [A.id]);
  await db.query(`DELETE FROM "Person" WHERE id = $1`, [A.id]);
  await db.query(`DELETE FROM "IntensityAct" WHERE id = $1`, [ACT.id]);
  await db.query(`DELETE FROM "IntensityLadder" WHERE id = $1`, [LADDER.id]);
  await db.end();
});

const matrix = async () => (await db.query<{ m: number[][] }>(`SELECT "presentationMatrix" AS m FROM "IntensityLadder" WHERE id = $1`, [LADDER.id])).rows[0]!.m;

test("the ladder's table and anchors are edited in Settings; an act says its own anchors", async ({ page }) => {
  await page.goto("/settings/catalogs/intensity");
  const panel = page.getByTestId("intensity-ladders");
  await panel.getByRole("button", { name: `Presentation of ${LADDER.name}` }).click();
  const editor = page.getByTestId(`presentation-${LADDER.name}`);
  await expect(editor).toBeVisible();

  // A cell: Maximal · XXL 2 → 2.5
  const cell = editor.getByRole("textbox", { name: "Maximal · XXL" });
  await expect(cell).toHaveValue("+2");
  await cell.fill("2.5");
  await cell.press("Enter");
  await expect.poll(async () => (await matrix())[3]![6]).toBe(2.5);
  await editor.screenshot({ path: `test-results/presentation-editor-${RUN}.png` });

  // A grade's words
  const words = editor.getByRole("textbox", { name: `${LADDER.name}: what Clear means` });
  await words.fill("free in view");
  await words.blur();
  await expect.poll(async () => (await db.query(`SELECT "exposureAnchors" AS a FROM "IntensityLadder" WHERE id = $1`, [LADDER.id])).rows[0]!.a[1]).toBe("free in view");

  // Start from Display × 0.5
  await editor.getByRole("button", { name: "×0.5" }).click();
  await expect.poll(async () => (await matrix())[3]).toEqual([-0.5, 0, 0.5, 0.5, 1, 1, 1]);

  // The act says Emphasised its own way; the others stay the ladder's
  await page.locator(`[data-act-id="${ACT.id}"]`).click();
  const own = page.getByTestId("act-exposure-anchors").getByRole("textbox", { name: `${ACT.name}: what Emphasised means` });
  await own.fill("pushed right at the camera");
  await own.blur();
  await expect
    .poll(async () => (await db.query(`SELECT "exposureAnchors" AS a FROM "IntensityAct" WHERE id = $1`, [ACT.id])).rows[0]!.a)
    .toEqual(["held back", "free in view", "pushed right at the camera", "all"]);
});

test("the Atlas lists carried-over Exposure grades; confirming takes one off", async ({ page }) => {
  await page.goto("/atlas/intensity/exposure");
  const row = page.getByTestId("exposure-row").filter({ hasText: A.name });
  await expect(row).toContainText(ACT.name);
  await expect(row).toContainText("Emphasised · carried over");
  await expect(row.getByRole("link", { name: "Open photo" })).toHaveAttribute("href", `/sessions/${SESSION}?photo=${PHOTO}`);
  await page.getByTestId("exposure-to-check").screenshot({ path: `test-results/exposure-list-${RUN}.png` });
  await row.getByRole("button", { name: "Right as is" }).click();
  await expect(row).toHaveCount(0);
  await expect
    .poll(async () => (await db.query(`SELECT "exposureChecked" AS c FROM "ContributionActMedia" WHERE "mediaItemId" = $1`, [PHOTO])).rows[0]!.c)
    .toBe(true);
});
