import "dotenv/config";
import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";

// Pose figures (2026-12-05): Settings → Composer → a value → Trace a figure. Detection
// is switched off (window.__poseDetectOff) so the standing template comes up; a point
// is dragged and nudged, the front arm chosen, the figure saved — it shows in the
// value panel — then removed. A throwaway path of its own.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const PATH = `E2E Pose ${RUN}`;
const PATH_ID = `e2e-ppath-${RUN}`;
const SECTION_ID = `e2e-psec-${RUN}`;
const FACET = `E2E Pose facet ${RUN}`;
const FACET_ID = `e2e-pgroup-${RUN}`;
const VALUE = `e2e-pose-${RUN}`;
const SESSION = `e2e-session-pose-${RUN}`;
const PHOTO = `${SESSION}-1`;

test.describe.configure({ mode: "serial", timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO tag_group (id, name, slug) VALUES ($1, $2, $1)`, [FACET_ID, FACET]);
  await db.query(`INSERT INTO tag_definition (id, "groupId", name, slug, "nameNorm", "sortOrder") VALUES ($1, $2, $1, $1, $1, 0)`, [VALUE, FACET_ID]);
  await db.query(`INSERT INTO composer_path (id, name, "sortOrder") VALUES ($1, $2, 999)`, [PATH_ID, PATH]);
  await db.query(`INSERT INTO composer_section (id, "pathId", name, "sortOrder") VALUES ($1, $2, 'Main', 0)`, [SECTION_ID, PATH_ID]);
  await db.query(`INSERT INTO composer_section_group ("sectionId", "groupId") VALUES ($1, $2)`, [SECTION_ID, FACET_ID]);
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Pose ${RUN}`]);
  await db.query(
    `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", "fileRef", "updatedAt")
     VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 600, 900, 'e2e/none.jpg', now())`,
    [PHOTO, SESSION, `${PHOTO}.jpg`],
  );
  await db.query(`INSERT INTO tag_example (id, "tagId", "mediaItemId", "isTitle") VALUES ($1, $2, $3, true)`, [`e2e-pex-${RUN}`, VALUE, PHOTO]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM tag_example WHERE "tagId" = $1`, [VALUE]);
  await db.query(`DELETE FROM tag_definition WHERE id = $1`, [VALUE]);
  await db.query(`DELETE FROM composer_path WHERE id = $1`, [PATH_ID]);
  await db.query(`DELETE FROM tag_group WHERE id = $1`, [FACET_ID]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  await db.end();
});

const select = (page: Page, kind: string, name: string) =>
  page.locator(`[data-testid="composer-tree-${kind}"][data-name="${name}"]`).getByTestId("composer-tree-select").click();

const stored = async () => (await db.query(`SELECT "poseFigure" FROM tag_definition WHERE id = $1`, [VALUE])).rows[0].poseFigure;

test("trace a figure on the value's example, save it, see it, remove it", async ({ page }) => {
  await page.addInitScript(() => {
    (window as Window & { __poseDetectOff?: boolean }).__poseDetectOff = true;
  });
  await page.goto("/settings/catalogs/composer");
  await select(page, "path", PATH);
  await select(page, "section", "Main");
  await select(page, "facet", FACET);
  await select(page, "value", VALUE);
  await expect(page.getByTestId("composer-panel-value")).toBeVisible();

  await page.getByTestId("composer-pose-open").click();
  const dialog = page.getByTestId("composer-pose-dialog");
  await expect(dialog.getByTestId("composer-pose-status")).toHaveText("Place the points by hand");
  // The template: every joint but the toes, and the figure in both previews
  await expect(dialog.locator("[data-joint]")).toHaveCount(13);
  await expect(dialog.getByTestId("pose-figure")).toHaveCount(2);

  // Drag her left wrist up and out, nudge it with the keyboard
  const wrist = dialog.locator('[data-joint="lWrist"]');
  const box = (await wrist.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y - 120, { steps: 6 });
  await page.mouse.up();
  await wrist.press("Shift+ArrowUp");
  await dialog.getByTestId("composer-pose-front-arms").getByRole("radio", { name: "Her left" }).click();
  await dialog.getByTestId("composer-pose-feet").click();
  await expect(dialog.locator("[data-joint]")).toHaveCount(15);

  await dialog.getByTestId("composer-pose-save").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("composer-pose").getByTestId("pose-figure")).toBeVisible();

  const fig = await stored();
  expect(fig.v).toBe(1);
  expect(fig.mediaItemId).toBe(PHOTO);
  expect(fig.front).toEqual({ arms: "left", legs: "none" });
  expect(fig.joints.lToe).toBeTruthy();
  // Template wrist sits at y ≈ 0.5; dragged up 120 px and nudged
  expect(fig.joints.lWrist[1]).toBeLessThan(0.45);
  // The back arm is drawn lighter
  await expect(page.getByTestId("composer-pose").locator('[data-layer="back"]')).toHaveCount(1);

  // Re-opening shows the saved figure, not a new proposal
  await page.getByTestId("composer-pose-open").click();
  await expect(page.getByTestId("composer-pose-status")).toHaveText("The saved figure — drag the points to change it");
  await page.getByRole("button", { name: "Cancel" }).click();

  await page.getByTestId("composer-pose-clear").click();
  await expect(page.getByTestId("composer-pose").getByTestId("pose-figure")).toHaveCount(0);
  await expect.poll(stored).toBeNull();
});
