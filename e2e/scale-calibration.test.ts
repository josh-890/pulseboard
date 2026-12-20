import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// The scale calibration stage (2026-12-20): paired judgments in three rounds on the seven-step bar. The test runs on
// its own version (made current for the run, the previous current one restored after), with three boundary profiles,
// the zero anchor and the trade-off items of two attributes.

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-${RUN}`;
const id = (s: string) => `${V}-${s}`;
let previousCurrent: string | null = null;

test.describe.configure({ mode: "serial", timeout: 90_000 });

test.beforeAll(async () => {
  await db.connect();
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent") VALUES ($1, $1, true)`, [V]);
  for (const [i, [key, name, levels]] of ([["S", "Pain", ["none", "light", "clear"]], ["W", "Dignity", ["kept", "shamed", "humiliated"]]] as const).entries()) {
    await db.query(`INSERT INTO "ScaleAttribute" (id, "versionId", key, name, "sortOrder") VALUES ($1, $2, $3, $4, $5)`, [id(key), V, key, name, i]);
    for (const [o, n] of levels.entries()) await db.query(`INSERT INTO "ScaleLevel" (id, "attributeId", ordinal, name) VALUES ($1, $2, $3, $4)`, [id(`${key}${o}`), id(key), o, n]);
  }
  const profile = async (p: string, kind: string, label: string, sort: number, levels: Record<string, number>, vignette: string | null = null) => {
    await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, vignette, "sortOrder") VALUES ($1, $2, $3::"ScaleProfileKind", $4, $5, $6)`, [id(p), V, kind, label, vignette, sort]);
    for (const [k, o] of Object.entries(levels)) await db.query(`INSERT INTO "ScaleProfileLevel" ("profileId", "attributeId", "levelId") VALUES ($1, $2, $3)`, [id(p), id(k), id(`${k}${o}`)]);
  };
  await profile("zero", "ANCHOR", "Anchor 0", 0, { S: 0, W: 0 }, "Nothing given up");
  await profile("b1", "BOUNDARY", "Test shame", 1, { W: 1 }, "Shamed on the photo");
  await profile("b2", "BOUNDARY", "Test pain", 2, { S: 2 }, "Clear pain");
  await profile("b3", "BOUNDARY", "Test humiliation", 3, { W: 2 }, "Deliberately humiliated");
  for (const [i, [k, o]] of ([["S", 1], ["S", 2], ["W", 1], ["W", 2]] as const).entries()) await profile(`t${k}${o}`, "SYNTHETIC", `${k}:${o}`, 1000 + i, { [k]: o });
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
  if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  await db.end();
});

const judgments = async (round?: number) =>
  (await db.query<{ choice: number; strength: number | null; round: number }>(`SELECT choice, strength, round FROM "ScaleJudgment" WHERE "versionId" = $1 ${round ? `AND round = ${round}` : ""} ORDER BY "createdAt"`, [V])).rows;

test("round 1: a key answers, the version freezes, Backspace takes it back", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-1").click();
  await expect(page.getByTestId("calibration-round-1")).toContainText("0 / 3");
  await expect(page.getByTestId("calibration-card-left").getByRole("heading")).toBeVisible();
  await page.keyboard.press("2");
  await expect(page.getByTestId("calibration-round-1")).toContainText("1 / 3");
  await expect.poll(async () => (await judgments(1)).map((j) => [j.choice, j.strength])).toEqual([[-1, 1]]);
  expect((await db.query(`SELECT "frozenAt" FROM "ScaleVersion" WHERE id = $1`, [V])).rows[0].frozenAt).not.toBeNull();
  await page.keyboard.press("Backspace");
  await expect(page.getByTestId("calibration-round-1")).toContainText("0 / 3");
  await expect.poll(async () => (await judgments(1)).length).toBe(0);
});

test("round 1 ends after its pairs; a click on the bar answers too", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-1").click();
  for (let i = 0; i < 3; i++) await page.getByTestId("calibration-answer-4").click({ timeout: 10_000 }).then(() => expect(page.getByTestId("calibration-round-1")).toContainText(`${i + 1} / 3`));
  await expect(page.getByTestId("calibration-round-done")).toBeVisible();
  expect((await judgments(1)).every((j) => j.choice === 0 && j.strength === null)).toBe(true);
});

test("round 2: only the attributes that differ, and an answer settles what follows from it", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-2").click();
  await expect(page.getByTestId("calibration-round-2")).toContainText("0 answered · 4 open");
  const left = page.getByTestId("calibration-card-left");
  await expect(left).toContainText("Pain");
  await expect(left).toContainText("Dignity");
  await expect(left).toContainText("All else equal");
  await page.keyboard.press("7");
  await expect(page.getByTestId("calibration-round-2")).toContainText("1 answered");
  const open = Number((await page.getByTestId("calibration-round-2").innerText()).match(/(\d+) open/)?.[1]);
  expect(open).toBeLessThan(4);
});

test("round 3: the zero anchor and earlier pairs mirrored", async ({ page }) => {
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-3").click();
  const cards = page.getByTestId("calibration-card-left").or(page.getByTestId("calibration-card-right"));
  await expect(cards.filter({ hasText: "Anchor 0" })).toHaveCount(1);
  await page.keyboard.press("6");
  await expect.poll(async () => (await judgments(3)).length).toBe(1);
});
