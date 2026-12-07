import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// The person's Intensity tab in the spheres model (S5b): the sphere profile (steps reached per strand), the ladder by
// value with the photo acts, the course with its first time; a step dot opens the viewer. Own fixtures; the dev
// Setting intensity-model is set to spheres for the test and put back afterwards.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const SESSION = `e2e-session-spt-${RUN}`;
const P = { id: `e2e-person-spt-${RUN}`, icg: `E2E-SPT-${RUN}`.toUpperCase(), name: `Ada ${RUN}`, c: `${SESSION}-c` };
const PHOTO = { id: `${SESSION}-m1`, caption: `Spt photo ${RUN}` };
const TRAIT = { id: `e2e-extra-spt-${RUN}`, name: `Taboo ${RUN}` };
let modelBefore: string | null = null;

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  modelBefore = (await db.query<{ value: string }>(`SELECT value FROM "Setting" WHERE key = 'intensity-model'`)).rows[0]?.value ?? null;
  await db.query(`INSERT INTO "Setting" (key, value, "updatedAt") VALUES ('intensity-model', 'spheres', now()) ON CONFLICT (key) DO UPDATE SET value = 'spheres'`);
  await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [P.id, P.icg]);
  await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${P.id}-a`, P.id, P.name]);
  await db.query(`INSERT INTO "Session" (id, name, date, "datePrecision", "updatedAt") VALUES ($1, $2, '2021-05-01', 'DAY', now())`, [SESSION, `Spt session ${RUN}`]);
  await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [P.c, SESSION, P.id]);
  await db.query(
    `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", caption, "fileRef", "createdAt", "updatedAt")
     VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 400, 600, $4, 'e2e/none.jpg', now(), now())`,
    [PHOTO.id, SESSION, `${PHOTO.id}.jpg`, PHOTO.caption],
  );
  // Display · Showing herself · D7 Open, value 4 (as the cache writes it)
  await db.query(
    `INSERT INTO "PhotoAct" (id, "sessionId", "mediaItemId", "strandId", "stepId", "updatedAt")
     SELECT $1, $2, $3, s.id, st.id, now() FROM "IntensityStrand" s JOIN "IntensityStep" st ON st."strandId" = s.id AND st.code = 'D7' WHERE s.name = 'Showing herself'`,
    [`pa-${RUN}`, SESSION, PHOTO.id],
  );
  await db.query(`INSERT INTO "PhotoActParticipant" ("photoActId", "contributionId", role, value) VALUES ($1, $2, 'SELF', 4)`, [`pa-${RUN}`, P.c]);
  await db.query(`INSERT INTO "IntensityExtra" (id, name, points, "sortOrder") VALUES ($1, $2, 1, 999)`, [TRAIT.id, TRAIT.name]);
});

test.afterAll(async () => {
  if (modelBefore === null) await db.query(`DELETE FROM "Setting" WHERE key = 'intensity-model'`);
  else await db.query(`UPDATE "Setting" SET value = $1 WHERE key = 'intensity-model'`, [modelBefore]);
  await db.query(`DELETE FROM "PhotoAct" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [SESSION]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [SESSION]);
  await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [P.id]);
  await db.query(`DELETE FROM "Person" WHERE id = $1`, [P.id]);
  await db.query(`DELETE FROM "IntensityExtra" WHERE id = $1`, [TRAIT.id]);
  await db.end();
});

test("the sphere profile, the ladder and the course from the photo acts", async ({ page }) => {
  await page.goto(`/people/${P.id}?tab=intensity`);
  const profile = page.getByTestId("sphere-profile");
  await expect(profile).toBeVisible({ timeout: 20_000 });
  await expect(profile.getByRole("region", { name: "Display: 4" })).toBeVisible();
  await expect(profile.getByRole("region", { name: /Abuse: nothing yet/ })).toBeVisible();
  await expect(profile.getByRole("listitem", { name: /D7 Open: 1 acts, best 4/ })).toBeVisible();
  await expect(page.getByText("Display · Showing herself · Open").first()).toBeVisible(); // the ladder's card
  await expect(page.getByText(/1 first time/).first()).toBeVisible();
  await expect(page.getByText(/acts reached/)).toHaveCount(0); // the catalogue matrix gives way
  await profile.scrollIntoViewIfNeeded();
  await page.locator("section", { has: profile }).screenshot({ path: "test-results/sphere-person-tab.png" });
  await profile.getByRole("listitem", { name: /D7 Open/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("an intensity trait: set with its reason under Edit person, a hint in the header, read-only on the tab", async ({ page }) => {
  await page.goto(`/people/${P.id}?tab=intensity`);
  await page.locator("[data-edit-person-trigger]").first().click();
  const traits = page.getByTestId("intensity-traits-fields");
  await expect(traits).toBeVisible({ timeout: 15_000 });
  await traits.getByRole("button", { name: new RegExp(TRAIT.name) }).click();
  await traits.getByLabel(`Reason for ${TRAIT.name}`).fill("raised in a strict family");
  await page.getByRole("button", { name: "Save Changes" }).click();
  await expect.poll(async () => (await db.query(`SELECT reason FROM "PersonIntensityExtra" WHERE "personId" = $1`, [P.id])).rows[0]?.reason).toBe("raised in a strict family");
  // every session of hers is lifted: 4 + 1
  await expect.poll(async () => (await db.query(`SELECT value FROM "PhotoActParticipant" WHERE "contributionId" = $1`, [P.c])).rows[0]?.value).toBe(5);
  const hint = page.getByTestId("intensity-trait").filter({ hasText: TRAIT.name }).first();
  await expect(hint).toBeVisible();
  await expect(hint).toHaveAttribute("title", /raised in a strict family/);
  await expect(page.getByTestId("intensity-standing")).toContainText("raised in a strict family");
  await expect(page.getByTestId("intensity-standing").getByRole("button")).toHaveCount(0);
});
