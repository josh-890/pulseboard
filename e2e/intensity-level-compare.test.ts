import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// The compare stage (2026-11-29): bands large, side by side — opened from the
// Level wall's presets and tray, or an Atlas act page; columns by level, a
// pinned one holds still, ★ makes the photo shown an anchor, the level edits.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const POSE = { id: `e2e-act-cmp1-${RUN}`, name: `Cmp pose ${RUN}` };
const KISS = { id: `e2e-act-cmp2-${RUN}`, name: `Cmp kiss ${RUN}` };
const ARCH = { id: `e2e-actlet-cmp-${RUN}`, name: `Arched ${RUN}` };
const PERSON = { id: `e2e-person-cmp-${RUN}`, icg: `E2E-CMP-${RUN}`.toUpperCase(), session: `e2e-session-cmp-${RUN}` };
const C = `${PERSON.session}-c`;
// Pose plain: photos 0–2; pose arched: 3; kiss: 4
const PHOTOS = [0, 1, 2, 3, 4].map((i) => `e2e-media-cmp${i}-${RUN}`);

test.describe.configure({ timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "IntensityAct" (id, "scenarioId", name, level) VALUES ($1, 'dsit-solo', $2, 2), ($3, 'dsit-gg', $4, 2.5)`, [POSE.id, POSE.name, KISS.id, KISS.name]);
  await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [PERSON.id, PERSON.icg]);
  await db.query(`INSERT INTO "Session" (id, name, "updatedAt") VALUES ($1, 'Test session cmp', now())`, [PERSON.session]);
  await db.query(`INSERT INTO "SessionContribution" (id, "sessionId", "personId", "roleDefinitionId") VALUES ($1, $2, $3, 'crd_model')`, [C, PERSON.session, PERSON.id]);
  for (const [i, id] of PHOTOS.entries()) {
    await db.query(
      `INSERT INTO "MediaItem" (id, "sessionId", "mediaType", filename, "mimeType", size, "originalWidth", "originalHeight", "fileRef", "createdAt", "updatedAt")
       VALUES ($1, $2, 'PHOTO', $3, 'image/jpeg', 1, 400, 600, 'e2e/none.jpg', now() - ($4 || ' minutes')::interval, now())`,
      [id, PERSON.session, `${id}.jpg`, String(i)],
    );
  }
});

test.beforeEach(async () => {
  await db.query(`DELETE FROM "IntensityActlet" WHERE id = $1`, [ARCH.id]);
  await db.query(`DELETE FROM "ContributionAct" WHERE "contributionId" = $1`, [C]);
  await db.query(`UPDATE "IntensityAct" SET level = 2 WHERE id = $1`, [POSE.id]);
  await db.query(`INSERT INTO "IntensityActlet" (id, "actId", name, points, "sortOrder") VALUES ($1, $2, $3, 0.5, 0)`, [ARCH.id, POSE.id, ARCH.name]);
  await db.query(`INSERT INTO "ContributionAct" (id, "contributionId", "actId") VALUES ($1, $2, $3), ($4, $2, $5)`, [`${C}-p`, C, POSE.id, `${C}-k`, KISS.id]);
  await db.query(`INSERT INTO "ContributionActActlet" ("contributionActId", "actletId") VALUES ($1, $2)`, [`${C}-p`, ARCH.id]);
  for (const i of [0, 1, 2, 3]) {
    await db.query(`INSERT INTO "ContributionActMedia" ("contributionActId", "mediaItemId", "createdAt") VALUES ($1, $2, now() - ($3 || ' minutes')::interval)`, [`${C}-p`, PHOTOS[i], String(i)]);
  }
  await db.query(`INSERT INTO "ContributionActMedia" ("contributionActId", "mediaItemId") VALUES ($1, $2)`, [`${C}-k`, PHOTOS[4]]);
  await db.query(`INSERT INTO "ContributionActMediaActlet" ("contributionActId", "mediaItemId", "actletId") VALUES ($1, $2, $3)`, [`${C}-p`, PHOTOS[3], ARCH.id]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ContributionAct" WHERE "contributionId" = $1`, [C]);
  await db.query(`DELETE FROM "IntensityAct" WHERE id = ANY($1)`, [[POSE.id, KISS.id]]);
  await db.query(`DELETE FROM "MediaItem" WHERE "sessionId" = $1`, [PERSON.session]);
  await db.query(`DELETE FROM "SessionContribution" WHERE "sessionId" = $1`, [PERSON.session]);
  await db.query(`DELETE FROM "Session" WHERE id = $1`, [PERSON.session]);
  await db.query(`DELETE FROM "Person" WHERE id = $1`, [PERSON.id]);
  await db.end();
});

const anchors = async () =>
  (await db.query<{ m: string }>(`SELECT "mediaItemId" AS m FROM "ContributionActMedia" WHERE "contributionActId" = $1 AND "isAnchor"`, [`${C}-p`])).rows.map((r) => r.m);

test("the wall's 'Its steps' opens the act's bands side by side; a pinned column holds while Shift+→ pages the rest; ★ anchors the photo shown", async ({ page }) => {
  await page.goto("/atlas/intensity/levels");
  await page.locator(`[data-testid="wall-entry"][data-act="${POSE.id}"]`).first().click();
  await page.getByTestId("wall-presets").getByRole("link", { name: /Its steps/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Compare" })).toBeVisible();

  const cols = page.getByTestId("compare-column");
  await expect(cols).toHaveCount(2);
  await expect(cols.nth(0)).toContainText(POSE.name);
  await expect(cols.nth(0)).toContainText("3 photos");
  await expect(cols.nth(1)).toContainText(`+0.5 ${ARCH.name}`);

  // Paging the focused column
  const pos = cols.nth(0).getByTestId("compare-position");
  await cols.nth(0).getByRole("button", { name: "Next photo" }).click();
  await expect(pos).toHaveText("2/3");

  // Pin the arched band: it comes first and holds while Shift+→ pages the others
  await cols.nth(1).getByRole("button", { name: /^Pin / }).click();
  await expect(cols.nth(0)).toContainText(`+0.5 ${ARCH.name}`);
  await page.keyboard.press("Shift+ArrowRight");
  await expect(cols.nth(1).getByTestId("compare-position")).toHaveText("3/3");
  await expect(cols.nth(0).getByTestId("compare-position")).toHaveText("1/1");

  // ★ on the pose's photo shown (the oldest, photo 2) — anchors come first after
  await cols.nth(1).getByTestId("compare-anchor").click();
  await expect.poll(anchors).toEqual([PHOTOS[2]]);
  await expect(cols.nth(1).getByTestId("compare-anchor")).toHaveAttribute("aria-pressed", "true");
  await expect(cols.nth(1).getByRole("option").first()).toHaveAttribute("aria-selected", "true");
});

test("the tray compares any entries; a level edit reorders the columns", async ({ page }) => {
  await page.goto("/atlas/intensity/levels");
  const entry = (act: string) => page.locator(`[data-act="${act}"]`).first().locator("..");
  await entry(POSE.id).hover();
  await entry(POSE.id).getByTestId("wall-compare-toggle").click();
  await entry(KISS.id).hover();
  await entry(KISS.id).getByTestId("wall-compare-toggle").click();
  await page.getByTestId("compare-tray").getByRole("link", { name: "Compare side by side" }).click();

  const cols = page.getByTestId("compare-column");
  await expect(cols).toHaveCount(2);
  await expect(cols.nth(0)).toContainText(POSE.name);
  await expect(cols.nth(1)).toContainText(KISS.name);

  const level = cols.nth(0).getByLabel(`Level of ${POSE.name}`);
  await level.fill("3");
  await level.press("Enter");
  await expect(cols.nth(0)).toContainText(KISS.name);
  await expect(cols.nth(1)).toContainText(POSE.name);
});

test("an Atlas act page compares its bands", async ({ page }) => {
  await page.goto(`/atlas/intensity/${POSE.id}`);
  await page.getByRole("link", { name: "Compare bands" }).click();
  await expect(page.getByTestId("compare-column")).toHaveCount(2);
});

test("the stage adds any entry with + Add and removes one with ✕; the wall's tray is remembered", async ({ page }) => {
  await page.goto(`/atlas/intensity/compare?e=${POSE.id}:`);
  const cols = page.getByTestId("compare-column");
  await expect(cols).toHaveCount(1);

  // + Add, searched across scenarios: the kiss (G-G) and the arched pose
  for (const name of [KISS.name, ARCH.name]) {
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByPlaceholder("Act, actlet, scenario or level…").fill(name);
    await page.getByTestId("compare-add-option").filter({ hasText: name }).first().click();
  }
  await expect(cols).toHaveCount(3);
  await expect(page).toHaveURL(new RegExp(`${KISS.id}`));
  await expect(page.getByTestId("compare-stage")).toContainText(`+0.5 ${ARCH.name}`);

  // ✕ takes one off — the link follows
  await cols.filter({ hasText: KISS.name }).getByRole("button", { name: /^Remove / }).click();
  await expect(cols).toHaveCount(2);
  await expect(page).not.toHaveURL(new RegExp(`${KISS.id}`));

  // The tray survives leaving the wall
  await page.goto("/atlas/intensity/levels");
  await page.evaluate(() => localStorage.removeItem("atlas.levels.tray"));
  await page.reload();
  const entry = page.locator(`[data-act="${KISS.id}"]`).first().locator("..");
  await entry.getByTestId("wall-compare-toggle").click();
  await expect(page.getByTestId("compare-tray")).toContainText(KISS.name);
  await page.goto("/atlas/intensity/levels");
  await expect(page.getByTestId("compare-tray")).toContainText(KISS.name);
  await page.getByTestId("compare-tray").getByRole("button", { name: "Clear" }).click();
});

test("blind mode: lettered and shuffled, no names or levels; you order, tie and reveal — mismatches named", async ({ page }) => {
  // Pose 2 · Pose + Arched 2.5 · Kiss 2.5
  await page.goto(`/atlas/intensity/compare?e=${POSE.id}:,${POSE.id}:${ARCH.id},${KISS.id}:`);
  const cols = page.getByTestId("compare-column");
  await expect(cols).toHaveCount(3);
  await page.getByTestId("blind-toggle").click();
  await expect(cols.first().getByTestId("blind-letter")).toBeVisible();
  await expect(page.getByTestId("compare-stage")).not.toContainText(POSE.name);
  await expect(page.getByTestId("compare-stage")).not.toContainText(KISS.name);

  const keys = async () => cols.evaluateAll((els) => els.map((e) => e.getAttribute("data-key")));
  const posAt = async () => (await keys()).indexOf(`${POSE.id}:`) + 1;

  // Pose to the far left, the two others tied: the ladder's order
  await page.keyboard.press(String(await posAt()));
  await page.keyboard.press("[");
  await page.keyboard.press("[");
  await expect.poll(posAt).toBe(1);
  await page.keyboard.press("3");
  await page.keyboard.press("=");
  await expect(cols.nth(2).getByTestId("blind-tie")).toBeVisible();
  await page.screenshot({ path: `test-results/compare-blind-${RUN}.png` });
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("blind-result")).toHaveText("Your order matches the ladder");
  await expect(cols.first()).toContainText(POSE.name);

  // A new round: pose to the far right, the others parted — 3 pairs differ
  await page.keyboard.press("n");
  await expect(page.getByTestId("compare-stage")).not.toContainText(POSE.name);
  await page.keyboard.press(String(await posAt()));
  await page.keyboard.press("]");
  await page.keyboard.press("]");
  await expect.poll(posAt).toBe(3);
  await page.getByRole("button", { name: "Reveal ⏎" }).click();
  await expect(page.getByTestId("blind-result")).toHaveText("3 pairs differ from the ladder");
  await expect(cols.nth(2).getByTestId("blind-issues")).toContainText("the ladder puts it below");
  await expect(cols.nth(0).getByTestId("blind-issues")).toContainText("the ladder holds it equal to");
  await page.screenshot({ path: `test-results/compare-blind-revealed-${RUN}.png` });

  // B leaves: sorted by level again, names and pins back
  await page.keyboard.press("b");
  await expect(cols.first()).toContainText(POSE.name);
  await expect(cols.first().getByTestId("blind-letter")).toHaveCount(0);
});
