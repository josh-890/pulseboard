import "dotenv/config";
import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";

// Intensity on a session (ADR-0036; photo first 2026-12-02): the panel beside
// the photos — each person's peak on top, the session's extras folded, and the
// chosen person's acts: note, own extras, Max; unticking offers Undo. Acts are
// rated from the photos (the picker) — here they stand ready in the fixture.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const SESSION = `e2e-session-si-${RUN}`;
const A = { id: `e2e-person-si-a-${RUN}`, icg: `E2E-SIA-${RUN}`.toUpperCase(), name: `Test Anna ${RUN}`, c: `${SESSION}-ca` };
const B = { id: `e2e-person-si-b-${RUN}`, icg: `E2E-SIB-${RUN}`.toUpperCase(), name: `Test Bea ${RUN}`, c: `${SESSION}-cb` };
const ACT1 = { id: `e2e-act-si1-${RUN}`, name: `Test act one ${RUN}` };
const ACT2 = { id: `e2e-act-si2-${RUN}`, name: `Test act two ${RUN}` };
const label = (p: typeof A) => `${p.name} (${p.icg})`;

test.beforeAll(async () => {
  await db.connect();
  for (const p of [A, B]) {
    await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [p.id, p.icg]);
    await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${p.id}-a`, p.id, p.name]);
  }
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Test session ${RUN}`]);
  for (const p of [A, B]) {
    await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [p.c, SESSION, p.id]);
  }
  await db.query(`INSERT INTO "IntensityAct" (id, "scenarioId", name, level) VALUES ($1, 'dsit-solo', $2, 3), ($3, 'dsit-solo', $4, 6)`, [
    ACT1.id,
    ACT1.name,
    ACT2.id,
    ACT2.name,
  ]);
});

test.beforeEach(async () => {
  await db.query(`DELETE FROM "ContributionAct" WHERE "contributionId" IN ($1, $2)`, [A.c, B.c]);
  await db.query(`DELETE FROM "ContributionExtra" WHERE "contributionId" IN ($1, $2)`, [A.c, B.c]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "IntensityAct" WHERE id IN ($1, $2)`, [ACT1.id, ACT2.id]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  for (const p of [A, B]) {
    await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [p.id]);
    await db.query(`DELETE FROM "Person" WHERE id = $1`, [p.id]);
  }
  await db.end();
});

async function extraName(id: string) {
  return (await db.query<{ name: string }>(`SELECT name FROM "IntensityExtra" WHERE id = $1`, [id])).rows[0]!.name;
}
const acts = async (c: string) =>
  (await db.query<{ name: string; notes: string | null }>(
    `SELECT a.name, ca.notes FROM "ContributionAct" ca JOIN "IntensityAct" a ON a.id = ca."actId" WHERE ca."contributionId" = $1 ORDER BY a.level`,
    [c],
  )).rows;
const extras = async (c: string) =>
  (await db.query<{ id: string }>(`SELECT "extraId" AS id FROM "ContributionExtra" WHERE "contributionId" = $1 ORDER BY 1`, [c])).rows.map((r) => r.id);

async function openPanel(page: Page) {
  await page.goto(`/sessions/${SESSION}`);
  const panel = page.getByRole("region", { name: "Intensity panel" });
  // Remembered open (cookie) or opened now — the toggle answers once the page is interactive
  await expect(async () => {
    if (!(await panel.isVisible())) await page.getByRole("button", { name: "Intensity", exact: true }).first().click();
    await expect(panel).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 15_000 });
  return panel;
}

const peak = (page: Page, p: typeof A) =>
  page.getByRole("region", { name: "Intensity panel" }).getByTestId("peak-row").filter({ hasText: p.name });
const chooseOnly = (page: Page, p: typeof A) => peak(page, p).getByRole("button", { name: new RegExp(`^${p.name} \\(`) }).click();
const tickAct = async (c: string, actId: string) =>
  db.query(`INSERT INTO "ContributionAct" (id, "contributionId", "actId") VALUES ($1, $2, $3)`, [`${c}-${actId}`, c, actId]);
async function unfoldExtras(page: Page) {
  const fold = page.getByRole("region", { name: "Intensity panel" }).getByRole("button", { name: /^Session extras/ });
  if ((await fold.getAttribute("aria-expanded")) !== "true") await fold.click();
}

test("her acts: note, session extras, own extras, Max — her peak follows, and it all comes back", async ({ page }) => {
  const [publicName, firstName, maxName] = [await extraName("dset-public"), await extraName("ix-first-time"), await extraName("ix-max")];
  await tickAct(A.c, ACT1.id);
  const panel = await openPanel(page);
  await chooseOnly(page, A);
  const hers = panel.getByTestId("her-acts");
  await expect(hers.getByRole("checkbox", { name: ACT1.name })).toBeChecked();
  await expect(peak(page, A).getByLabel("peak 3")).toBeVisible();
  // An act without a photo is flagged
  await expect(peak(page, A)).toContainText("no photo");

  await hers.getByRole("button", { name: `Add a note to ${ACT1.name}` }).click();
  await hers.getByRole("textbox", { name: `Note on ${ACT1.name}` }).fill("Test: hesitant at first");
  await hers.getByRole("textbox", { name: `Note on ${ACT1.name}` }).press("Enter");

  await unfoldExtras(page);
  await panel.getByRole("radiogroup", { name: new RegExp(`for ${A.name}`) }).getByRole("radio", { name: new RegExp(publicName) }).click();
  await panel.getByRole("button", { name: `${firstName} for ${label(A)}` }).click();
  await expect(peak(page, A).getByLabel("peak 6")).toBeVisible();

  // This act alone without a location, then Max
  await hers.getByRole("button", { name: `Extras of ${ACT1.name}` }).click();
  await hers.getByRole("radiogroup", { name: new RegExp(`for ${ACT1.name}`) }).getByRole("radio", { name: "—" }).click();
  await expect(peak(page, A).getByLabel("peak 4")).toBeVisible();
  await hers.getByRole("button", { name: `${maxName} for ${ACT1.name}` }).click();
  await expect(peak(page, A).getByLabel("peak 10")).toBeVisible();

  await expect.poll(async () => acts(A.c)).toEqual([{ name: ACT1.name, notes: "Test: hesitant at first" }]);
  await expect
    .poll(async () => (await db.query(`SELECT e.mode FROM "ContributionActExtra" e JOIN "ContributionAct" a ON a.id = e."contributionActId" WHERE a."contributionId" = $1 ORDER BY 1`, [A.c])).rows.map((r) => r.mode))
    .toEqual(["ADD", "DROP"]);
  const reopened = await openPanel(page);
  await expect(peak(page, A).getByLabel("peak 10")).toBeVisible();
  await expect(reopened.getByText("Test: hesitant at first")).toBeVisible();
});

test("several chosen (⇧): the session's extras apply to all of them", async ({ page }) => {
  const publicName = await extraName("dset-public");
  await openPanel(page);
  await chooseOnly(page, A);
  await peak(page, B).getByRole("button", { name: new RegExp(`^${B.name} \\(`) }).click({ modifiers: ["Shift"] });
  await unfoldExtras(page);
  await page.getByRole("region", { name: "Intensity panel" }).getByRole("radiogroup", { name: /for 2 people/ }).getByRole("radio", { name: new RegExp(publicName) }).click();
  await expect.poll(async () => extras(B.c)).toEqual(["dset-public"]);
  await expect.poll(async () => extras(A.c)).toEqual(["dset-public"]);
});

test("unticking an act with a note offers Undo", async ({ page }) => {
  await tickAct(A.c, ACT1.id);
  await db.query(`UPDATE "ContributionAct" SET notes = 'Test: keep me' WHERE "contributionId" = $1`, [A.c]);
  const panel = await openPanel(page);
  await chooseOnly(page, A);
  await panel.getByTestId("her-acts").getByRole("checkbox", { name: ACT1.name }).click(); // the row goes with it
  await expect.poll(async () => acts(A.c)).toEqual([]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => acts(A.c)).toEqual([{ name: ACT1.name, notes: "Test: keep me" }]);
});

test("Max in a person's session extras makes them 10 without acts; the sidebar shows it with the panel closed", async ({ page }) => {
  const maxName = await extraName("ix-max");
  const panel = await openPanel(page);
  await chooseOnly(page, A);
  await unfoldExtras(page);
  await panel.getByRole("button", { name: `${maxName} for ${label(A)}` }).click();
  await expect.poll(async () => extras(A.c)).toEqual(["ix-max"]);
  await panel.getByRole("button", { name: "Close the intensity panel" }).click();
  await expect(page.getByRole("region", { name: "Intensity panel" })).toHaveCount(0);
  await expect(page.getByRole("listitem").filter({ hasText: label(A) })).toContainText("10");
});
