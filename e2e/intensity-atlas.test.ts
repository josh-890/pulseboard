import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// The Intensity Atlas (2026-11-29): one act's evidence photos across people
// and sets, banded by the actlets they show it with, or by person; selected
// photos come off the act (with Undo, their marks back); a tile opens the viewer.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const ACT = { id: `e2e-act-iat-${RUN}`, name: `Test pose ${RUN}` };
const BONUS = { id: `e2e-actlet-iat-${RUN}`, name: `Arched ${RUN}` };
const PEOPLE = [0, 1].map((n) => ({
  id: `e2e-person-iat${n}-${RUN}`,
  icg: `E2E-IAT${n}-${RUN}`.toUpperCase(),
  name: `Test ${n ? "Bea" : "Ava"} ${RUN}`,
  session: `e2e-session-iat${n}-${RUN}`,
  c: `e2e-session-iat${n}-${RUN}-c`,
  ca: `e2e-ca-iat${n}-${RUN}`,
}));
// Ava: photos 0 (plain) and 1 (arched); Bea: photos 2–4 (plain)
const PHOTOS = [
  { id: `e2e-media-iat0-${RUN}`, person: 0, marked: false },
  { id: `e2e-media-iat1-${RUN}`, person: 0, marked: true },
  { id: `e2e-media-iat2-${RUN}`, person: 1, marked: false },
  { id: `e2e-media-iat3-${RUN}`, person: 1, marked: false },
  { id: `e2e-media-iat4-${RUN}`, person: 1, marked: false },
];

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "IntensityAct" (id, "scenarioId", name, level) VALUES ($1, 'dsit-solo', $2, 3)`, [ACT.id, ACT.name]);
  await db.query(`INSERT INTO "IntensityActlet" (id, "actId", name, points, "sortOrder") VALUES ($1, $2, $3, 0.5, 0)`, [BONUS.id, ACT.id, BONUS.name]);
  for (const p of PEOPLE) {
    await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [p.id, p.icg]);
    await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${p.id}-a`, p.id, p.name]);
    await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, $2, now())`, [p.session, `Test session iat ${p.name}`]);
    await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [p.c, p.session, p.id]);
  }
  for (const [i, m] of PHOTOS.entries()) {
    await db.query(
      `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", caption, "fileRef", "createdAt", "updatedAt")
       VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 400, 600, $4, 'e2e/none.jpg', now() - ($5 || ' minutes')::interval, now())`,
      [m.id, PEOPLE[m.person]!.session, `${m.id}.jpg`, `Test iat photo ${i} ${RUN}`, String(i)],
    );
  }
});

test.beforeEach(async () => {
  // Fresh ticks, links and marks for each test
  await db.query(`DELETE FROM "ContributionAct" WHERE "actId" = $1`, [ACT.id]);
  for (const p of PEOPLE) await db.query(`INSERT INTO "ContributionAct" (id, "contributionId", "actId") VALUES ($1, $2, $3)`, [p.ca, p.c, ACT.id]);
  await db.query(`INSERT INTO "ContributionActActlet" ("contributionActId", "actletId") VALUES ($1, $2)`, [PEOPLE[0]!.ca, BONUS.id]);
  for (const m of PHOTOS) {
    const ca = PEOPLE[m.person]!.ca;
    await db.query(`INSERT INTO "ContributionActMedia" ("contributionActId", "mediaItemId") VALUES ($1, $2)`, [ca, m.id]);
    if (m.marked) {
      await db.query(`INSERT INTO "ContributionActMediaActlet" ("contributionActId", "mediaItemId", "actletId") VALUES ($1, $2, $3)`, [ca, m.id, BONUS.id]);
    }
  }
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ContributionAct" WHERE "actId" = $1`, [ACT.id]);
  await db.query(`DELETE FROM "IntensityAct" WHERE id = $1`, [ACT.id]);
  for (const p of PEOPLE) {
    await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [p.session]);
    await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [p.session]);
    await db.query(`DELETE FROM "Session" WHERE id = $1`, [p.session]);
    await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [p.id]);
    await db.query(`DELETE FROM "Person" WHERE id = $1`, [p.id]);
  }
  await db.end();
});

const links = async () => {
  const r = await db.query<{ m: string }>(
    `SELECT cam."mediaItemId" AS m FROM "ContributionActMedia" cam JOIN "ContributionAct" ca ON ca.id = cam."contributionActId" WHERE ca."actId" = $1 ORDER BY 1`,
    [ACT.id],
  );
  return r.rows.map((x) => x.m);
};
const marks = async () => (await db.query(`SELECT 1 FROM "ContributionActMediaActlet" WHERE "actletId" = $1`, [BONUS.id])).rowCount;

test("the Atlas lists the act; its page bands the photos by actlets, or by person", async ({ page }) => {
  await page.goto("/atlas");
  const card = page.getByTestId("atlas-intensity-act").filter({ hasText: ACT.name });
  await expect(card).toContainText("5 · 2 people");
  await card.click();
  await expect(page.getByRole("heading", { level: 1, name: ACT.name })).toBeVisible();

  const bands = page.getByTestId("atlas-band");
  await expect(bands).toHaveCount(2);
  await expect(bands.nth(0)).toContainText(`${ACT.name}4 photos`);
  await expect(bands.nth(1)).toContainText(`${ACT.name} · ${BONUS.name}1 photo`);
  await expect(bands.nth(1).getByRole("heading").getByText("3.5")).toBeVisible();
  // Rising by default; Falling turns it round (and is remembered)
  await page.getByRole("button", { name: "Falling" }).click();
  await expect(bands.nth(0)).toContainText(`${ACT.name} · ${BONUS.name}1 photo`);
  await page.getByRole("button", { name: "Rising" }).click();
  await expect(bands.nth(0)).toContainText(`${ACT.name}4 photos`);

  await page.getByRole("button", { name: "By person" }).click();
  await expect(bands).toHaveCount(2);
  await expect(bands.nth(0)).toContainText(`${PEOPLE[0]!.name} (${PEOPLE[0]!.icg})2 photos`);
  await expect(bands.nth(1)).toContainText(`${PEOPLE[1]!.name} (${PEOPLE[1]!.icg})3 photos`);
  await page.getByRole("button", { name: "By actlets" }).click();

  // A tile opens the viewer, naming the band and the person
  await bands.nth(1).getByTestId("atlas-tile").click();
  await expect(page.getByTestId("atlas-overlay")).toContainText(`${ACT.name} · ${BONUS.name}`);
  await expect(page.getByTestId("atlas-overlay")).toContainText(PEOPLE[0]!.name);
});

test("selected photos come off the act — the tick stays — and Undo puts them back with their marks", async ({ page }) => {
  await page.goto(`/atlas/intensity/${ACT.id}`);
  await page.getByRole("button", { name: "Select", exact: true }).click();
  const bands = page.getByTestId("atlas-band");
  await bands.nth(1).getByTestId("atlas-tile").click();
  await expect(page.getByRole("toolbar", { name: "Selected photos" })).toContainText("1 selected");
  await page.getByRole("button", { name: `Off ${ACT.name}` }).click();

  await expect.poll(links).toEqual(PHOTOS.filter((p) => !p.marked).map((p) => p.id).sort());
  await expect.poll(marks).toBe(0);
  await expect(bands).toHaveCount(1);
  const ticks = await db.query(`SELECT 1 FROM "ContributionAct" WHERE "actId" = $1`, [ACT.id]);
  expect(ticks.rowCount).toBe(2);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(links).toEqual(PHOTOS.map((p) => p.id).sort());
  await expect.poll(marks).toBe(1);
  await expect(bands).toHaveCount(2);
});

const anchors = async () =>
  (await db.query<{ m: string }>(
    `SELECT cam."mediaItemId" AS m FROM "ContributionActMedia" cam JOIN "ContributionAct" ca ON ca.id = cam."contributionActId" WHERE ca."actId" = $1 AND cam."isAnchor" ORDER BY 1`,
    [ACT.id],
  )).rows.map((x) => x.m);

test("a photo made an anchor heads its band; a band holds up to three; taking one off frees a place", async ({ page }) => {
  await page.goto(`/atlas/intensity/${ACT.id}`);
  const plain = page.getByTestId("atlas-band").nth(0);
  const toggles = plain.getByTestId("anchor-toggle");
  for (const i of [0, 1, 2]) await toggles.nth(i).click();
  await expect.poll(async () => (await anchors()).length).toBe(3);
  await expect(plain.getByTestId("atlas-anchors").getByRole("button")).toHaveCount(3);
  // A fourth is refused, nothing saved
  await toggles.nth(3).click();
  await expect(page.getByText("holds up to 3 anchors")).toBeVisible();
  expect((await anchors()).length).toBe(3);
  // The arched band is a band of its own
  await page.getByTestId("atlas-band").nth(1).getByTestId("anchor-toggle").click();
  await expect.poll(async () => (await anchors()).includes(PHOTOS[1]!.id)).toBe(true);
  // Off again
  await toggles.nth(0).click();
  await expect.poll(async () => (await anchors()).length).toBe(3);
  await page.reload();
  await expect(page.getByTestId("atlas-band").nth(0).getByTestId("atlas-anchors").getByRole("button")).toHaveCount(2);
});
