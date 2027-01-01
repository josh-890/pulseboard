import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Own vs inherited tags on images (2027-01-01, with the user): on an image a tag says "this struck me", what its set or
// session passes down is context. A plain filter term on images asks the image's own tags; the chip's level "own or
// inherited" (@all) adds the set's and session's. The facet panel counts own · total; the tag page's Images tab
// shows own first; the palette marks a tag the image inherits (↳ from set …) and setting it there makes it the
// image's own — the chip keeps a ↳. Own fixture group, tag, session, set and three images (removed afterwards).

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const SESSION = `e2e-session-owninh-${RUN}`;
const SET = `e2e-set-owninh-${RUN}`;
const GROUP = `e2e-owninh-${RUN}`;
const TAG = `outdoorx-${RUN}`;
const TAG_ID = `ce2eowninh${RUN}`;
const m = (k: number) => `${SESSION}-${k}`;

test.describe.configure({ mode: "serial", timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO tag_group (id, name, slug, "sortOrder") VALUES ($1, $2, $1, -4000)`, [GROUP, `E2E own ${RUN}`]);
  await db.query(`INSERT INTO tag_definition (id, "groupId", name, slug) VALUES ($1, $2, $3, $3)`, [TAG_ID, GROUP, TAG]);
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Own ${RUN}`]);
  await db.query(`INSERT INTO "Set" (id, type, title, "updatedAt") VALUES ($1, 'photo', $2, now())`, [SET, `Own ${RUN}`]);
  await db.query(`INSERT INTO "SetSession" ("setId", "sessionId", "isPrimary") VALUES ($1, $2, true)`, [SET, SESSION]);
  for (const k of [1, 2, 3]) {
    await db.query(
      `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", "fileRef", "updatedAt")
       VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 600, 900, 'e2e/none.jpg', now())`,
      [m(k), SESSION, `${m(k)}.jpg`],
    );
    await db.query(`INSERT INTO "SetMediaItem" ("setId", "mediaItemId", "sortOrder") VALUES ($1, $2, $3)`, [SET, m(k), k]);
  }
  // the set carries it (context) — and it struck the user on image 1
  await db.query(`INSERT INTO set_tag ("setId", "tagDefinitionId") VALUES ($1, $2)`, [SET, TAG_ID]);
  await db.query(`INSERT INTO media_item_tag ("mediaItemId", "tagDefinitionId") VALUES ($1, $2)`, [m(1), TAG_ID]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM media_item_tag WHERE "mediaItemId" LIKE $1`, [`${SESSION}-%`]);
  await db.query(`DELETE FROM set_tag WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "SetMediaItem" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SetSession" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "Set" WHERE id = $1`, [SET]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  await db.query(`DELETE FROM tag_definition WHERE id = $1`, [TAG_ID]);
  await db.query(`DELETE FROM tag_group WHERE id = $1`, [GROUP]);
  await db.end();
});

test("a plain filter finds the images' own tag; 'own or inherited' adds the set's", async ({ page }) => {
  await page.goto(`/sets/${SET}?tags=${encodeURIComponent(`${GROUP}:${TAG}`)}`);
  await expect(page.getByText("1 of 3 images")).toBeVisible();
  const level = page.getByRole("combobox").filter({ has: page.locator("option", { hasText: "own or inherited" }) });
  await expect(level).toHaveValue("any");
  await expect(level.locator("option:checked")).toHaveText("on the image");
  // In dev a Fast Refresh right after load can swallow the first change — retry until the URL follows
  await expect(async () => {
    await level.selectOption("all");
    await expect(page).toHaveURL(/tags=%40all%3A/, { timeout: 2000 });
  }).toPass({ timeout: 30_000, intervals: [1000] });
  await expect(page.getByText("3 of 3 images")).toBeVisible();
});

test("the facet panel counts own · total", async ({ page }) => {
  await page.goto(`/sets/${SET}`);
  await page.getByRole("button", { name: "Filter by tags" }).click();
  // own 1 (image 1) · 3 with the set's
  await expect(page.getByRole("button", { name: `${TAG} 1 · 3` })).toBeVisible();
});

test("the tag page shows an image's own tag first; inherited on request", async ({ page }) => {
  await page.goto(`/tags/${TAG_ID}`);
  await expect(page.getByRole("link", { name: "Own only · show inherited too" })).toBeVisible();
  await expect(page.locator('nav a[href*="tab=images"]')).toContainText("1");
  await page.getByRole("link", { name: "Own only · show inherited too" }).click();
  await expect(page).toHaveURL(/own=0/);
  await expect(page.locator('nav a[href*="tab=images"]')).toContainText("3");
});

test("the palette marks an inherited tag; setting it keeps a ↳ on the chip", async ({ page }) => {
  await page.goto(`/sets/${SET}`);
  // image 2 inherits it from the set
  await page.locator(`[data-media-id="${m(2)}"], [data-id="${m(2)}"]`).first().dblclick();
  await page.keyboard.press("i");
  await page.keyboard.press("t");
  const input = page.getByPlaceholder(/type to find or create/);
  await input.fill(TAG);
  const row = page.getByTestId(`tag-palette-item-${TAG}`).first();
  await expect(row.getByTestId("tag-palette-inherited")).toContainText("from set");
  await row.click();
  await expect
    .poll(async () => (await db.query(`SELECT 1 FROM media_item_tag WHERE "mediaItemId" = $1 AND "tagDefinitionId" = $2`, [m(2), TAG_ID])).rowCount)
    .toBe(1);
  // the row is ticked now and still says where else it comes from; the info panel's chip carries the ↳
  await expect(row).toHaveAttribute("aria-checked", "true");
  await expect(row.getByTestId("tag-palette-inherited")).toContainText("from set");
  await expect(page.getByTestId("tag-chip-also-inherited").first()).toBeVisible();
});
