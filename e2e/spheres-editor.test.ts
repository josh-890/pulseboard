import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// The spheres catalogue editor (ADR-0036 round 6, S4a) on its own strand in the DEV DB: a value saves and the toast
// names the act that moved; a step in use is deleted by moving its act to another step. The page is opened in the
// model the dev DB is on (the editor sits in the fold in the acts model).

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const STRAND = `e2e-strand-se-${RUN}`;
const S1 = `${STRAND}-1`, S2 = `${STRAND}-2`;
const PERSON = `e2e-person-se-${RUN}`, SESSION = `e2e-session-se-${RUN}`, C = `${SESSION}-c`, ACT = `${SESSION}-act`;

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "IntensityStrand" (id, sphere, name, kind, "sortOrder") VALUES ($1, 'DISPLAY', $2, 'STEPS', 999)`, [STRAND, `Se strand ${RUN}`]);
  await db.query(`INSERT INTO "IntensityStep" (id, "strandId", code, name, "sortOrder", "valueSelf") VALUES ($1, $3, 'Y1', 'Low ${RUN}', 0, 1), ($2, $3, 'Y2', 'High ${RUN}', 1, 2)`, [S1, S2, STRAND]);
  await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [PERSON, `E2E-SE-${RUN}`.toUpperCase()]);
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Se session ${RUN}`]);
  await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [C, SESSION, PERSON]);
  await db.query(`INSERT INTO "PhotoAct" (id, "sessionId", "strandId", "stepId", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [ACT, SESSION, STRAND, S1]);
  await db.query(`INSERT INTO "PhotoActParticipant" ("photoActId", "contributionId", role, value) VALUES ($1, $2, 'SELF', 1)`, [ACT, C]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "PhotoAct" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "IntensityStrand" WHERE id = $1`, [STRAND]);
  await db.query(`DELETE FROM "SessionContribution" WHERE id = $1`, [C]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  await db.query(`DELETE FROM "Person" WHERE id = $1`, [PERSON]);
  await db.end();
});

const actState = async () =>
  (await db.query<{ step: string; value: number }>(`SELECT pa."stepId" step, p.value FROM "PhotoAct" pa JOIN "PhotoActParticipant" p ON p."photoActId" = pa.id WHERE pa.id = $1`, [ACT])).rows[0];

test("edits a step value and deletes a step in use by moving its act", async ({ page }) => {
  await page.goto(`/settings/catalogs/intensity?part=${STRAND}&tab=steps`);
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
  const editor = page.getByTestId("spheres-editor").filter({ has: page.getByRole("tab", { name: "Steps" }) }).first();
  await expect(editor.getByTestId("step-Y1")).toBeVisible({ timeout: 20_000 });

  // the strand on the scale: a point opens its step (2026-12-08)
  await expect(editor.getByTestId("strand-scale")).toBeVisible();
  await editor.getByTestId("strand-scale").getByRole("button", { name: /^Y1 / }).click();
  // Y1 Self 1 → 1.5: saved, recomputed, the toast names it
  const self = editor.getByLabel("Self of Y1");
  await self.fill("1.5");
  await self.press("Enter");
  await expect.poll(actState).toEqual({ step: S1, value: 1.5 });
  await expect(page.getByText(/1→1\.5: 1/)).toBeVisible();

  // Delete Y1: used by the act → move it to Y2
  await editor.getByRole("button", { name: "Delete Y1" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/Used in 1 act/)).toBeVisible();
  await dialog.getByRole("button", { name: "Move & delete" }).click();
  await expect.poll(actState).toEqual({ step: S2, value: 2 });
  await expect(editor.getByTestId("step-Y1")).toHaveCount(0);
});

test("adds a modifier with an option and sets its points", async ({ page }) => {
  await page.goto(`/settings/catalogs/intensity?part=${STRAND}&tab=modifiers`);
  const editor = page.getByTestId("spheres-editor").first();
  await editor.getByLabel("New modifier name").fill("Grip");
  await editor.getByRole("button", { name: "Modifier", exact: true }).click();
  const card = editor.getByTestId("modifier-Grip");
  await expect(card).toBeVisible();
  await card.getByLabel("New option of Grip").fill("Hard");
  await card.getByRole("button", { name: "Option", exact: true }).click();
  const points = card.getByLabel("Points of Hard");
  await expect(points).toBeVisible();
  await points.fill("1.5");
  await points.press("Enter");
  await expect.poll(async () => (await db.query(
    `SELECT o.points FROM "IntensityModifierOption" o JOIN "IntensityModifier" m ON m.id = o."modifierId" WHERE m."strandId" = $1 AND o.name = 'Hard'`, [STRAND],
  )).rows[0]?.points).toBe(1.5);

  // By role behind ✎: the giver counts differently — the closed card shows it in its line
  await card.getByRole("button", { name: /^Roles of Hard/ }).click();
  const giver = page.getByLabel("Giver of Hard");
  await giver.fill("0.5");
  await giver.press("Enter");
  await expect.poll(async () => (await db.query(
    `SELECT o."pointsGiver" FROM "IntensityModifierOption" o JOIN "IntensityModifier" m ON m.id = o."modifierId" WHERE m."strandId" = $1 AND o.name = 'Hard'`, [STRAND],
  )).rows[0]?.pointsGiver).toBe(0.5);
  await page.keyboard.press("Escape");
  await card.getByRole("button", { name: /^Grip/ }).click();
  await expect(card.getByText("(giver +0.5)")).toBeVisible();

  // where and when (2026-12-08): on Y2 only, and only with a man
  await card.getByRole("button", { name: /^Grip/ }).click();
  await card.getByRole("button", { name: "Settings of Grip" }).click();
  await card.getByRole("group", { name: "Steps Grip applies on" }).getByRole("button", { name: "Y2" }).click();
  await card.getByLabel("Add a condition to Grip").selectOption("man");
  const mod = async () => (await db.query(`SELECT "stepIds", conditions FROM "IntensityModifier" WHERE "strandId" = $1 AND name = 'Grip'`, [STRAND])).rows[0];
  await expect.poll(async () => (await mod())?.stepIds).toEqual([S2]);
  await expect.poll(async () => (await mod())?.conditions).toEqual([{ kind: "man" }]);
  await expect(card.getByText("only Y2")).toBeVisible();
  await expect(card.getByText("with a man").first()).toBeVisible();
});

test("records a preset in the card and edits the matrix", async ({ page }) => {
  await page.goto(`/settings/catalogs/intensity?part=${STRAND}&tab=presets`);
  const editor = page.getByTestId("spheres-editor").first();
  await editor.getByRole("button", { name: "Preset", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("preset-card")).toBeVisible();
  await dialog.getByLabel("Preset name").fill(`Se preset ${RUN}`);
  await dialog.getByLabel("Preset aliases").fill("first alias, second");
  await dialog.getByLabel("Limit Others ≤").selectOption("0");
  await expect(dialog.getByTestId("fit-1-1")).toHaveAttribute("data-fits", "false");
  await expect(dialog.getByTestId("fit-1-0")).toHaveAttribute("data-fits", "true");
  await dialog.getByRole("button", { name: "Save as preset" }).click();
  await expect.poll(async () => (await db.query(`SELECT aliases, "maxOthers" FROM "IntensityPreset" WHERE "strandId" = $1`, [STRAND])).rows[0]).toEqual({ aliases: ["first alias", "second"], maxOthers: 0 });
  await expect(editor.getByTestId(`preset-Se preset ${RUN}`)).toBeVisible();

  // Matrix: switch it on, Emphasised × L = 1
  await editor.getByRole("tab", { name: "Matrix" }).click();
  await editor.getByLabel("Exposure and Details on this strand").click();
  const cell = editor.getByLabel("Emphasised × L");
  await expect(cell).toBeVisible();
  await cell.fill("1");
  await cell.press("Enter");
  await expect.poll(async () => (await db.query(`SELECT matrix FROM "IntensityStrand" WHERE id = $1`, [STRAND])).rows[0]?.matrix?.[2]?.[4]).toBe(1);

  // The default pair (2026-12-08): Emphasised × L — the act that names no pair moves onto that cell (2 → 3)
  const def = editor.getByTestId("matrix-default");
  await def.getByLabel("Default Exposure").selectOption({ label: "Emphasised" });
  await expect.poll(async () => (await db.query(`SELECT "defaultExposure" e FROM "IntensityStrand" WHERE id = $1`, [STRAND])).rows[0]?.e).toBe(2);
  await def.getByLabel("Default Details").selectOption({ label: "L" });
  await expect.poll(async () => (await db.query(`SELECT "defaultDetails" d FROM "IntensityStrand" WHERE id = $1`, [STRAND])).rows[0]?.d).toBe(4);
  await expect.poll(async () => (await actState())?.value).toBe(3);
  await expect(editor.locator("[data-default]")).toHaveCount(1);
  await expect(def).toContainText("= 1 points");
});

test("imports a changed export with a preview", async ({ page, request }) => {
  const file = await (await request.get("/api/intensity-spheres/export")).json();
  const mine = file.strands.find((s: { name: string }) => s.name === `Se strand ${RUN}`);
  mine.hint = `Imported ${RUN}`;
  await page.goto(`/settings/catalogs/intensity?part=${STRAND}&tab=roles`);
  const editor = page.getByTestId("spheres-editor").first();
  await editor.getByLabel("Spheres catalogue file").setInputFiles({ name: "spheres.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("spheres-import-changes")).toContainText(`hint`);
  await expect(dialog.getByText(/^1 change,/)).toBeVisible();
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect.poll(async () => (await db.query(`SELECT hint FROM "IntensityStrand" WHERE id = $1`, [STRAND])).rows[0]?.hint).toBe(`Imported ${RUN}`);
});
