import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Scale calibration — sort by axis (2026-12-28). One axis at a time: photos laid into a bucket per level by key or by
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
// tall enough that the whole bucket and its levels are in view for the drag
test.use({ viewport: { width: 1280, height: 1400 } });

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
    ["UP", "Strain at the pussy", ["none", "light"]],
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

test("sort by axis: keys and drag, rule values apart, targets, gaps, the card", async ({ page }) => {
  test.skip(media.length < 4, "needs four library photos");
  await page.goto("/atlas/intensity/calibration");
  await page.getByTestId("calibration-round-4").click();
  await page.getByTestId("calibration-mode-sort").click();
  await page.getByTestId("axis-sort-tab-Z").click();
  const sort = page.getByTestId("axis-sort");
  const photo = (p: string) => sort.getByTestId(`axis-sort-photo-${id(p)}`);
  await expect(sort.getByTestId("axis-sort-rest").getByRole("button", { name: /Photo/ })).toHaveCount(3);
  await expect(sort.getByTestId("axis-sort-bucket-3")).toContainText("shown");
  await expect(sort.getByTestId("axis-sort-bucket-3").getByTestId(`axis-sort-photo-${id("p0")}`)).toBeVisible();

  // a key puts the chosen photo into that level — the user's own
  await photo("p1").click();
  await page.keyboard.press("4");
  await expect.poll(() => level("p1", "Z")).toEqual({ ordinal: 4, byRule: false });
  await expect(sort.getByTestId("axis-sort-count-4")).toHaveText("1 /");

  // Z 1: the rules set VP / VA 0 and their strain 0 — marked
  // the next photo of the strip is chosen at once
  await expect(photo("p2")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("1");
  await expect.poll(() => level("p2", "VP")).toEqual({ ordinal: 0, byRule: true });
  expect(await level("p2", "UA")).toEqual({ ordinal: 0, byRule: true });
  expect(await level("p2", "Z")).toEqual({ ordinal: 1, byRule: false });

  await page.getByTestId("axis-sort-tab-VP").click();
  const bucket0 = sort.getByTestId("axis-sort-bucket-0");
  await expect(bucket0.getByTestId(`axis-sort-photo-${id("p2")}`)).toHaveAttribute("data-rule", "1");
  await expect(bucket0).toContainText("+1 by rule");
  // the chosen photos without VP come first: p0 and p1
  await expect(sort.getByTestId("axis-sort-open").getByRole("button", { name: /Photo/ })).toHaveCount(2);

  // putting it into the same level makes it the user's own; Backspace takes it away — the rule fills again
  await photo("p2").click();
  await page.keyboard.press("0");
  await expect.poll(() => level("p2", "VP")).toEqual({ ordinal: 0, byRule: false });
  await expect(photo("p2")).not.toHaveAttribute("data-rule", "1");
  await page.keyboard.press("Backspace");
  await expect.poll(() => level("p2", "VP")).toEqual({ ordinal: 0, byRule: true });

  // drag p1 into VP 2
  const from = (await photo("p1").boundingBox())!;
  const to = (await sort.getByTestId("axis-sort-bucket-2").boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 20, from.y + from.height / 2 + 20, { steps: 5 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => level("p1", "VP")).toEqual({ ordinal: 2, byRule: false });
  // Ctrl+Z takes it back
  await expect(page.getByTestId("axis-sort-undo-line")).toContainText("VP –→2");
  await page.keyboard.press("Control+z");
  await expect.poll(() => level("p1", "VP")).toBeNull();

  // a level's target is saved
  const target = sort.getByLabel("Target of VP 2");
  await target.fill("2");
  await target.blur();
  await expect.poll(async () => (await db.query(`SELECT target FROM "ScaleLevel" WHERE id = $1`, [id("VP2")])).rows[0].target).toBe(2);

  // gaps: every chosen photo misses something; a chip opens that axis
  await page.getByTestId("axis-sort-tab-gaps").click();
  const gaps = page.getByTestId("axis-sort-gaps");
  await expect(gaps.getByTestId(`axis-sort-gap-${id("p2")}`)).toContainText("E");
  await expect(gaps.getByTestId(`axis-sort-gap-${id("p2")}`)).not.toContainText("VP");
  await gaps.getByTestId(`axis-sort-gap-${id("p1")}`).getByRole("button", { name: "VP" }).click();
  await expect(page.getByTestId("axis-sort-tab-VP")).toHaveAttribute("aria-selected", "true");

  // Enter opens the chosen photo on the card — the rule value is marked there, "not set" is a choice
  await photo("p2").click();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("calibration-placement-card")).toBeVisible();
  await expect(page.getByTestId("calibration-rule-UP")).toBeVisible();
  await expect(page.getByTestId("calibration-level-E")).toHaveValue("");
});
