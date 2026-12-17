import "dotenv/config";
import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";

// The scene description (S4a–S4d, 2026-12-15): the description editor in the lightbox — the search line at the top
// (a name → its sentence, Ctrl+S saves the description, its acts derived), the suggestion on the next photo and
// ⏎ (save + next), the TEMPLATES group; the Szene strip (photos → a new Szene, its inspector, a mark on the Szene).
// Own fixtures on the DEV DB (the catalogue's names and templates must be there: the starting stock).

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const SESSION = `e2e-session-de-${RUN}`;
const A = { id: `e2e-person-dea-${RUN}`, icg: `E2E-DEA-${RUN}`.toUpperCase(), name: `Dora ${RUN}`, c: `${SESSION}-ca` };
const PHOTOS = [1, 2].map((n) => ({ id: `${SESSION}-m${n}`, caption: `De photo ${n} ${RUN}` }));

test.describe.configure({ mode: "serial", timeout: 120_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [A.id, A.icg]);
  await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${A.id}-a`, A.id, A.name]);
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `De session ${RUN}`]);
  await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [A.c, SESSION, A.id]);
  await db.query(`INSERT INTO "SessionMan" (id, "sessionId", position) VALUES ($1, $2, 1)`, [`${SESSION}-m1man`, SESSION]);
  for (const [i, m] of PHOTOS.entries()) {
    await db.query(
      `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", caption, "fileRef", "createdAt", "updatedAt")
       VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 400, 600, $4, 'e2e/none.jpg', now() - ($5 || ' minutes')::interval, now())`,
      [m.id, SESSION, `${m.id}.jpg`, m.caption, String(10 - i)],
    );
  }
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "PhotoAct" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "DescriptionTemplate" WHERE name = $1`, [`Spread ${RUN}`]);
  await db.query(`DELETE FROM "DescriptionTemplate" WHERE name LIKE $1`, [`New ${RUN}%`]);
  await db.query(`DELETE FROM "DescriptionBlock" WHERE "descriptionId" IN (SELECT id FROM "PhotoDescription" WHERE "sessionId" = $1)`, [SESSION]);
  await db.query(`DELETE FROM "PhotoDescription" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SessionScene" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM media_item_tag WHERE "mediaItemId" = ANY($1)`, [PHOTOS.map((p) => p.id)]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SessionMan" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [A.id]);
  await db.query(`DELETE FROM "Person" WHERE id = $1`, [A.id]);
  await db.end();
});

const described = async () =>
  (await db.query<{ m: string; n: number }>(
    `SELECT d."mediaItemId" m, (SELECT count(*)::int FROM "PhotoAct" pa WHERE pa."descriptionId" = d.id) n FROM "PhotoDescription" d WHERE d."sessionId" = $1 AND d."mediaItemId" IS NOT NULL ORDER BY d."mediaItemId"`,
    [SESSION],
  )).rows.map((r) => `${r.m === PHOTOS[0]!.id ? "p1" : "p2"}:${r.n}`);

async function openEditor(page: Page) {
  await page.goto(`/sessions/${SESSION}`);
  await page.evaluate(() => localStorage.setItem("rating-description", "1"));
  await page.reload();
  await page.getByRole("button", { name: "Open image" }).first().click();
  await page.keyboard.press("a");
  const search = page.getByRole("combobox", { name: "Describe — a name or words" });
  await expect(search).toBeFocused({ timeout: 20_000 });
  return search;
}

test("describes a photo by a name, saves it, and the next photo opens with the suggestion", async ({ page }) => {
  const search = await openEditor(page);
  await search.pressSequentially("blo");
  await expect(page.getByTestId("description-search").getByRole("option", { name: /Blowjob/ })).toBeVisible();
  await search.press("Enter");
  await expect(page.getByTestId("description-sentence").first()).toContainText("Blowjob");
  // the state at a glance (2026-12-16): unsaved before, saved after
  await expect(page.getByTestId("description-state")).toHaveAttribute("data-state", "unsaved");
  await page.keyboard.press("Control+s");
  await expect.poll(async () => (await described()).length, { timeout: 20_000 }).toBe(1);
  await expect(page.getByTestId("description-state")).toHaveAttribute("data-state", "saved");

  // ⏎ in the empty search: the next photo — undescribed, it opens with photo 1's description as the suggestion
  await search.press("Enter");
  await expect(page.getByTestId("description-suggested")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("description-state")).toHaveAttribute("data-state", "suggested");
  await expect(page.locator('[data-mark="ghost"]').first()).toBeVisible();
  await expect(page.getByTestId("description-sentence").first()).toContainText("Blowjob");
  // the Szene's list (2026-12-16): each entry shows what it is — its title, its value, its photo — not only file names
  const entry = page.getByTestId("description-scene-entry").first();
  await expect(entry).toContainText("Blowjob");
  await expect(entry.locator("img")).toHaveCount(1);
  await page.getByTestId("description-scene-list").screenshot({ path: process.env.SHOT_SCENE ?? "test-results/scene-list.png" });
  // ⏎ saves the suggestion as shown
  await page.getByRole("combobox", { name: "Describe — a name or words" }).press("Enter");
  await expect.poll(described, { timeout: 20_000 }).toEqual(["p1:1", "p2:1"]);
});

test("finds templates under TEMPLATES with the t filter", async ({ page }) => {
  const search = await openEditor(page);
  // the Szene's descriptions (2026-12-16): the other photo's Blowjob, whatever its direction; a click shows it as the suggestion
  const entry = page.getByTestId("description-scene-entry").first();
  await expect(entry).toContainText("Blowjob", { timeout: 20_000 });
  await entry.getByRole("button").first().click();
  await expect(page.getByTestId("description-suggested")).toBeVisible();
  await search.pressSequentially("t sp");
  await expect(page.getByTestId("description-search")).toContainText("Templates");
});

test("moves a photo into a new Szene and marks her on it", async ({ page }) => {
  await page.goto(`/sessions/${SESSION}`);
  const strip = page.getByTestId("scene-strip");
  await expect(strip).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Select" }).nth(1).click();
  page.once("dialog", (d) => void d.accept("Pool"));
  await strip.getByRole("button", { name: /new Szene/ }).click();
  await expect(page.getByTestId("scene-chip-2")).toContainText("Pool", { timeout: 20_000 });
  await page.getByTestId("scene-chip-2").click();
  const inspector = page.getByTestId("scene-inspector");
  await expect(inspector).toBeVisible();
  await inspector.getByRole("button", { name: "orgasm", exact: true }).click();
  await expect.poll(async () => (await db.query(`SELECT count(*)::int n FROM "SceneMark" m JOIN "SessionScene" s ON s.id = m."sceneId" WHERE s."sessionId" = $1`, [SESSION])).rows[0].n, { timeout: 20_000 }).toBe(1);
});

test("showing herself is a state in her person card, not an arrow (2026-12-16)", async ({ page }) => {
  const search = await openEditor(page);
  await search.pressSequentially("presenting pus");
  await page.getByTestId("description-search").getByRole("option", { name: /Presenting pussy/ }).first().click();
  const shows = page.getByTestId(`description-scope-${A.c}`);
  await expect(shows.getByTestId("description-shown-port")).toContainText("Presenting pussy");
  await expect(shows).toContainText("D5");
  await expect(page.getByTestId("description-scope-between")).not.toContainText("Presenting pussy");
  await page.screenshot({ path: process.env.SHOT ?? "test-results/shown-ports.png" });
});

test("groups what she shows into a block in her card, collapses it and saves it (2026-12-16)", async ({ page }) => {
  const search = await openEditor(page);
  for (const q of ["presenting pus", "showing an"]) {
    await search.pressSequentially(q);
    await page.getByTestId("description-search").getByRole("option").first().click();
  }
  const card = page.getByTestId(`description-scope-${A.c}`);
  await expect(card.getByTestId("description-shown-port")).toHaveCount(2);
  await card.getByRole("button", { name: "+ block" }).click();
  await card.getByLabel("Name of the new block").fill("Ass spread pose");
  for (const box of await card.getByTestId("description-grouping").getByRole("checkbox").all()) await box.check();
  await card.getByRole("button", { name: "group", exact: true }).click();
  const block = card.getByTestId("description-block");
  await expect(block.getByTestId("description-shown-port")).toHaveCount(2);
  await block.getByRole("button", { name: "Collapse Ass spread pose" }).click();
  // collapsed: the details that vary are pills in the block line (Simulink's mask) — set without opening it
  await expect(block.getByTestId("description-block-param").first()).toContainText("D5");
  await page.keyboard.press("Control+s");
  await expect.poll(async () => (await db.query(`SELECT count(*)::int n FROM "DescriptionBlock" b JOIN "PhotoDescription" d ON d.id = b."descriptionId" WHERE d."sessionId" = $1 AND b.name = 'Ass spread pose'`, [SESSION])).rows[0].n, { timeout: 20_000 }).toBe(1);
});

test("a block saved as a template links its photo; a star makes it a favourite, shown in the search and the overview (2026-12-16)", async ({ page }) => {
  await openEditor(page);
  const card = page.getByTestId(`description-scope-${A.c}`);
  const block = card.getByTestId("description-block");
  await expect(block).toHaveCount(1, { timeout: 20_000 });
  page.once("dialog", (d) => void d.accept(`Spread ${RUN}`));
  await block.getByRole("button", { name: /as a template/ }).click();
  const star = block.getByRole("button", { name: /favourite of/ });
  await expect(star).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press("Control+s");
  await expect.poll(async () => (await db.query(`SELECT count(*)::int n FROM "DescriptionBlock" b JOIN "DescriptionTemplate" t ON t.id = b."templateId" WHERE t.name = $1`, [`Spread ${RUN}`])).rows[0].n, { timeout: 20_000 }).toBe(1);
  await star.click();
  await expect.poll(async () => (await db.query(`SELECT count(*)::int n FROM "DescriptionTemplateFavorite" f JOIN "DescriptionTemplate" t ON t.id = f."templateId" WHERE t.name = $1`, [`Spread ${RUN}`])).rows[0].n, { timeout: 20_000 }).toBe(1);
  // at once, without reading the page again: the gallery's tile behind the viewer carries the 🔗 (same data as the viewer's pill)
  await expect(page.locator("[data-testid='photo-templates']").first()).toBeAttached({ timeout: 10_000 });
  // the panel shows that a template is used (violet band with its name) and the block wears violet + 🔗
  await expect(page.getByTestId("description-templates")).toContainText(`Spread ${RUN}`);
  await expect(block).toHaveAttribute("data-template", "true");
  // the gallery tile: its value pill carries the violet 🔗 of the template
  await page.goto(`/sessions/${SESSION}`);
  await expect(page.getByTestId("photo-templates").first()).toBeVisible({ timeout: 20_000 });
  await page.getByTestId("photo-templates").first().locator("..").screenshot({ path: process.env.SHOT_TILE ?? "test-results/tile-template.png" });
  // the overview shows it as a card with its favourite; the card opens its page with the favourite large
  await page.goto("/settings/catalogs/intensity/templates");
  const card2 = page.getByTestId(`template-card-Spread ${RUN}`);
  await expect(card2.getByLabel("has favourites")).toBeVisible({ timeout: 20_000 });
  await card2.getByRole("link").click();
  await expect(page.getByTestId("template-detail")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: /Take .* off the favourites/ })).toBeVisible();
});

test("two templates side by side: definitions on top, the photo large below (2026-12-16)", async ({ page }) => {
  await page.goto("/settings/catalogs/intensity/templates");
  const mine = page.getByTestId(`template-card-Spread ${RUN}`);
  await expect(mine).toBeVisible({ timeout: 20_000 });
  await mine.hover();
  await mine.getByRole("button", { name: `Compare Spread ${RUN}` }).click();
  await expect(page.getByTestId("template-compare-bar")).toContainText(`Spread ${RUN}`);
  const other = page.locator("[data-testid^='template-card-']").filter({ hasNot: page.getByText(`Spread ${RUN}`) }).first();
  await other.hover();
  await other.getByRole("button", { name: /^Compare / }).click();
  await expect(page).toHaveURL(/templates\/compare\?a=/, { timeout: 20_000 });
  const left = page.getByTestId("template-compare-a");
  await expect(left.getByLabel("Definition")).toContainText("show");
  // the photo comes in the medium size — not the thumbnail
  await expect(page.getByTestId("template-compare-photo-a")).toHaveAttribute("src", /./);
  expect(await page.getByTestId("template-compare-photo-a").getAttribute("src")).not.toMatch(/gallery_512|_512/);
});

test("a template is created, duplicated and deleted from its page (2026-12-16)", async ({ page }) => {
  await page.goto("/settings/catalogs/intensity/templates");
  await page.getByRole("button", { name: "New template" }).click();
  await page.getByLabel("Name of the new template").fill(`New ${RUN}`);
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByTestId("template-detail")).toContainText(`New ${RUN}`, { timeout: 20_000 });
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  await expect(page.getByRole("heading", { name: `New ${RUN} copy` })).toBeVisible({ timeout: 20_000 });
  for (const name of [`New ${RUN} copy`, `New ${RUN}`]) {
    if (name === `New ${RUN}`) {
      const id = (await db.query(`SELECT id FROM "DescriptionTemplate" WHERE name = $1`, [name])).rows[0].id;
      await page.goto(`/settings/catalogs/intensity/templates/${id}`);
    }
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("menuitem", { name: /Delete/ }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page).toHaveURL(/intensity\/templates$/, { timeout: 20_000 });
  }
  expect((await db.query(`SELECT count(*)::int n FROM "DescriptionTemplate" WHERE name LIKE $1`, [`New ${RUN}%`])).rows[0].n).toBe(0);
});

test("the description as blocks and lines between the panel and the photo (S6b, 2026-12-16)", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 950 });
  const search = await openEditor(page);
  // the user's sketch: M1 has vaginal sex with her, she inserts a finger into her anus — and she presents her pussy
  for (const q of ["m1 penis dora pussy", "dora hand dora anus", "presenting pus"]) {
    await search.pressSequentially(q);
    await search.press("Enter");
  }
  await page.getByTestId("description-canvas-toggle").click();
  const canvas = page.getByTestId("description-canvas");
  await expect(canvas).toBeVisible({ timeout: 20_000 });
  // her block and his, the verb as a block on the line with its name
  await expect(canvas.getByTestId(`graph-person-w:${A.c}`)).toBeVisible();
  // (earlier tests leave their sentences on this photo — look for the ones added here)
  await expect(canvas.getByTestId("graph-verb").filter({ hasText: "Vaginal sex" })).toBeVisible();
  await expect(canvas.getByTestId(`graph-person-w:${A.c}`)).toContainText("Pussy");
  await page.screenshot({ path: process.env.SHOT_CANVAS ?? "test-results/canvas.png" });
  // remembered: Alt+G hides it again
  await search.press("Alt+g");
  await expect(canvas).toBeHidden();
});

test("connects on the canvas: drag from a port, only fitting ports light up, pick the verb; edit it on the left; Del removes it (S6c, 2026-12-16)", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 950 });
  await openEditor(page);
  const toggle = page.getByTestId("description-canvas-toggle");
  if ((await toggle.getAttribute("aria-pressed")) !== "true") await toggle.click();
  const canvas = page.getByTestId("description-canvas");
  await expect(canvas).toBeVisible({ timeout: 20_000 });
  const before = await page.getByTestId("description-sentence").count();
  // + on M1's block pins his penis
  await canvas.getByRole("button", { name: /Add a port to M1/ }).click();
  // the groups: genital only by default — his hand (not intimate) shows after switching ni on
  await expect(page.getByRole("menuitem", { name: /^Hand/ })).toHaveCount(0);
  await page.getByTestId("graph-port-group-ni").click();
  await expect(page.getByRole("menuitem", { name: /^Hand/ })).toHaveCount(1);
  const item = page.getByRole("menuitem", { name: /^Penis/ });
  // the menu lies on top of the lightbox — the element at its centre is the item itself (it once opened behind it)
  const box = (await item.boundingBox())!;
  expect(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest("[role=menuitem]"), { x: box.x + box.width / 2, y: box.y + box.height / 2 })).toBe(true);
  await item.click();
  // the menu closes (its animation blocks the page's pointer for a moment)
  await expect(page.getByRole("menu")).toHaveCount(0);
  const m1 = canvas.getByTestId("graph-person-m:1");
  const from = m1.locator("div:has(> [data-testid='graph-port-Penis']) > .react-flow__handle");
  await expect(from).toBeVisible();
  // drag onto her block (Blender's lazy connect): it glows, the blocks keep their size; dropped, a menu picks port · verb
  const a = (await from.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 40, a.y + 20, { steps: 4 });
  const her = canvas.getByTestId(`graph-person-w:${A.c}`);
  await expect(her).toHaveAttribute("data-target", "true");
  const b = (await her.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
  const picker = page.getByTestId("graph-verb-picker");
  await expect(picker).toBeVisible();
  // the groups are shared with "Add a port" (ni was switched on there): her mouth shows; ni off hides it
  await expect(picker.getByRole("menuitem", { name: /^Mouth/ }).first()).toBeVisible();
  await picker.getByTestId("graph-port-group-ni").click();
  await expect(picker.getByRole("menuitem", { name: /^Mouth/ })).toHaveCount(0);
  await picker.getByRole("menuitem", { name: /^Pussy · insert/ }).click();
  // the same draft as the list: the sentence is there — and, selected, also in the Property Editor
  const editor = page.getByTestId("description-property-editor");
  await expect(page.getByTestId("description-sentence")).toHaveCount(before + 2);
  await expect(editor).toBeVisible();
  await expect(editor.getByTestId("description-sentence")).toHaveCount(1);
  // Del on the canvas removes the selected line
  await canvas.focus();
  await page.keyboard.press("Delete");
  await expect(page.getByTestId("description-sentence")).toHaveCount(before);
  // …and so does the × on a verb block: connect again (drop on her block), then ×
  {
    const a2 = (await from.boundingBox())!;
    await page.mouse.move(a2.x + a2.width / 2, a2.y + a2.height / 2);
    await page.mouse.down();
    await page.mouse.move(a2.x + 40, a2.y + 20, { steps: 4 });
    const b2 = (await her.boundingBox())!;
    await page.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2, { steps: 8 });
    await page.mouse.up();
    await page.getByTestId("graph-verb-picker").getByRole("menuitem", { name: /^Pussy · insert/ }).click();
    await expect(canvas.getByTestId("graph-verb")).toHaveCount(1);
    await canvas.getByTestId("graph-verb-remove").click();
    await expect(canvas.getByTestId("graph-verb")).toHaveCount(0);
  }
  // …and never the photo (2026-12-16: Del on the canvas once reached the lightbox and deleted photos with their files)
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  expect((await db.query(`SELECT count(*)::int n FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION])).rows[0].n).toBe(PHOTOS.length);
});

test("dives into a block between people and back (S6d, 2026-12-16)", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 950 });
  const search = await openEditor(page);
  const toggle = page.getByTestId("description-canvas-toggle");
  if ((await toggle.getAttribute("aria-pressed")) !== "true") await toggle.click();
  for (const q of ["m1 penis dora pussy", "m1 penis dora anus"]) {
    await search.pressSequentially(q);
    await search.press("Enter");
  }
  // group both (they connect two people) into a block — on the canvas it is one masked block
  const between = page.getByTestId("description-scope-between");
  await between.getByRole("button", { name: "+ block" }).click();
  await between.getByLabel("Name of the new block").fill("Both holes");
  for (const box of await between.getByTestId("description-grouping").getByRole("checkbox").all()) await box.check();
  await between.getByRole("button", { name: "group", exact: true }).click();
  const canvas = page.getByTestId("description-canvas");
  const masked = canvas.getByTestId("graph-template-Both holes");
  await expect(masked).toBeVisible({ timeout: 20_000 });
  await expect(canvas.getByTestId("graph-verb").filter({ hasText: "insert" })).toHaveCount(0);
  // double-click: inside it — the breadcrumb, its two verbs drawn open
  // click selects it, Tab dives in (a real double click does too — its timing cannot be replayed on the dev server)
  await masked.click();
  await expect(page.getByTestId("description-property-editor")).toBeVisible();
  await canvas.focus();
  await page.keyboard.press("Tab");
  await expect(canvas.getByTestId("graph-breadcrumb")).toContainText("Both holes");
  await expect(canvas.getByTestId("graph-verb")).toHaveCount(2);
  // Esc: back on the photo, the block masked again
  await canvas.focus();
  await page.keyboard.press("Escape");
  await expect(canvas.getByTestId("graph-breadcrumb")).toHaveCount(0);
  await expect(canvas.getByTestId("graph-template-Both holes")).toBeVisible();
  // the browser's double click dives in too
  await canvas.getByTestId("graph-template-Both holes").dispatchEvent("dblclick");
  await expect(canvas.getByTestId("graph-breadcrumb")).toContainText("Both holes");
});

test("the divider between the blocks and the photo moves and is remembered (2026-12-16)", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 950 });
  await openEditor(page);
  const toggle = page.getByTestId("description-canvas-toggle");
  if ((await toggle.getAttribute("aria-pressed")) !== "true") await toggle.click();
  const slot = page.getByTestId("lightbox-canvas-slot");
  const before = (await slot.boundingBox())!.width;
  const d = (await page.getByTestId("lightbox-canvas-divider").boundingBox())!;
  await page.mouse.move(d.x + d.width / 2, d.y + d.height / 2);
  await page.mouse.down();
  await page.mouse.move(d.x - 200, d.y + d.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await slot.boundingBox())!.width).toBeLessThan(before - 100);
  // arrows on the divider move it, never the photo
  await page.getByTestId("lightbox-canvas-divider").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/^1 \/ 2/)).toBeVisible();
});

test("the men on the photo have a row in People; + acts on … starts the sentence with him (2026-12-16)", async ({ page }) => {
  await openEditor(page);
  const row = page.getByTestId("description-man-1");
  await expect(row).toBeVisible({ timeout: 20_000 });
  await row.getByRole("button", { name: /acts on/ }).click();
  const chain = page.getByTestId("description-new-sentence");
  await expect(chain).toBeVisible();
  // who is M1 already — the next step offers his ports (with what)
  await expect(chain.getByRole("button", { name: /^Penis/ })).toBeVisible();
});

test("moves the photo to another Szene from the panel (2026-12-16)", async ({ page }) => {
  await openEditor(page);
  const state = page.getByTestId("description-state");
  const chip = state.getByRole("button", { name: /The photo's Szene/ });
  await expect(chip).toBeVisible({ timeout: 20_000 });
  const before = (await chip.innerText()).match(/Szene (\d+)/)?.[1];
  await chip.click();
  await page.getByRole("option", { name: /a new Szene/ }).or(page.getByRole("button", { name: /a new Szene/ })).first().click();
  await expect(chip).not.toContainText(`Szene ${before} `, { timeout: 20_000 });
  const after = (await chip.innerText()).match(/Szene (\d+)/)?.[1];
  expect(Number(after)).toBeGreaterThan(Number(before));
});

test("a group of nameless men: men × 5 come on her face — one sentence, one block, saved as five (2026-12-16)", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 950 });
  const search = await openEditor(page);
  await search.pressSequentially("men 5 ejaculates dora face");
  await search.press("Enter");
  await expect(page.getByTestId("description-sentence").filter({ hasText: "men ×5" }).first()).toBeVisible({ timeout: 20_000 });
  const toggle = page.getByTestId("description-canvas-toggle");
  if ((await toggle.getAttribute("aria-pressed")) !== "true") await toggle.click();
  await expect(page.getByTestId("description-canvas").getByTestId("graph-person-men:5")).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press("Control+s");
  await expect.poll(async () => (await db.query(`SELECT count(*)::int n FROM "DescriptionSentence" s JOIN "PhotoDescription" d ON d.id = s."descriptionId" WHERE d."sessionId" = $1 AND s."fromMenCount" = 5`, [SESSION])).rows[0].n, { timeout: 20_000 }).toBe(1);
});
