import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// The Tags page (2026-12-31): master-detail — tag areas › sections left (the Composer's structure), the section's groups
// as picture tiles right; unused folded, "By count", the search jumps and rings a tile, "Edit" shows the managing rows,
// right-click a tile opens its ⋯ menu. The same areas head Settings › Tags (palette and facet panel: open question); a section can stay out
// of the Composer. Own area, sections, groups, tags and projects (removed afterwards).

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const R = `zt${RUN}`;
const id = (s: string) => `ce2etagarea${RUN}${s.replace(/-/g, "")}`;
const AREA = `E2E area ${RUN}`;

test.describe.configure({ mode: "serial", timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO composer_path (id, name, "sortOrder") VALUES ($1, $2, -1000)`, [id("area"), AREA]);
  await db.query(`INSERT INTO composer_section (id, "pathId", name, "sortOrder", "inComposer") VALUES ($1, $2, 'Hidden one', 0, false), ($3, $2, 'Asked one', 1, true)`, [
    id("s-a"),
    id("area"),
    id("s-b"),
  ]);
  await db.query(`INSERT INTO tag_group (id, name, slug, "sortOrder") VALUES ($1, $2, $1, -3000), ($3, $4, $3, -2999)`, [id("g-a"), `E2E group a ${RUN}`, id("g-b"), `E2E group b ${RUN}`]);
  await db.query(`INSERT INTO composer_section_group ("sectionId", "groupId", "sortOrder") VALUES ($1, $2, 0), ($3, $4, 0)`, [id("s-a"), id("g-a"), id("s-b"), id("g-b")]);
  const tags: [string, string, string, string | null, number][] = [
    ["t-child", `${R}child`, "g-a", "t-other", 0], // its parent lives in group b — the tree cannot show it
    ["t-used", `${R}used`, "g-a", null, 1],
    ["t-idle", `${R}idle`, "g-a", null, 2],
    ["t-other", `${R}other`, "g-b", null, 0],
  ];
  // parents first (t-other before t-child)
  tags.sort((a, b) => (a[3] ? 1 : 0) - (b[3] ? 1 : 0));
  for (const [t, name, g, parent, order] of tags) {
    await db.query(`INSERT INTO tag_definition (id, "groupId", name, slug, "parentId", "sortOrder", description) VALUES ($1, $2, $3, $3, $4, $5, $6)`, [
      id(t),
      id(g),
      name,
      parent ? id(parent) : null,
      order,
      t === "t-used" ? "a tag carried twice" : null,
    ]);
  }
  for (const p of ["p1", "p2"]) await db.query(`INSERT INTO "Project" (id, name, "updatedAt") VALUES ($1, $1, now())`, [id(p)]);
  // used ×2, child ×1, other ×1 — by count "used" comes before "child" (catalogue order: child first)
  for (const [p, t] of [["p1", "t-used"], ["p2", "t-used"], ["p1", "t-child"], ["p1", "t-other"]])
    await db.query(`INSERT INTO project_tag ("projectId", "tagDefinitionId", source) VALUES ($1, $2, 'MANUAL')`, [id(p), id(t)]);
});

test.afterAll(async () => {
  const gids = [id("g-a"), id("g-b")];
  await db.query(`DELETE FROM project_tag WHERE "projectId" = ANY($1)`, [[id("p1"), id("p2")]]);
  await db.query(`DELETE FROM "Project" WHERE id = ANY($1)`, [[id("p1"), id("p2")]]);
  await db.query(`DELETE FROM composer_section_group WHERE "groupId" = ANY($1)`, [gids]);
  await db.query(`DELETE FROM composer_section WHERE "pathId" = $1`, [id("area")]);
  await db.query(`DELETE FROM composer_path WHERE id = $1`, [id("area")]);
  await db.query(`DELETE FROM tag_alias WHERE "tagDefinitionId" IN (SELECT id FROM tag_definition WHERE "groupId" = ANY($1))`, [gids]);
  await db.query(`DELETE FROM tag_extra_parent WHERE "tagId" IN (SELECT id FROM tag_definition WHERE "groupId" = ANY($1))`, [gids]);
  await db.query(`DELETE FROM tag_definition WHERE "groupId" = ANY($1)`, [gids]);
  await db.query(`DELETE FROM tag_group WHERE id = ANY($1)`, [gids]);
  await db.end();
});

test("areas › sections, tiles, unused folded, by count, search, edit rows, right-click menu", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto("/tags");
  const nav = page.getByTestId("tag-area-nav");
  await expect(nav.getByTestId(`tag-area-${id("area")}`)).toContainText(AREA);
  await nav.getByTestId(`tag-section-${id("s-a")}`).click();
  await expect(page.getByTestId("tag-browser-title")).toContainText("Hidden one");

  // used tiles shown (with count and description), the unused one folded
  const used = page.getByTestId(`tag-tile-${id("t-used")}`);
  await expect(used).toContainText(`${R}used`);
  await expect(used).toContainText("2");
  await expect(used).toContainText("a tag carried twice");
  await expect(page.getByTestId(`tag-tile-${id("t-idle")}`)).toHaveCount(0);
  await page.getByTestId(`tag-group-unused-${id("g-a")}`).click();
  await expect(page.getByTestId(`tag-tile-${id("t-idle")}`)).toBeVisible();

  // catalogue order: child before used; by count: used (2) before child (1)
  const order = async () =>
    (await page.getByTestId(`tag-group-${id("g-a")}`).locator("[data-testid^=tag-tile-]:not([data-testid^=tag-tile-parents-])").evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")))).filter(
      (x) => x !== `tag-tile-${id("t-idle")}`,
    );
  expect(await order()).toEqual([`tag-tile-${id("t-child")}`, `tag-tile-${id("t-used")}`]);
  await page.getByTestId("tag-browser-by-count").click();
  expect(await order()).toEqual([`tag-tile-${id("t-used")}`, `tag-tile-${id("t-child")}`]);

  // the search jumps to another section and rings the tile
  await nav.getByTestId("tag-area-search").fill(`${R}oth`);
  await nav.getByTestId(`tag-area-hit-${id("t-other")}`).click();
  await expect(page.getByTestId("tag-browser-title")).toContainText("Asked one");
  await expect(page.getByTestId(`tag-tile-${id("t-other")}`)).toHaveAttribute("data-highlight", "1");

  // right-click opens the ⋯ menu
  await page.getByTestId(`tag-tile-${id("t-other")}`).click({ button: "right" });
  await expect(page.getByRole("menuitem", { name: /Rename/ })).toBeVisible();
  await page.keyboard.press("Escape");

  // Edit: the managing rows (ticks), Done: back to tiles
  await page.getByTestId("tag-browser-edit").click();
  await expect(page.getByRole("checkbox", { name: `Select ${R}other` })).toBeVisible();
  await page.getByTestId("tag-browser-edit").click();
  await expect(page.getByTestId(`tag-tile-${id("t-other")}`)).toBeVisible();
});

test("the same areas head Settings › Tags; Settings › Tag areas switches the Composer", async ({ page }) => {
  await page.goto("/settings/catalogs/tags");
  await expect(page.getByTestId("tag-groups-area").filter({ hasText: AREA })).toBeVisible();

  await page.goto("/settings/catalogs/composer");
  await expect(page.getByRole("heading", { name: "Tag areas" })).toBeVisible();
});

test("relations: a parent the tree cannot show is a chip; the inspector adds and removes what a tag implies", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto("/tags");
  await page.getByTestId(`tag-section-${id("s-a")}`).click();
  if ((await page.getByTestId("tag-browser-edit").getAttribute("aria-pressed")) !== "true") await page.getByTestId("tag-browser-edit").click();
  // the chip: child's parent lives in group b
  await expect(page.getByTestId(`tag-parent-chip-${id("t-child")}-${id("t-other")}`)).toContainText(`${R}other`);
  await expect(page.getByRole("button", { name: /Several parents/ })).toContainText("1");

  // the row opens the inspector: kind of = other; add "idle" as implied, then remove it
  await page.locator("li", { hasText: `${R}child` }).first().click({ position: { x: 260, y: 8 } });
  const panel = page.getByTestId("tag-relations");
  await expect(panel.getByTestId("tag-relations-parent")).toContainText(`${R}other`);
  await panel.getByTestId("tag-relations-add-implies").fill(`${R}idle`);
  await panel.getByTestId(`tag-relations-add-implies-hit-${id("t-idle")}`).click();
  await expect(panel.getByTestId(`tag-relations-implies-${id("t-idle")}`)).toBeVisible();
  const extra = async () => (await db.query(`SELECT "parentId" FROM tag_extra_parent WHERE "tagId" = $1`, [id("t-child")])).rows.map((r) => r.parentId);
  expect(await extra()).toEqual([id("t-idle")]);
  // "idle" lists it as implied by
  await page.getByTestId(`tag-parent-chip-${id("t-child")}-${id("t-idle")}`).click();
  await expect(panel.getByTestId("tag-relations-children")).toContainText(`${R}child`);
  await panel.getByTestId("tag-relations-children").getByRole("button", { name: new RegExp(`${R}child`) }).click();
  await panel.getByRole("button", { name: `No longer implies ${R}idle` }).click();
  await expect(panel.getByTestId(`tag-relations-implies-${id("t-idle")}`)).toHaveCount(0);
  expect(await extra()).toEqual([]);
});

test("the relations are reachable: ⋯ › Relations… on a tile, R on a row, Edit details on the tag's page", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto("/tags");
  await page.getByTestId(`tag-section-${id("s-a")}`).click();
  if ((await page.getByTestId("tag-browser-edit").getAttribute("aria-pressed")) === "true") await page.getByTestId("tag-browser-edit").click();

  // a tile's menu switches to Edit with that tag's relations open
  await page.getByTestId(`tag-tile-${id("t-child")}`).click({ button: "right" });
  await page.getByRole("menuitem", { name: /Relations/ }).click();
  await expect(page.getByTestId("tag-browser-edit")).toHaveAttribute("aria-pressed", "true");
  const panel = page.getByTestId("tag-relations");
  await expect(panel).toHaveAttribute("aria-label", `Relations of ${R}child`);
  await expect(panel.getByTestId("tag-relations-parent")).toContainText(`${R}other`);

  // R on a focused row opens that row's relations
  await page.locator("li", { hasText: `${R}used` }).first().focus();
  await page.keyboard.press("r");
  await expect(panel).toHaveAttribute("aria-label", `Relations of ${R}used`);

  // the tag's own page: Edit details shows Kind of · Implies · Implied by
  await page.goto(`/tags/${id("t-other")}?edit=1`);
  const embedded = page.getByTestId("tag-relations");
  await expect(embedded.getByTestId("tag-relations-children")).toContainText(`${R}child`);
  await embedded.getByTestId("tag-relations-add-implies").fill(`${R}idle`);
  await embedded.getByTestId(`tag-relations-add-implies-hit-${id("t-idle")}`).click();
  await expect(embedded.getByTestId(`tag-relations-implies-${id("t-idle")}`)).toBeVisible();
  await expect
    .poll(async () => (await db.query(`SELECT "parentId" FROM tag_extra_parent WHERE "tagId" = $1`, [id("t-other")])).rows.map((r) => r.parentId))
    .toEqual([id("t-idle")]);
  await embedded.getByRole("button", { name: `No longer implies ${R}idle` }).click();
  await expect(embedded.getByTestId(`tag-relations-implies-${id("t-idle")}`)).toHaveCount(0);
});

test("deleting a tag says which relations bridge over it", async ({ page }) => {
  // "used" implies "child", and child is a kind of "other": deleting child leaves used implying other directly
  await db.query(`INSERT INTO tag_extra_parent ("tagId", "parentId") VALUES ($1, $2)`, [id("t-used"), id("t-child")]);
  try {
    await page.goto(`/tags/${id("t-child")}?edit=1`);
    await page.getByRole("button", { name: /Delete…/ }).click();
    const bridges = page.getByTestId("tag-delete-bridges");
    await expect(bridges).toContainText(`${R}used now implies ${R}other directly`);
    await page.getByRole("button", { name: "Cancel" }).click();
  } finally {
    await db.query(`DELETE FROM tag_extra_parent WHERE "tagId" = $1`, [id("t-used")]);
  }
});
