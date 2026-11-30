import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Intensity ladders (2026-12-01): families of acts with a colour; the board's
// legend lights one up and dims the others, cards show their actlets as chips,
// the act's panel puts it on a ladder, the Ladders section adds one.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const LADDER = { id: `e2e-ladder-${RUN}`, name: `Test ladder ${RUN}` };
const ACT = { id: `e2e-act-lad-${RUN}`, name: `Test laddered ${RUN}` };
const OTHER = { id: `e2e-act-lao-${RUN}`, name: `Test unladdered ${RUN}` };
const ACTLET = { id: `e2e-actlet-lad-${RUN}`, name: `Chip ${RUN}` };

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "IntensityLadder" (id, name, color, "sortOrder") VALUES ($1, $2, 'teal', 99)`, [LADDER.id, LADDER.name]);
  await db.query(`INSERT INTO "IntensityAct" (id, "scenarioId", name, level, "ladderId") VALUES ($1, 'dsit-solo', $2, 2, $3), ($4, 'dsit-solo', $5, 2, NULL)`, [
    ACT.id,
    ACT.name,
    LADDER.id,
    OTHER.id,
    OTHER.name,
  ]);
  await db.query(`INSERT INTO "IntensityActlet" (id, "actId", name, points) VALUES ($1, $2, $3, 0.5)`, [ACTLET.id, ACT.id, ACTLET.name]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "IntensityAct" WHERE id IN ($1, $2)`, [ACT.id, OTHER.id]);
  await db.query(`DELETE FROM "IntensityLadder" WHERE id = $1 OR name LIKE $2`, [LADDER.id, `%${RUN}%`]);
  await db.end();
});

test("the legend lights a ladder up, cards carry their actlets, the panel and the section edit ladders", async ({ page }) => {
  await page.goto("/settings/catalogs/intensity");
  const card = page.locator(`[data-act-id="${ACT.id}"]`);
  const other = page.locator(`[data-act-id="${OTHER.id}"]`);
  await expect(card).toHaveAttribute("aria-label", new RegExp(`ladder ${LADDER.name}`));
  await expect(card.getByTestId("act-actlet-chips")).toContainText(`${ACTLET.name} +0.5`);

  const legend = page.getByTestId("intensity-ladder-legend");
  await legend.getByRole("button", { name: LADDER.name }).click();
  await expect(legend.getByRole("button", { name: LADDER.name })).toHaveAttribute("aria-pressed", "true");
  await expect(other).toHaveClass(/opacity-25/);
  await expect(card).not.toHaveClass(/opacity-25/);
  await legend.getByRole("button", { name: "All" }).click();
  await expect(other).not.toHaveClass(/opacity-25/);

  // The act's panel takes it off its ladder
  await card.click();
  await page.getByLabel(`Ladder of ${ACT.name}`).selectOption("");
  await expect.poll(async () => (await db.query(`SELECT "ladderId" FROM "IntensityAct" WHERE id = $1`, [ACT.id])).rows[0]?.ladderId).toBeNull();

  // The section adds a ladder
  const add = page.getByTestId("intensity-ladders").getByRole("textbox", { name: "Add a ladder" });
  await add.fill(`Second ${RUN}`);
  await add.press("Enter");
  await expect(page.getByTestId("intensity-ladders").getByText(`Second ${RUN}`)).toBeVisible();
});
