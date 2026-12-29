import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Tag palette (2026-12-29): typing gives one flat list ranked by name — prefix before word start before contained,
// whatever the catalogue order of the groups — the group name alone finds nothing, the best hit is preselected and
// Enter sets it; a typo comes as "Similar"; the empty box shows "On this project" and "Recent"; "+ Create" opens the
// group step with the prefix's group suggested first, Enter creates the tag there and sets it.
// Own groups, tags and two projects (removed afterwards).

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const R = `zq${RUN}`; // a token no real tag carries
// cuid-shaped ids — the create action validates the group id
const id = (s: string) => `ce2etagrank${RUN}${s.replace(/-/g, "")}`;

test.describe.configure({ mode: "serial", timeout: 90_000 });

const tagIdsOn = async (project: string) =>
  (await db.query<{ name: string }>(`SELECT t.name FROM project_tag pt JOIN tag_definition t ON t.id = pt."tagDefinitionId" WHERE pt."projectId" = $1 ORDER BY 1`, [id(project)])).rows.map((r) => r.name);

test.beforeAll(async () => {
  await db.connect();
  // catalogue order is the reverse of the ranking: the group of the contained hit comes first
  const groups: [string, string, number][] = [
    ["g-contained", `E2E ${R} first`, -3000],
    ["g-word", `E2E word ${RUN}`, -2999],
    ["g-prefix", `E2E prefix ${RUN}`, -2998],
    ["g-pre", `E2E pre ${RUN}`, -2997],
  ];
  for (const [g, name, order] of groups) {
    await db.query(`INSERT INTO tag_group (id, name, slug, "sortOrder") VALUES ($1, $2, $1, $3)`, [id(g), name, order]);
  }
  const tags: [string, string, string][] = [
    ["t-contained", `x${R}mid`, "g-contained"],
    ["t-plain", `plain-${RUN}`, "g-contained"], // its group's name carries R — must not be found by it
    ["t-word", `theme-${R}scenic`, "g-word"],
    ["t-prefix", `${R}lake`, "g-prefix"],
    ["t-pre-a", `${R}pre-a`, "g-pre"],
    ["t-pre-b", `${R}pre-b`, "g-pre"],
  ];
  for (const [t, name, g] of tags) {
    await db.query(`INSERT INTO tag_definition (id, "groupId", name, slug) VALUES ($1, $2, $3, $3)`, [id(t), id(g), name]);
  }
  for (const p of ["p1", "p2"]) {
    await db.query(`INSERT INTO "Project" (id, name, "updatedAt") VALUES ($1, $1, now())`, [id(p)]);
  }
  // p2 got theme-…scenic by hand a moment ago → "Recent" on p1
  await db.query(`INSERT INTO project_tag ("projectId", "tagDefinitionId", source) VALUES ($1, $2, 'MANUAL')`, [id("p2"), id("t-word")]);
});

test.afterAll(async () => {
  const gids = ["g-contained", "g-word", "g-prefix", "g-pre"].map(id);
  await db.query(`DELETE FROM project_tag WHERE "projectId" = ANY($1)`, [[id("p1"), id("p2")]]);
  await db.query(`DELETE FROM "Project" WHERE id = ANY($1)`, [[id("p1"), id("p2")]]);
  await db.query(`DELETE FROM tag_alias WHERE "tagDefinitionId" IN (SELECT id FROM tag_definition WHERE "groupId" = ANY($1))`, [gids]);
  await db.query(`DELETE FROM tag_definition WHERE "groupId" = ANY($1)`, [gids]);
  await db.query(`DELETE FROM tag_group WHERE id = ANY($1)`, [gids]);
  await db.end();
});

test("ranked flat list, Enter sets the best hit, Similar, On this / Recent, create in the suggested group", async ({ page }) => {
  await page.goto(`/projects/${id("p1")}`);
  await page.getByRole("button", { name: "Add tag" }).click();
  const input = page.getByPlaceholder(/type to find or create/);
  await expect(input).toBeVisible();

  // the empty box: Recent holds the tag set on p2
  await expect(page.getByTestId("tag-palette-recent").getByTestId(`tag-palette-item-theme-${R}scenic`)).toBeVisible();

  // typing: prefix · word start · contained — against the catalogue order; the group's name finds nothing
  await input.fill(R);
  const matches = page.getByTestId("tag-palette-matches");
  await expect(matches.locator("[cmdk-item]")).toHaveCount(5);
  const order = await matches.locator("[cmdk-item]").evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
  expect(order.slice(0, 3)).toEqual([`tag-palette-item-${R}lake`, `tag-palette-item-${R}pre-a`, `tag-palette-item-${R}pre-b`]);
  expect(order.slice(3)).toEqual([`tag-palette-item-theme-${R}scenic`, `tag-palette-item-x${R}mid`]);
  await expect(page.getByTestId(`tag-palette-item-plain-${RUN}`)).toHaveCount(0);
  // the typed letters are marked, the group named on the row, the best hit preselected
  await expect(matches.getByTestId(`tag-palette-item-theme-${R}scenic`).locator("mark")).toHaveText(R);
  await expect(matches.getByTestId(`tag-palette-item-${R}lake`)).toContainText(`E2E prefix ${RUN} ›`);
  await expect(matches.getByTestId(`tag-palette-item-${R}lake`)).toHaveAttribute("aria-selected", "true");

  // Enter sets it; the box empties and the tag shows under "On this project"
  await input.press("Enter");
  await expect.poll(() => tagIdsOn("p1")).toEqual([`${R}lake`]);
  await expect(input).toHaveValue("");
  await expect(page.getByTestId("tag-palette-on-this").getByTestId(`tag-palette-item-${R}lake`)).toHaveAttribute("aria-checked", "true");

  // a typo: no match, the tag under "Similar"
  await input.fill(`${R}laek`);
  await expect(page.getByTestId("tag-palette-similar").getByTestId(`tag-palette-item-${R}lake`)).toBeVisible();
  await expect(page.getByTestId("tag-palette-matches")).toHaveCount(0);

  // create: the group step suggests the prefix's group first — Enter, Enter
  await input.fill(`${R}pre-new`);
  await expect(page.getByTestId("tag-palette-create")).toContainText(`E2E pre ${RUN}`);
  await page.getByTestId("tag-palette-create").click();
  await expect(page.getByTestId("tag-create-step")).toContainText(`${R}pre-new`);
  const first = page.getByTestId(`tag-create-group-E2E pre ${RUN}`);
  await expect(first).toHaveAttribute("aria-selected", "true");
  await expect(first).toContainText(`prefix ${R}pre-`);
  // Esc goes back to the search, not out of the dialog
  await page.keyboard.press("Escape");
  await expect(page.getByPlaceholder(/type to find or create/)).toBeVisible();
  await page.getByTestId("tag-palette-create").click();
  await page.getByPlaceholder("Type to filter the groups…").press("Enter");
  await expect
    .poll(async () => (await db.query(`SELECT "groupId" FROM tag_definition WHERE name = $1`, [`${R}pre-new`])).rows[0]?.groupId)
    .toBe(id("g-pre"));
  await expect.poll(() => tagIdsOn("p1")).toEqual([`${R}lake`, `${R}pre-new`]);
});
