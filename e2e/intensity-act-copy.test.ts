import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Copy to column (2026-12-05): an act's panel copies it into another column —
// structure only; into Partner the side and Woman / Man groups come along at ±0.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const ACT = { id: `e2e-act-cp-${RUN}`, name: `Cpstate ${RUN}` };

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "IntensityAct" (id, "scenarioId", name, level, description) VALUES ($1, 'dsit-solo', $2, 7, 'a state')`, [ACT.id, ACT.name]);
  await db.query(`INSERT INTO "IntensityActlet" (id, "actId", name, points) VALUES ($1, $2, 'Wrecked', 1)`, [`${ACT.id}-w`, ACT.id]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "IntensityAct" WHERE name = $1`, [ACT.name]);
  await db.end();
});

test("an act's panel copies it to Partner — with its actlets, plus side and Woman / Man", async ({ page }) => {
  await page.goto("/settings/catalogs/intensity");
  await page.locator(`[data-act-id="${ACT.id}"]`).click();
  await page.getByRole("button", { name: "Copy to column…" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("combobox", { name: "Target column" }).selectOption("dsit-gg");
  await expect(dialog.getByTestId("act-copy-partner-note")).toBeVisible();
  await dialog.getByRole("button", { name: "Copy" }).click();
  await expect
    .poll(async () =>
      (
        await db.query<{ n: string }>(
          `SELECT x.name AS n FROM "IntensityActlet" x JOIN "IntensityAct" a ON a.id = x."actId" WHERE a.name = $1 AND a."scenarioId" = 'dsit-gg' ORDER BY x.name`,
          [ACT.name],
        )
      ).rows.map((r) => r.n),
    )
    .toEqual(["giving", "Man", "receiving", "Woman", "Wrecked"]);
  const level = await db.query<{ level: number; description: string }>(`SELECT level, description FROM "IntensityAct" WHERE name = $1 AND "scenarioId" = 'dsit-gg'`, [ACT.name]);
  expect(level.rows[0]).toEqual({ level: 7, description: "a state" });
});
