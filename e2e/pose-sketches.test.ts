import "dotenv/config";
import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";

// The pose sketch library (2026-12-05): Trace pose on a photo in the lightbox → an
// unnamed-group sketch with a Block and a Line → under Unsorted in Settings → Composer →
// Sketches; linked to a value from its panel (★, its tile's figure); grouped under a Base
// posture right on its card; edited; deleted. Detection is off (window.__poseDetectOff).
// Own fixtures: a set with one photo, a throwaway path with one value.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const PATH = `E2E Sketch ${RUN}`;
const PATH_ID = `e2e-skpath-${RUN}`;
const SECTION_ID = `e2e-sksec-${RUN}`;
const FACET = `E2E Sketch facet ${RUN}`;
const FACET_ID = `e2e-skgroup-${RUN}`;
const VALUE = `e2e-sketch-${RUN}`;
const SESSION = `e2e-session-sk-${RUN}`;
const SET = `e2e-set-sk-${RUN}`;
const PHOTO = `${SESSION}-1`;
const TITLE = `E2E pose ${RUN}`;

test.describe.configure({ mode: "serial", timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO tag_group (id, name, slug) VALUES ($1, $2, $1)`, [FACET_ID, FACET]);
  await db.query(`INSERT INTO tag_definition (id, "groupId", name, slug, "nameNorm", "sortOrder") VALUES ($1, $2, $1, $1, $1, 0)`, [VALUE, FACET_ID]);
  await db.query(`INSERT INTO composer_path (id, name, "sortOrder") VALUES ($1, $2, 999)`, [PATH_ID, PATH]);
  await db.query(`INSERT INTO composer_section (id, "pathId", name, "sortOrder") VALUES ($1, $2, 'Main', 0)`, [SECTION_ID, PATH_ID]);
  await db.query(`INSERT INTO composer_section_group ("sectionId", "groupId") VALUES ($1, $2)`, [SECTION_ID, FACET_ID]);
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Sketch ${RUN}`]);
  await db.query(`INSERT INTO "Set" (id, type, title, "updatedAt") VALUES ($1, 'photo', $2, now())`, [SET, `Sketch ${RUN}`]);
  await db.query(`INSERT INTO "SetSession" ("setId", "sessionId", "isPrimary") VALUES ($1, $2, true)`, [SET, SESSION]);
  await db.query(
    `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", "fileRef", "updatedAt")
     VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 600, 900, 'e2e/none.jpg', now())`,
    [PHOTO, SESSION, `${PHOTO}.jpg`],
  );
  await db.query(`INSERT INTO "SetMediaItem" ("setId", "mediaItemId", "sortOrder") VALUES ($1, $2, 1)`, [SET, PHOTO]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM pose_sketch WHERE name = $1 OR "sourceMediaItemId" = $2`, [TITLE, PHOTO]);
  await db.query(`DELETE FROM tag_definition WHERE id = $1`, [VALUE]);
  await db.query(`DELETE FROM composer_path WHERE id = $1`, [PATH_ID]);
  await db.query(`DELETE FROM tag_group WHERE id = $1`, [FACET_ID]);
  await db.query(`DELETE FROM "SetMediaItem" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SetSession" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "Set" WHERE id = $1`, [SET]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  await db.end();
});

const sketchRow = async () => (await db.query(`SELECT * FROM pose_sketch WHERE name = $1`, [TITLE])).rows[0];
const select = (page: Page, kind: string, name: string) =>
  page.locator(`[data-testid="composer-tree-${kind}"][data-name="${name}"]`).getByTestId("composer-tree-select").click();

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as Window & { __poseDetectOff?: boolean }).__poseDetectOff = true;
  });
});

test("Trace pose on a photo: a sketch with a Block and a Line lands under Unsorted", async ({ page }) => {
  await page.goto(`/sets/${SET}?photo=${PHOTO}`);
  const lightbox = page.getByRole("dialog", { name: "Media lightbox" });
  await expect(lightbox).toBeVisible();
  await lightbox.getByRole("button", { name: /Trace pose/ }).first().click();

  const tracer = page.getByTestId("pose-tracer");
  await expect(tracer.getByTestId("pose-tracer-status")).toHaveText("Place the points by hand");
  // 13 body points + the mid-back; details all off, the head ring a guide only (scale from the limbs)
  await expect(tracer.locator("[data-joint]")).toHaveCount(14);
  await expect(tracer.locator('[data-joint="headR"]')).toHaveCount(0);
  // Arrow keys move the point, not the lightbox's photo
  await tracer.locator('[data-joint="lWrist"]').press("Shift+ArrowUp");
  // Details: hands on → two more points
  await tracer.locator('[data-detail="hands"]').click();
  await expect(tracer.locator("[data-joint]")).toHaveCount(16);
  // Depth: a click on her right forearm makes it go behind (+ → −)
  await tracer.locator('[data-segment="rForearm"]').dispatchEvent("click");
  await expect(tracer.locator('[data-depth-mark="rForearm"]')).toHaveText("−");
  // Hide her left shin; symmetry with a vertical line
  await tracer.getByTestId("pose-hide-lLeg").click();
  await expect(tracer.getByTestId("pose-tracer-axis-vertical")).toBeDisabled();
  await tracer.locator('[data-sym="legs"]').click();
  await tracer.getByTestId("pose-tracer-axis-vertical").click();
  await expect(tracer.locator('[data-joint="axis-a"]')).toHaveCount(1);
  await tracer.getByTestId("pose-tracer-add-block").click();
  await tracer.getByTestId("pose-tracer-add-line").click();
  await expect(tracer.locator("[data-prop-handle]")).toHaveCount(4);
  await tracer.getByTestId("pose-tracer-name").fill(TITLE);
  await tracer.getByTestId("pose-tracer-save").click();
  // Saving revalidates the set pages (their Composer tiles) — slow in dev
  await expect(tracer).toHaveCount(0, { timeout: 30_000 });
  await expect(lightbox).toBeVisible();

  await expect.poll(async () => (await sketchRow())?.sourceMediaItemId).toBe(PHOTO);
  const row = await sketchRow();
  expect(row.baseTagId).toBeNull();
  expect(row.figure.props.map((p: { kind: string }) => p.kind)).toEqual(["block", "line"]);
  expect(row.figure.v).toBe(2);
  expect(row.figure.normLengths).toBe(true);
  expect(row.figure.details.hands).toBe(true);
  expect(row.figure.depth.rForearm).toBe(-1);
  expect(row.figure.hidden).toEqual(expect.arrayContaining(["lThigh", "lShin", "rThigh", "rShin"]));
  expect(row.figure.sym.legs).toBe(true);
  // A vertical line: both ends share x
  expect(row.figure.axis.a[0]).toBeCloseTo(row.figure.axis.b[0], 6);

  await page.goto("/settings/catalogs/composer");
  await page.getByTestId("composer-view-sketches").click();
  const unsorted = page.locator('[data-testid="composer-sketches-section"][data-section="Unsorted"]');
  await expect(unsorted.locator(`[data-sketch="${row.id}"]`)).toContainText(TITLE);
  await expect(unsorted.locator(`[data-sketch="${row.id}"]`).getByTestId("pose-figure")).toBeVisible();
});

test("link it to a value (★ on its tile), group it, edit it, delete it", async ({ page }) => {
  const id = (await sketchRow()).id;
  await page.goto("/settings/catalogs/composer");
  await select(page, "path", PATH);
  await select(page, "section", "Main");
  await select(page, "facet", FACET);
  await select(page, "value", VALUE);

  const block = page.getByTestId("composer-value-sketches");
  await block.getByTestId("composer-value-sketch-link").click();
  const picker = page.getByTestId("pose-sketch-picker");
  await picker.getByRole("searchbox").fill(TITLE);
  await picker.locator(`[data-sketch="${id}"]`).click();
  await expect(block.locator(`[data-sketch="${id}"]`)).toHaveAttribute("data-primary", "true", { timeout: 30_000 });
  const link = (await db.query(`SELECT "isPrimary" FROM pose_sketch_tag WHERE "sketchId" = $1 AND "tagId" = $2`, [id, VALUE])).rows[0];
  expect(link.isPrimary).toBe(true);

  // The library: the card names the tag with ★; a group set on the card moves it
  await page.getByTestId("composer-view-sketches").click();
  const card = page.locator(`[data-testid="composer-sketch"][data-sketch="${id}"]`);
  await expect(card).toContainText(`★ ${VALUE}`);
  const base = (await db.query(`SELECT t.id, t.name FROM tag_definition t JOIN tag_group g ON g.id = t."groupId"
     JOIN composer_section_group sg ON sg."groupId" = g.id JOIN composer_section s ON s.id = sg."sectionId"
     WHERE s.name = 'Base posture' ORDER BY t."sortOrder" LIMIT 1`)).rows[0];
  test.skip(!base, "no Base posture section in this database");
  await card.getByTestId("composer-sketch-base").selectOption(base.id);
  await expect(page.locator(`[data-testid="composer-sketches-section"][data-section="${base.name}"] [data-sketch="${id}"]`)).toBeVisible({ timeout: 30_000 });
  expect((await sketchRow()).baseTagId).toBe(base.id);

  // Edit re-opens the saved points; the title can change there
  await page.locator(`[data-testid="composer-sketch"][data-sketch="${id}"]`).getByTestId("composer-sketch-edit").click();
  const tracer = page.getByTestId("pose-tracer");
  await expect(tracer.getByTestId("pose-tracer-status")).toContainText("The saved sketch");
  await expect(tracer.locator("[data-prop-handle]")).toHaveCount(4);
  await tracer.getByRole("button", { name: "Cancel" }).click();

  // Delete asks first, because it is linked
  page.once("dialog", (d) => void d.accept());
  await page.locator(`[data-testid="composer-sketch"][data-sketch="${id}"]`).getByTestId("composer-sketch-delete").click();
  await expect(page.locator(`[data-sketch="${id}"]`)).toHaveCount(0, { timeout: 30_000 });
  await expect.poll(sketchRow).toBeUndefined();
});
