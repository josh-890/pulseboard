import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Scale calibration — sort by axis (2026-12-28; full-screen workspace 2026-12-31: reserve · photo · levels, compare). One axis at a time: photos laid into a bucket per level by key or by
// drag; a level of 0 is stored when set (it differs from "not set"); rule values (Z ≤ 2 → VP / VA 0, opening 0 → strain
// 0) are marked and give way to the user's own; Backspace takes a level away (the rule fills again); a level's target is
// saved; the Gaps view lists what a chosen photo still misses; Enter opens the photo on the card, where the rule shows.
// Own version with four library photos (not changed — the profiles only point at them).

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const V = `e2e-scale-sort-${RUN}`;
const id = (s: string) => `${V}-${s}`;
let previousCurrent: string | null = null;
let media: string[] = [];

test.describe.configure({ mode: "serial", timeout: 120_000 });
test.use({ viewport: { width: 1280, height: 900 } });

const level = async (p: string, key: string) =>
  (await db.query<{ ordinal: number; byRule: boolean }>(`SELECT l.ordinal, pl."byRule" FROM "ScaleProfileLevel" pl JOIN "ScaleLevel" l ON l.id = pl."levelId" JOIN "ScaleAttribute" a ON a.id = pl."attributeId" WHERE pl."profileId" = $1 AND a.key = $2`, [id(p), key])).rows[0] ?? null;

test.beforeAll(async () => {
  await db.connect();
  media = (await db.query<{ id: string }>(`SELECT id FROM "MediaItem" WHERE variants->>'view_1200' IS NOT NULL AND "sessionId" IS NOT NULL ORDER BY id LIMIT 4`)).rows.map((r) => r.id);
  previousCurrent = (await db.query<{ id: string }>(`SELECT id FROM "ScaleVersion" WHERE "isCurrent"`)).rows[0]?.id ?? null;
  await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = false WHERE "isCurrent"`);
  await db.query(`INSERT INTO "ScaleVersion" (id, name, "isCurrent", "frozenAt") VALUES ($1, $1, true, now())`, [V]);
  const attrs: [string, string, string[]][] = [
    ["E", "Exposure of her body", ["covered", "partially uncovered", "naked"]],
    ["Z", "Address", ["covered or not relevant", "hinted", "visible", "shown", "presented", "flaunted"]],
    ["VP", "Pussy", ["not in view / not relevant", "closed", "apart"]],
    ["UP", "Strain at the pussy", ["none", "light", "clear"]],
    ["VA", "Anus", ["not in view / not relevant", "closed"]],
    ["UA", "Strain at the anus", ["none", "light"]],
  ];
  for (const [i, [key, name, levels]] of attrs.entries()) {
    await db.query(`INSERT INTO "ScaleAttribute" (id, "versionId", key, name, "sortOrder") VALUES ($1, $2, $3, $4, $5)`, [id(key), V, key, name, i]);
    for (const [o, n] of levels.entries()) await db.query(`INSERT INTO "ScaleLevel" (id, "attributeId", ordinal, name) VALUES ($1, $2, $3, $4)`, [id(`${key}${o}`), id(key), o, n]);
  }
  for (const [i, m] of media.entries()) {
    await db.query(`INSERT INTO "ScaleProfile" (id, "versionId", kind, label, "sortOrder", "mediaItemId") VALUES ($1, $2, 'PLACED', 'Photo', $3, $4)`, [id(`p${i}`), V, 10 + i, m]);
  }
  // p0 is chosen already: Z 3 set by the user (no rule follows from it)
  await db.query(`INSERT INTO "ScaleProfileLevel" ("profileId", "attributeId", "levelId") VALUES ($1, $2, $3)`, [id("p0"), id("Z"), id("Z3")]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "ScaleVersion" WHERE id = $1`, [V]);
  if (previousCurrent) await db.query(`UPDATE "ScaleVersion" SET "isCurrent" = true WHERE id = $1`, [previousCurrent]);
  await db.end();
});

test("sort workspace: keys and drag, compare by hover / Shift+number / pin, rule values apart, targets, gaps, the card", async ({ page }) => {
  test.skip(media.length < 4, "needs four library photos");
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.getByTestId("calibration-mode-sort").click();
  const sort = page.getByTestId("axis-sort");
  await expect(sort).toBeVisible();
  await sort.getByTestId("axis-sort-tab-Z").click();
  const reserve = sort.getByTestId("axis-sort-reserve");
  const photo = (p: string) => reserve.getByTestId(`axis-sort-photo-${id(p)}`);
  // the reserve: the three untouched photos (p0 lies in Z 3 already); a photo is chosen at once and shown large
  await expect(reserve.getByRole("button", { name: /^Photo/ })).toHaveCount(3);
  await expect(sort.getByTestId("axis-sort-bucket-3")).toContainText("shown");
  await expect(sort.getByTestId("axis-sort-bucket-3").getByTestId(`axis-sort-bucket-photo-${id("p0")}`)).toBeVisible();
  await expect(sort.getByTestId("axis-sort-stage").locator("img").first()).toBeVisible();

  // a key puts the chosen photo into that level — the user's own; it leaves the reserve and the next one is chosen
  await photo("p1").click();
  await page.keyboard.press("4");
  await expect.poll(() => level("p1", "Z")).toEqual({ ordinal: 4, byRule: false });
  await expect(sort.getByTestId("axis-sort-count-4")).toHaveText("1 /");
  await expect(photo("p1")).toHaveCount(0);
  await expect(reserve.locator('[aria-pressed="true"]')).toHaveCount(1);

  // Z 1: the rules set VP / VA 0 and their strain 0 — marked
  await photo("p2").click();
  await page.keyboard.press("1");
  await expect.poll(() => level("p2", "VP")).toEqual({ ordinal: 0, byRule: true });
  expect(await level("p2", "UA")).toEqual({ ordinal: 0, byRule: true });
  expect(await level("p2", "Z")).toEqual({ ordinal: 1, byRule: false });

  await sort.getByTestId("axis-sort-tab-VP").click();
  const bucket0 = sort.getByTestId("axis-sort-bucket-0");
  await expect(bucket0).toContainText("+1 by rule");
  // begun first: p0 and p1 (chosen, no VP yet)
  await expect(sort.getByTestId("axis-sort-begun").getByRole("button", { name: /^Photo/ })).toHaveCount(2);

  // with "also sorted" the rule photo shows (dashed); putting it into the same level makes it the user's own; Backspace
  // takes it away — the rule fills again
  await sort.getByTestId("axis-sort-include-sorted").check();
  await expect(photo("p2")).toHaveAttribute("data-rule", "1");
  await photo("p2").click();
  await page.keyboard.press("0");
  await expect.poll(() => level("p2", "VP")).toEqual({ ordinal: 0, byRule: false });
  await expect(sort.getByTestId("axis-sort-count-0")).toHaveText("1 /");
  await photo("p2").click();
  await page.keyboard.press("Backspace");
  await expect.poll(() => level("p2", "VP")).toEqual({ ordinal: 0, byRule: true });
  await sort.getByTestId("axis-sort-include-sorted").uncheck();

  // Shift+0 compares p0 with level 0 (p2, by rule) side by side; Esc unpins and the workspace stays
  await photo("p0").click();
  await page.keyboard.press("Shift+Digit0");
  const compare = sort.getByTestId("axis-sort-compare");
  await expect(compare).toBeVisible();
  await expect(compare.getByTestId("axis-sort-compare-photo")).toHaveAttribute("data-id", id("p2"));
  await page.keyboard.press("Escape");
  await expect(compare).toHaveCount(0);
  await expect(sort).toBeVisible();

  // hovering a level opens the comparison, leaving closes it
  await sort.getByTestId("axis-sort-bucket-2").hover();
  await expect(compare).toContainText("No photo on this level yet");
  await sort.getByTestId("axis-sort-stage").hover();
  await expect(compare).toHaveCount(0);

  // a click pins the level, "Put it here" sets it
  await sort.getByTestId("axis-sort-bucket-2").click();
  await sort.getByTestId("axis-sort-stage").hover();
  await expect(compare).toBeVisible();
  await compare.getByTestId("axis-sort-put-here").click();
  await expect.poll(() => level("p0", "VP")).toEqual({ ordinal: 2, byRule: false });

  // drag p1 from the reserve into VP 2 — Ctrl+Z takes it back
  const drag = async (from: { x: number; y: number; width: number; height: number }, to: { x: number; y: number; width: number; height: number }) => {
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2 + 20, from.y + from.height / 2 + 20, { steps: 5 });
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
    await page.mouse.up();
  };
  await drag((await photo("p1").boundingBox())!, (await sort.getByTestId("axis-sort-bucket-2").boundingBox())!);
  await expect.poll(() => level("p1", "VP")).toEqual({ ordinal: 2, byRule: false });
  await expect(sort.getByTestId("axis-sort-undo-line")).toContainText("VP –→2");
  await page.keyboard.press("Control+z");
  await expect.poll(() => level("p1", "VP")).toBeNull();

  // a photo of the pinned level dragged back into the reserve loses its level
  await expect(compare.getByTestId("axis-sort-compare-photo")).toHaveAttribute("data-id", id("p0"));
  await drag((await compare.getByTestId("axis-sort-compare-photo").boundingBox())!, (await reserve.boundingBox())!);
  await expect.poll(() => level("p0", "VP")).toBeNull();
  await page.keyboard.press("Escape");

  // a level's target is saved
  const target = sort.getByLabel("Target of VP 2");
  await target.fill("2");
  await target.blur();
  await expect.poll(async () => (await db.query(`SELECT target FROM "ScaleLevel" WHERE id = $1`, [id("VP2")])).rows[0].target).toBe(2);

  // gaps: every chosen photo misses something; a chip opens that axis
  await sort.getByTestId("axis-sort-tab-gaps").click();
  const gaps = sort.getByTestId("axis-sort-gaps");
  await expect(gaps.getByTestId(`axis-sort-gap-${id("p2")}`)).toContainText("E");
  await expect(gaps.getByTestId(`axis-sort-gap-${id("p2")}`)).not.toContainText("VP");
  await gaps.getByTestId(`axis-sort-gap-${id("p1")}`).getByRole("button", { name: "VP" }).click();
  await expect(sort.getByTestId("axis-sort-tab-VP")).toHaveAttribute("aria-selected", "true");

  // Enter opens the chosen photo on the card (the workspace closes) — the rule value is marked there
  await sort.getByTestId("axis-sort-tab-E").click();
  await photo("p2").click();
  await page.keyboard.press("Enter");
  await expect(sort).toHaveCount(0);
  await expect(page.getByTestId("calibration-placement-card")).toBeVisible();
  await expect(page.getByTestId("calibration-rule-UP")).toBeVisible();
  await expect(page.getByTestId("calibration-level-E")).toHaveValue("");
});

test("a pinned level: the pin icon keeps its photos in view, the wheel browses them", async ({ page }) => {
  test.skip(media.length < 4, "needs four library photos");
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.getByTestId("calibration-mode-sort").click();
  const sort = page.getByTestId("axis-sort");
  await sort.getByTestId("axis-sort-tab-Z").click();
  // p3 joins p0 in Z 3 — the reserve is empty then, so both are the level's photos to compare
  await sort.getByTestId("axis-sort-reserve").getByTestId(`axis-sort-photo-${id("p3")}`).click();
  await page.keyboard.press("3");
  await expect.poll(() => level("p3", "Z")).toEqual({ ordinal: 3, byRule: false });
  await sort.getByTestId("axis-sort-pin-3").click();
  await expect(sort.getByTestId("axis-sort-pin-3")).toHaveAttribute("aria-pressed", "true");
  const compare = sort.getByTestId("axis-sort-compare");
  await sort.getByTestId("axis-sort-compare-wheel").hover();
  await expect(compare.getByTestId("axis-sort-compare-at")).toHaveText("1 / 2");
  await page.mouse.wheel(0, 120);
  await expect(compare.getByTestId("axis-sort-compare-at")).toHaveText("2 / 2");
  await page.mouse.wheel(0, -120);
  await expect(compare.getByTestId("axis-sort-compare-at")).toHaveText("1 / 2");
  // the icon unpins (leaving the level closes the hover view)
  await sort.getByTestId("axis-sort-pin-3").click();
  await expect(sort.getByTestId("axis-sort-pin-3")).toHaveAttribute("aria-pressed", "false");
  await sort.getByTestId("axis-sort-reserve").hover();
  await expect(compare).toHaveCount(0);

  // the large photo is dragged as the chosen photo and lands in the level, shown first among its examples
  await sort.getByTestId("axis-sort-tab-E").click();
  await sort.getByTestId("axis-sort-reserve").getByTestId(`axis-sort-photo-${id("p0")}`).click();
  const from = (await sort.getByTestId("axis-sort-stage-drag").boundingBox())!;
  const to = (await sort.getByTestId("axis-sort-bucket-2").boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 20, from.y + from.height / 2 + 20, { steps: 5 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => level("p0", "E")).toEqual({ ordinal: 2, byRule: false });
  await expect(sort.getByTestId("axis-sort-bucket-2").getByTestId(`axis-sort-bucket-photo-${id("p0")}`)).toBeVisible();
});

test("Z has a range: from strain 2 it is beyond it — not offered, not a bucket example, greyed on the card, kept", async ({ page }) => {
  test.skip(media.length < 4, "needs four library photos");
  // p1: Z 2 · VP 1 · UP 2 (penetrated, by the user) — Z stays stored, but is beyond its range (2027-01-01)
  for (const [k, l] of [["Z", "Z2"], ["VP", "VP1"], ["UP", "UP2"]]) {
    await db.query(`INSERT INTO "ScaleProfileLevel" ("profileId", "attributeId", "levelId", "byRule") VALUES ($1, $2, $3, false)
      ON CONFLICT ("profileId", "attributeId") DO UPDATE SET "levelId" = EXCLUDED."levelId", "byRule" = false`, [id("p1"), id(k), id(l)]);
  }
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.getByTestId("calibration-mode-sort").click();
  const sort = page.getByTestId("axis-sort");
  await sort.getByTestId("axis-sort-tab-Z").click();
  await sort.getByTestId("axis-sort-include-sorted").check();
  await expect(sort.getByTestId("axis-sort-beyond-range")).toContainText("1 photo beyond Z");
  await expect(sort.getByTestId("axis-sort-reserve").getByTestId(`axis-sort-photo-${id("p1")}`)).toHaveCount(0);
  await expect(sort.getByTestId(`axis-sort-bucket-photo-${id("p1")}`)).toHaveCount(0);
  // on the strain axis it is still there — open its card from there
  await sort.getByTestId("axis-sort-tab-UP").click();
  await sort.getByTestId("axis-sort-reserve").getByTestId(`axis-sort-photo-${id("p1")}`).click();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("calibration-beyond-range-Z")).toContainText("UP 2");
  await expect(page.getByTestId("calibration-address-check")).toHaveCount(0);
  expect(await level("p1", "Z")).toEqual({ ordinal: 2, byRule: false });
});

test("n.a. on Z: the reason is asked — the opening first when missing, then its strain; the photo leaves Z", async ({ page }) => {
  test.skip(media.length < 4, "needs four library photos");
  // p2 holds Z 1 from the first test, VP 0 by rule; p1 is beyond Z's range from the test before
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.getByTestId("calibration-mode-sort").click();
  const sort = page.getByTestId("axis-sort");
  await sort.getByTestId("axis-sort-tab-Z").click();
  await sort.getByTestId("axis-sort-include-sorted").check();
  await sort.getByTestId("axis-sort-reserve").getByTestId(`axis-sort-photo-${id("p2")}`).click();
  await page.keyboard.press("n");
  const beyond = sort.getByTestId("axis-sort-beyond");
  // VP is not set yet: its level first, then the strain
  await beyond.getByTestId("axis-sort-beyond-VP-2").click();
  await expect(beyond.getByTestId("axis-sort-beyond-UP-3")).toHaveCount(0);
  await beyond.getByTestId("axis-sort-beyond-UP-2").click();
  await expect.poll(() => level("p2", "UP")).toEqual({ ordinal: 2, byRule: false });
  expect(await level("p2", "VP")).toEqual({ ordinal: 2, byRule: false });
  // its Z stays stored, not counted
  expect(await level("p2", "Z")).toEqual({ ordinal: 1, byRule: false });
  await expect(sort.getByTestId("axis-sort-beyond-range")).toContainText("2 photos beyond Z");
  await expect(sort.getByTestId("axis-sort-reserve").getByTestId(`axis-sort-photo-${id("p2")}`)).toHaveCount(0);
  // the basket shows its photos with their strain
  await expect(beyond.getByTestId(`axis-sort-beyond-photo-${id("p2")}`)).toContainText("UP 2");
  await expect(beyond.getByTestId("axis-sort-beyond-count")).toContainText("2");
});

test("n.a. on Z without a reason yet: parked in this browser, back by ⌫, nothing stored", async ({ page }) => {
  test.skip(media.length < 4, "needs four library photos");
  // p3 holds Z 3 from the pin test
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.getByTestId("calibration-mode-sort").click();
  const sort = page.getByTestId("axis-sort");
  await sort.getByTestId("axis-sort-tab-Z").click();
  await sort.getByTestId("axis-sort-include-sorted").check();
  const reserve = sort.getByTestId("axis-sort-reserve");
  const beyond = sort.getByTestId("axis-sort-beyond");
  await reserve.getByTestId(`axis-sort-photo-${id("p3")}`).click();
  await page.keyboard.press("n");
  await beyond.getByTestId("axis-sort-beyond-park").click();
  await expect(reserve.getByTestId(`axis-sort-photo-${id("p3")}`)).toHaveCount(0);
  await expect(beyond.getByTestId(`axis-sort-beyond-photo-${id("p3")}`)).toContainText("?");
  await expect(sort.getByTestId("axis-sort-beyond-range")).toContainText("1 parked");
  // nothing stored: Z and the strain stay as they were
  expect(await level("p3", "Z")).toEqual({ ordinal: 3, byRule: false });
  expect((await level("p3", "UP"))?.ordinal ?? 0).toBeLessThan(2);
  // kept across a reload (this browser)
  await page.reload();
  // the page remembers round 4 and the sort workspace
  await expect(sort).toBeVisible();
  await sort.getByTestId("axis-sort-tab-Z").click();
  await sort.getByTestId("axis-sort-include-sorted").check();
  await expect(beyond.getByTestId(`axis-sort-beyond-photo-${id("p3")}`)).toContainText("?");
  // a click asks the reason; ⌫ takes it back into the reserve
  await beyond.getByTestId(`axis-sort-beyond-photo-${id("p3")}`).click();
  await expect(beyond.getByTestId("axis-sort-beyond-park")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Backspace");
  await expect(reserve.getByTestId(`axis-sort-photo-${id("p3")}`)).toBeVisible();
  await expect(beyond.getByTestId(`axis-sort-beyond-photo-${id("p3")}`)).toHaveCount(0);
  expect(await level("p3", "Z")).toEqual({ ordinal: 3, byRule: false });
});
