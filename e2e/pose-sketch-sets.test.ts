import "dotenv/config";
import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";

// Pose sketch sets (2026-12-06): a base sketch per Base posture × view, drawn from its starting
// pose; a variant derived from it for a value (only the moved part stored); a placeholder
// dismissed and restored; the Composer tile follows the chosen posture — the variant under it,
// the ★ with a derive dot under another; a section's view set in its panel.
// Own fixtures: a throwaway path placed first (its Base posture section groups the library while
// the test runs), two postures, two leg values; a set with one photo. Detection is off.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const PATH = `E2ESets${RUN}`;
const PATH_ID = `e2e-sspath-${RUN}`;
const SEC_BASE = `e2e-ssbase-${RUN}`;
const SEC_LEGS = `e2e-sslegs-${RUN}`;
const G_BASE = `e2e-ssgbase-${RUN}`;
const G_LEGS = `e2e-ssglegs-${RUN}`;
const SIT = `e2e-sit-${RUN}`;
const KNEEL = `e2e-kneel-${RUN}`;
const APART = `e2e-apart-${RUN}`;
const CROSS = `e2e-cross-${RUN}`;
const SESSION = `e2e-session-ss-${RUN}`;
const SET = `e2e-set-ss-${RUN}`;
const PHOTO = `${SESSION}-1`;

test.describe.configure({ mode: "serial", timeout: 120_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO composer_path (id, name, "sortOrder") VALUES ($1, $2, -1000)`, [PATH_ID, PATH]);
  await db.query(`INSERT INTO composer_section (id, "pathId", name, "sortOrder", view) VALUES ($1, $2, 'Base posture', 0, 'side'), ($3, $2, 'Legs', 1, 'front')`, [
    SEC_BASE,
    PATH_ID,
    SEC_LEGS,
  ]);
  await db.query(`INSERT INTO tag_group (id, name, slug, "composerChoice") VALUES ($1, $2, $1, 'ONE'), ($3, $4, $3, 'MANY')`, [G_BASE, `Posture ${RUN}`, G_LEGS, `Leg position ${RUN}`]);
  await db.query(`INSERT INTO composer_section_group ("sectionId", "groupId") VALUES ($1, $2), ($3, $4)`, [SEC_BASE, G_BASE, SEC_LEGS, G_LEGS]);
  for (const [id, g, i] of [
    [SIT, G_BASE, 0],
    [KNEEL, G_BASE, 1],
    [APART, G_LEGS, 0],
    [CROSS, G_LEGS, 1],
  ] as const)
    await db.query(`INSERT INTO tag_definition (id, "groupId", name, slug, "nameNorm", "sortOrder") VALUES ($1, $2, $1, $1, $1, $3)`, [id, g, i]);
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Sets ${RUN}`]);
  await db.query(`INSERT INTO "Set" (id, type, title, "updatedAt") VALUES ($1, 'photo', $2, now())`, [SET, `Sets ${RUN}`]);
  await db.query(`INSERT INTO "SetSession" ("setId", "sessionId", "isPrimary") VALUES ($1, $2, true)`, [SET, SESSION]);
  await db.query(
    `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", "fileRef", "updatedAt")
     VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 600, 900, 'e2e/none.jpg', now())`,
    [PHOTO, SESSION, `${PHOTO}.jpg`],
  );
  await db.query(`INSERT INTO "SetMediaItem" ("setId", "mediaItemId", "sortOrder") VALUES ($1, $2, 1)`, [SET, PHOTO]);
});

test.afterAll(async () => {
  const tags = [SIT, KNEEL, APART, CROSS];
  await db.query(`DELETE FROM pose_sketch WHERE "parentId" IN (SELECT id FROM pose_sketch WHERE "baseTagId" = ANY($1))`, [tags]);
  await db.query(`DELETE FROM pose_sketch WHERE "baseTagId" = ANY($1) OR id IN (SELECT "sketchId" FROM pose_sketch_tag WHERE "tagId" = ANY($1))`, [tags]);
  await db.query(`DELETE FROM "MediaItemTag" WHERE "mediaItemId" = $1`, [PHOTO]).catch(() => {});
  await db.query(`DELETE FROM tag_definition WHERE id = ANY($1)`, [tags]);
  await db.query(`DELETE FROM composer_path WHERE id = $1`, [PATH_ID]);
  await db.query(`DELETE FROM tag_group WHERE id IN ($1, $2)`, [G_BASE, G_LEGS]);
  await db.query(`DELETE FROM "SetMediaItem" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SetSession" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "Set" WHERE id = $1`, [SET]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  await db.end();
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as Window & { __poseDetectOff?: boolean }).__poseDetectOff = true;
  });
});

const section = (page: Page) => page.locator(`[data-testid="composer-sketches-section"][data-section="${SIT}"]`);
const frontSlot = (page: Page) => section(page).locator('[data-testid="composer-sketch-slot"][data-view="front"]');
const placeholder = (page: Page, tag: string) => frontSlot(page).locator(`[data-testid="composer-sketch-placeholder"][data-tag="${tag}"]`);
const baseRow = async () => (await db.query(`SELECT * FROM pose_sketch WHERE kind = 'base' AND "baseTagId" = $1 AND view = 'front'`, [SIT])).rows[0];
const variantRow = async () =>
  (await db.query(`SELECT s.*, l."isPrimary" FROM pose_sketch s JOIN pose_sketch_tag l ON l."sketchId" = s.id WHERE s.kind = 'variant' AND l."tagId" = $1`, [APART])).rows[0];

test("a base sketch per posture × view, a variant derived from it, a placeholder dismissed and restored", async ({ page }) => {
  await page.goto("/settings/catalogs/composer");
  await page.getByTestId("composer-view-sketches").click();
  await expect(section(page).getByTestId("composer-sketch-slot")).toHaveCount(2);
  await expect(section(page).getByTestId("composer-sketch-empty-slot")).toHaveCount(2);

  // Draw the front base sketch: it starts from the sitting-front pose
  await frontSlot(page).getByTestId("composer-sketch-draw-base").click();
  const tracer = page.getByTestId("pose-tracer");
  await expect(tracer.getByTestId("pose-tracer-status")).toContainText("front base sketch");
  await expect(tracer.getByTestId("pose-tracer-slot")).toContainText(`${SIT} · front`);
  await tracer.getByTestId("pose-tracer-save").click();
  await expect(tracer).toHaveCount(0, { timeout: 30_000 });
  await expect.poll(async () => (await baseRow())?.kind).toBe("base");
  expect((await baseRow()).parentId).toBeNull();

  // Placeholders for both leg values under the front base sketch
  await expect(placeholder(page, APART)).toBeVisible({ timeout: 30_000 });
  await expect(placeholder(page, CROSS)).toBeVisible();

  // Derive legs-apart: every part inherited until her left leg moves
  await placeholder(page, APART).getByTestId("composer-sketch-derive").click();
  await expect(tracer.getByTestId("pose-variant-part-lLeg")).toHaveAttribute("data-state", "inherited");
  await tracer.locator('[data-joint="lAnkle"]').press("Shift+ArrowRight");
  await tracer.locator('[data-joint="lAnkle"]').press("Shift+ArrowRight");
  await expect(tracer.getByTestId("pose-variant-part-lLeg")).toHaveAttribute("data-state", "own");
  await expect(tracer.getByTestId("pose-variant-part-torso")).toHaveAttribute("data-state", "inherited");
  // Emphasis from the section: the legs drawn in the accent colour in the preview
  await expect(tracer.locator('[data-testid="pose-figure"] [data-em="true"]').first()).toBeVisible();
  await tracer.getByTestId("pose-tracer-save").click();
  await expect(tracer).toHaveCount(0, { timeout: 30_000 });

  await expect.poll(async () => (await variantRow())?.parentId).toBe((await baseRow()).id);
  const v = await variantRow();
  expect(v.isPrimary).toBe(true);
  expect(v.baseTagId).toBe(SIT);
  expect(v.view).toBe("front");
  expect(Object.keys(v.figure.parts)).toEqual(["lLeg"]);
  // The drawn variant replaces its placeholder
  await expect(placeholder(page, APART)).toHaveCount(0, { timeout: 30_000 });
  await expect(frontSlot(page).locator(`[data-testid="composer-sketch"][data-kind="variant"]`)).toHaveCount(1);

  // Doesn't fit: the placeholder hides; shown again on request, and restored
  await placeholder(page, CROSS).getByTestId("composer-sketch-dismiss").click();
  await expect(placeholder(page, CROSS)).toHaveCount(0, { timeout: 30_000 });
  await page.getByTestId("composer-sketches-show-hidden").check();
  await expect(placeholder(page, CROSS)).toHaveAttribute("data-hidden", "true");
  await placeholder(page, CROSS).getByTestId("composer-sketch-undismiss").click();
  await expect(placeholder(page, CROSS)).not.toHaveAttribute("data-hidden", "true", { timeout: 30_000 });

  // The base cannot be deleted while it has variants
  page.once("dialog", (d) => void d.accept());
  await frontSlot(page).locator('[data-testid="composer-sketch"][data-kind="base"]').getByTestId("composer-sketch-delete").click();
  await expect(page.getByText(/has 1 variant/)).toBeVisible({ timeout: 30_000 });
  expect(await baseRow()).toBeTruthy();
});

test("the Composer tile follows the chosen posture: the variant under it, the ★ with a derive dot under another", async ({ page }) => {
  await page.goto(`/sets/${SET}/compose?photo=${PHOTO}`);
  await page.getByTestId(`composer-path-${PATH}`).click();
  const tile = (name: string) => page.locator(`[data-testid="composer-tile"][data-tag="${name}"]`);

  await tile(SIT).click();
  await expect(tile(APART).locator("[data-pose-fallback]")).toHaveCount(0);
  await expect(tile(APART).getByTestId("pose-figure")).toBeVisible();
  await expect(page.getByTestId("composer-tile-derive")).toHaveCount(0);

  // Kneeling has no variant of legs-apart: the ★ stands in, a dot offers to derive one
  // (the posture facet answers one value: it folded after the pick — reopen it)
  await page.locator(`[data-testid="composer-facet"][data-facet="Posture ${RUN}"]`).getByRole("button").click();
  await tile(KNEEL).click();
  await expect(tile(APART).locator('[data-pose-fallback="true"]')).toHaveCount(1);
  await page.getByTestId("composer-tile-derive").click();
  // No front base sketch for kneeling yet: the way there is named
  await expect(page.getByText(new RegExp(`No front base sketch for ${KNEEL}`))).toBeVisible();
  await expect(page.getByTestId("pose-tracer")).toHaveCount(0);
});

test("a section's view is set in its panel", async ({ page }) => {
  await page.goto("/settings/catalogs/composer");
  await page.locator(`[data-testid="composer-tree-path"][data-name="${PATH}"]`).getByTestId("composer-tree-select").click();
  await page.locator(`[data-testid="composer-tree-section"][data-name="Legs"]`).getByTestId("composer-tree-select").click();
  const view = page.getByTestId("composer-section-view");
  await expect(view.getByRole("radio", { name: "From the front" })).toHaveAttribute("aria-checked", "true");
  await view.getByRole("radio", { name: "From the side" }).click();
  await expect.poll(async () => (await db.query(`SELECT view FROM composer_section WHERE id = $1`, [SEC_LEGS])).rows[0].view, { timeout: 30_000 }).toBe("side");
});

test("a facet's and a value's view override the section's", async ({ page }) => {
  await page.goto("/settings/catalogs/composer");
  const pick = (kind: string, name: string) => page.locator(`[data-testid="composer-tree-${kind}"][data-name="${name}"]`).getByTestId("composer-tree-select").click();
  await pick("path", PATH);
  await pick("section", "Legs");
  await pick("facet", `Leg position ${RUN}`);
  const facetView = page.getByTestId("composer-facet-view");
  await expect(facetView.getByRole("radio", { name: /As section/ })).toHaveAttribute("aria-checked", "true");
  await facetView.getByRole("radio", { name: "From the front" }).click();
  await expect.poll(async () => (await db.query(`SELECT "composerView" FROM tag_group WHERE id = $1`, [G_LEGS])).rows[0].composerView, { timeout: 30_000 }).toBe("front");

  await pick("value", CROSS);
  const valueView = page.getByTestId("composer-value-view");
  await expect(valueView.getByRole("radio", { name: /As facet \(front\)/ })).toHaveAttribute("aria-checked", "true", { timeout: 30_000 });
  await valueView.getByRole("radio", { name: "Off" }).click();
  await expect.poll(async () => (await db.query(`SELECT "composerView" FROM tag_definition WHERE id = $1`, [CROSS])).rows[0].composerView, { timeout: 30_000 }).toBe("none");
});
