import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Objects (ADR-0036 amendment 2026-12-07) in the DEV DB, on own fixtures: an object is added in the catalogue and
// shows its load per opening; a diameter change moves the value of the act that uses it; in the card (the preset
// recorder of Penetration, nothing saved) the picker shows the groups and the chosen object raises the value.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const GROUP = `e2e-objgroup-${RUN}`;
const OBJ = `e2e-obj-${RUN}`;
const STRAND = `e2e-strand-ob-${RUN}`, STEP = `${STRAND}-1`;
const PERSON = `e2e-person-ob-${RUN}`, SESSION = `e2e-session-ob-${RUN}`, C = `${SESSION}-c`, ACT = `${SESSION}-act`;
const NEW = `E2E object ${RUN}`;
const MEDIA = `${SESSION}-m1`;

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "IntensityObjectGroup" (id, name, "sortOrder") VALUES ($1, $2, 999)`, [GROUP, `E2E group ${RUN}`]);
  await db.query(`INSERT INTO "IntensityObject" (id, name, kind, "groupId", "diameterCm", form, texture, weird) VALUES ($1, $2, 'TOY', $3, 4.0, 2, 2, 0)`, [OBJ, `E2E dildo ${RUN}`, GROUP]);
  // an Openings-like strand of its own that takes an object; the act: step 3 + a 4 cm object, vaginal (BI 4.6 → +0.5)
  await db.query(`INSERT INTO "IntensityStrand" (id, sphere, name, kind, "sortOrder", "objectPicker") VALUES ($1, 'USE', $2, 'STEPS', 999, true)`, [STRAND, `Ob strand ${RUN}`]);
  await db.query(`INSERT INTO "IntensityStep" (id, "strandId", code, name, "sortOrder", "valueSelf") VALUES ($1, $2, 'Q1', 'Q ${RUN}', 0, 3)`, [STEP, STRAND]);
  await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [PERSON, `E2E-OB-${RUN}`.toUpperCase()]);
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [SESSION, `Ob session ${RUN}`]);
  await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [C, SESSION, PERSON]);
  // a photo of the act — proposed as the object's example
  await db.query(
    `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", "fileRef", "updatedAt")
     VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 600, 900, 'e2e/none.jpg', now())`,
    [MEDIA, SESSION, `${MEDIA}.jpg`],
  );
  await db.query(`INSERT INTO "PhotoAct" (id, "sessionId", "mediaItemId", "strandId", "stepId", "objectId", "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, now())`, [ACT, SESSION, MEDIA, STRAND, STEP, OBJ]);
  await db.query(`INSERT INTO "PhotoActParticipant" ("photoActId", "contributionId", role, value) VALUES ($1, $2, 'SELF', 3.5)`, [ACT, C]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "PhotoAct" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "IntensityStrand" WHERE id = $1`, [STRAND]);
  await db.query(`DELETE FROM "SessionContribution" WHERE id = $1`, [C]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  await db.query(`DELETE FROM "Person" WHERE id = $1`, [PERSON]);
  await db.query(`DELETE FROM "IntensityObject" WHERE id = $1 OR name = $2`, [OBJ, NEW]);
  await db.query(`DELETE FROM "IntensityPreset" WHERE name = $1`, [`E2E strap-on ${RUN}`]);
  await db.query(`DELETE FROM "IntensityObjectGroup" WHERE name = $1`, [`E2E sub ${RUN}`]);
  await db.query(`DELETE FROM "IntensityObjectGroup" WHERE id = $1`, [GROUP]);
  await db.end();
});

const actValue = async () => (await db.query<{ value: number }>(`SELECT value FROM "PhotoActParticipant" WHERE "photoActId" = $1`, [ACT])).rows[0]?.value;

test("adds an object, shows its load per opening, and a diameter change moves the act", async ({ page }) => {
  await page.goto(`/settings/catalogs/intensity?part=objects`);
  const editor = page.getByTestId("spheres-editor").first();
  // groups start closed: open ours
  await editor.getByRole("button", { name: new RegExp(`^E2E group ${RUN}`) }).click();
  const row = editor.getByTestId(`object-E2E dildo ${RUN}`);
  await expect(row).toBeVisible({ timeout: 20_000 });
  // 4 cm, form 2, texture 2: vaginal BI 4.6 (+0.5), anal 5.6 (+1) — the points as pills, the BI on hover
  await expect(row.getByTestId("load-V")).toHaveText("V +0.5");
  await expect(row.getByTestId("load-V")).toHaveAttribute("title", /BI 4\.6/);
  await expect(row.getByTestId("load-A")).toHaveText("A +1");

  // a new object in the group — it opens at once
  await editor.getByLabel("New object name").fill(NEW);
  await editor.getByLabel("New object diameter in cm").fill("6");
  await editor.getByLabel("New object group").selectOption({ label: `E2E group ${RUN}` });
  await editor.getByRole("button", { name: "Object", exact: true }).click();
  await expect(editor.getByTestId(`object-${NEW}`).getByLabel(`Diameter of ${NEW} in cm`)).toBeVisible();

  // open the dildo (one at a time): it grows to 7.5 cm — vaginal BI 10, Extreme +2 → the act 3 + 2
  await row.getByRole("button", { name: new RegExp(`E2E dildo ${RUN}`) }).first().click();
  await expect(editor.getByTestId(`object-${NEW}`).getByLabel(`Diameter of ${NEW} in cm`)).toHaveCount(0);
  const d = row.getByLabel(`Diameter of E2E dildo ${RUN} in cm`);
  await d.fill("7.5");
  await d.press("Enter");
  await expect.poll(actValue).toBe(5);
  await expect(row.getByTestId("load-V")).toHaveText("V +2");

  // form as a grade button: 3 bulbs
  await row.getByRole("radiogroup", { name: "Form" }).getByRole("radio", { name: /^3 / }).click();
  await expect.poll(async () => (await db.query(`SELECT form FROM "IntensityObject" WHERE id = $1`, [OBJ])).rows[0]?.form).toBe(3);
});

test("takes a proposed photo as the object's example with a box around it, and removes it", async ({ page }) => {
  await page.goto(`/settings/catalogs/intensity?part=objects`);
  const editor = page.getByTestId("spheres-editor").first();
  await editor.getByRole("button", { name: new RegExp(`^E2E group ${RUN}`) }).click();
  const row = editor.getByTestId(`object-E2E dildo ${RUN}`);
  await row.getByRole("button", { name: new RegExp(`E2E dildo ${RUN}`) }).first().click();
  // the photo of the act that carries it is proposed
  await row.getByRole("button", { name: `Add an example of E2E dildo ${RUN}` }).click();
  await page.getByRole("button", { name: "Take as example" }).first().click();
  await expect(page.getByTestId("example-crop-save")).toBeDisabled();
  const area = (await page.getByTestId("example-crop-box").boundingBox())!;
  await page.mouse.move(area.x + area.width * 0.3, area.y + area.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width * 0.6, area.y + area.height * 0.6, { steps: 6 });
  await page.mouse.up();
  await page.getByTestId("example-crop-save").click();
  const examples = async () => (await db.query(`SELECT "mediaItemId", "cropW", "cropH" FROM "IntensityObjectExample" WHERE "objectId" = $1`, [OBJ])).rows;
  await expect.poll(async () => (await examples()).length).toBe(1);
  const [ex] = await examples();
  expect(ex.mediaItemId).toBe(MEDIA);
  // square: the crop is as wide as high in pixels (600 × 900 photo)
  expect(ex.cropW * 600).toBeCloseTo(ex.cropH * 900, 0);
  await expect(row.getByRole("button", { name: `Remove example 1 of E2E dildo ${RUN}` })).toBeAttached();
  await row.getByRole("button", { name: `Remove example 1 of E2E dildo ${RUN}` }).click({ force: true });
  await expect.poll(async () => (await examples()).length).toBe(0);
});

test("adds a subgroup under a group and moves an object into it", async ({ page }) => {
  await page.goto(`/settings/catalogs/intensity?part=objects`);
  const editor = page.getByTestId("spheres-editor").first();
  const group = editor.getByTestId(`object-group-E2E group ${RUN}`);
  await group.getByRole("button", { name: `Settings of group E2E group ${RUN}` }).click();
  await page.getByLabel(`New subgroup of E2E group ${RUN}`).fill(`E2E sub ${RUN}`);
  await page.getByRole("button", { name: "Subgroup", exact: true }).click();
  await expect.poll(async () => (await db.query(`SELECT "parentId" FROM "IntensityObjectGroup" WHERE name = $1`, [`E2E sub ${RUN}`])).rows[0]?.parentId).toBe(GROUP);
  await page.keyboard.press("Escape");
  // the group opened: its subgroup shows inside
  await expect(group.getByTestId(`object-group-E2E sub ${RUN}`)).toBeVisible();

  await group.getByRole("button", { name: `Settings of group E2E group ${RUN}` }).click();
  await page.getByRole("button", { name: "Move objects…" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(`Move E2E dildo ${RUN}`).check();
  await dialog.getByLabel("Target group").selectOption({ label: `E2E group ${RUN} › E2E sub ${RUN}` });
  await dialog.getByRole("button", { name: /^Move 1/ }).click();
  await expect.poll(async () => (await db.query(`SELECT g.name FROM "IntensityObject" o JOIN "IntensityObjectGroup" g ON g.id = o."groupId" WHERE o.id = $1`, [OBJ])).rows[0]?.name).toBe(`E2E sub ${RUN}`);
  await expect(group.getByTestId(`object-group-E2E sub ${RUN}`).getByTestId(`object-E2E dildo ${RUN}`)).toBeVisible();
});

test("picks an object in the card by its group and the value follows", async ({ page }) => {
  await page.goto(`/settings/catalogs/intensity?part=isr_sex_pen&tab=presets`);
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
  await page.getByRole("button", { name: "Edit DP" }).first().click();
  const dialog = page.getByRole("dialog").first();
  const before = await dialog.getByText(/^Pe Penetration/).textContent();
  await dialog.getByRole("button", { name: /^Object in her anus/ }).click();
  await dialog.getByRole("button", { name: new RegExp(`^E2E group ${RUN}`) }).click();
  // the dildo sits in the subgroup since the test before: the picker nests the same way
  await dialog.getByRole("button", { name: new RegExp(`^E2E sub ${RUN}`) }).click();
  await dialog.getByRole("button", { name: new RegExp(`^E2E dildo ${RUN}`) }).click();
  await expect(dialog.getByRole("button", { name: `Object in her anus: E2E dildo ${RUN}` })).toBeVisible();
  await expect(dialog.getByText(/^Pe Penetration/)).not.toHaveText(before ?? "");
  await expect(dialog.getByText(new RegExp(`E2E dildo ${RUN} \\(Ø`))).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
});

test("records a strap-on in Penetration: one woman receives, the other gives (2026-12-08)", async ({ page }) => {
  await page.goto(`/settings/catalogs/intensity?part=isr_sex_pen&tab=presets`);
  const editor = page.getByTestId("spheres-editor").first();
  await editor.getByRole("button", { name: "Preset", exact: true }).click();
  const dialog = page.getByRole("dialog").first();
  // a new Penetration preset starts with a man (one other person needed); then two women, no man
  await expect(dialog.getByLabel("Sample men")).toHaveValue("1");
  await dialog.getByLabel("Sample women").selectOption("2");
  await dialog.getByLabel("Sample men").selectOption("0");
  await dialog.getByRole("button", { name: "W2 · strap-on" }).first().click();
  await expect(dialog.getByText(/gives 4\.5/).first()).toBeVisible();
  await dialog.getByLabel("Preset name").fill(`E2E strap-on ${RUN}`);
  await dialog.getByRole("button", { name: "Save as preset" }).click();
  await expect.poll(async () => (await db.query(`SELECT payload FROM "IntensityPreset" WHERE name = $1`, [`E2E strap-on ${RUN}`])).rows[0]?.payload?.strapOns)
    .toEqual([["PUSSY", 1, "Strap-on dildo"]]);
});
