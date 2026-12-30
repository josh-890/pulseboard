import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Shopping List (2026-12-30): one group per channel — ★ groups first, then the most open sets; inside, ★ first, then
// by date; "Bought" greys a set and sends it to the end of its group; an open set with an archive proposal shows
// "In the archive already?", Confirm settles it ("Recently done"); the chips filter; ★ is set on the row.
// Staged view: the Channel filter picks several channels.
// Own channels, staged sets, archive folder and link (removed afterwards).

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const id = (s: string) => `ce2eshop${RUN}${s}`;
const A = `E2E Shop A ${RUN}`;
const B = `E2E Shop B ${RUN}`;
const STAR = `E2E Shop Star ${RUN}`;

test.describe.configure({ mode: "serial", timeout: 90_000 });

const row = (q: { rows: Record<string, unknown>[] }) => q.rows[0] ?? {};
const stateOf = async (s: string) =>
  row(await db.query(`SELECT "mediaQueueAt", "mediaPriority", "purchasedAt", "shoppingDoneAt" FROM staging_set WHERE id = $1`, [id(s)]));

test.beforeAll(async () => {
  await db.connect();
  for (const [c, name] of [["ca", A], ["cb", B], ["cs", STAR]]) {
    await db.query(`INSERT INTO "Channel" (id, name, "shortName") VALUES ($1, $2, $3)`, [id(c), name, `E${c}${RUN}`]);
  }
  // A: three open, one ★; Star: one ★; B: one, with an archive proposal → A (★, 3) · Star (★, 1) · B
  const sets: [string, string, string, string, number | null][] = [
    ["a1", "ca", `Alpha late ${RUN}`, "2021-05-01", null],
    ["a2", "ca", `Alpha early ${RUN}`, "2020-01-01", null],
    ["a3", "ca", `Alpha starred ${RUN}`, "2022-01-01", 1],
    ["b1", "cb", `Beta in archive ${RUN}`, "2019-01-01", null],
    ["s1", "cs", `Star only ${RUN}`, "2018-01-01", 1],
  ];
  for (const [s, c, title, date, prio] of sets) {
    await db.query(
      `INSERT INTO staging_set (id, title, "titleNorm", "channelName", "channelId", "releaseDate", "isVideo", status, "imageCount", "mediaQueueAt", "mediaPriority", "updatedAt")
       VALUES ($1, $2, lower($2), $3, $4, $5, false, 'PENDING', 50, now(), $6, now())`,
      [id(s), title, c, id(c), date, prio],
    );
  }
  await db.query(
    `INSERT INTO archive_folder (id, "fullPath", "folderName", "isVideo", "scannedAt", tenant, "fileCount", "archiveKey")
     VALUES ($1, $2, $3, false, now(), 'default', 50, $1)`,
    [id("f1"), `X:\\e2e-shop-${RUN}\\folder`, `e2e-shop-${RUN}`],
  );
  await db.query(
    `INSERT INTO "ArchiveLink" (id, "archiveFolderId", "stagingSetId", status, confidence, tenant) VALUES ($1, $2, $3, 'SUGGESTED', 'HIGH', 'default')`,
    [id("l1"), id("f1"), id("b1")],
  );
});

test.afterAll(async () => {
  const ss = ["a1", "a2", "a3", "b1", "s1"].map(id);
  await db.query(`DELETE FROM "ArchiveLink" WHERE "archiveFolderId" = $1 OR "stagingSetId" = ANY($2)`, [id("f1"), ss]);
  await db.query(`DELETE FROM archive_folder WHERE id = $1`, [id("f1")]);
  await db.query(`DELETE FROM staging_set WHERE id = ANY($1)`, [ss]);
  await db.query(`DELETE FROM "Channel" WHERE id = ANY($1)`, [["ca", "cb", "cs"].map(id)]);
  await db.end();
});

test("grouped by channel, ★, bought, archive proposal settles, chips filter", async ({ page }) => {
  await page.goto("/shopping-list");

  // group order among ours: A (★, 3 open) · Star (★, 1) · B (no ★)
  const ours = await page
    .locator('section[data-testid^="shopping-group-E2E Shop"]')
    .evaluateAll((els, run) => els.map((e) => e.getAttribute("data-testid")!).filter((t) => t.endsWith(run as string)), RUN);
  expect(ours).toEqual([`shopping-group-${A}`, `shopping-group-${STAR}`, `shopping-group-${B}`]);

  // inside A: ★ first, then by date
  const groupA = page.getByTestId(`shopping-group-${A}`);
  const order = () => groupA.locator("li[data-testid^=shopping-row-]").evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
  expect(await order()).toEqual([`shopping-row-${id("a3")}`, `shopping-row-${id("a2")}`, `shopping-row-${id("a1")}`]);
  await expect(groupA.getByTestId("shopping-group-counts")).toContainText("3 open · 150 images");

  // ★ on a2: stored, and a2 stays above a1
  await page.getByTestId(`shopping-row-${id("a2")}`).getByTestId("shopping-star").click();
  await expect.poll(async () => (await stateOf("a2")).mediaPriority).toBe(1);

  // bought: a3 greys and sinks to the end, counted as bought
  await page.getByTestId(`shopping-row-${id("a3")}`).getByTestId("shopping-bought").click();
  await expect.poll(async () => (await stateOf("a3")).purchasedAt).not.toBeNull();
  await expect(page.getByTestId(`shopping-row-${id("a3")}`)).toHaveAttribute("data-bought", "true");
  expect(await order()).toEqual([`shopping-row-${id("a2")}`, `shopping-row-${id("a1")}`, `shopping-row-${id("a3")}`]);
  await expect(groupA.getByTestId("shopping-group-counts")).toContainText("2 open · 1 bought");

  // an open set with a proposal: "In the archive already?" → Confirm → done
  const b1 = page.getByTestId(`shopping-row-${id("b1")}`);
  await expect(b1.getByTestId("shopping-suggestion")).toHaveCount(0);
  await b1.getByTestId("shopping-in-archive").click();
  await expect(b1.getByTestId("shopping-suggestion")).toContainText(`e2e-shop-${RUN}`);
  await b1.getByRole("button", { name: "Confirm" }).click();
  await expect(b1).toHaveCount(0);
  await expect.poll(async () => (await stateOf("b1")).shoppingDoneAt).not.toBeNull();
  expect((await stateOf("b1")).mediaQueueAt).toBeNull();
  await page.getByTestId("shopping-done").getByRole("button").first().click();
  await expect(page.getByTestId(`shopping-done-${id("b1")}`)).toBeVisible();

  // after a reload the state holds: a3 still bought, b1 under Recently done
  await page.reload();
  await expect(page.getByTestId(`shopping-row-${id("a3")}`)).toHaveAttribute("data-bought", "true");
  await expect(page.getByTestId(`shopping-row-${id("b1")}`)).toHaveCount(0);

  // a chip shows only its channel
  await page.getByTestId(`shopping-chip-${STAR}`).click();
  await expect(page.getByTestId(`shopping-group-${STAR}`)).toBeVisible();
  await expect(page.getByTestId(`shopping-group-${A}`)).toHaveCount(0);
});

test("staged view: the Channel filter picks several channels", async ({ page }) => {
  await page.goto("/staging-sets");
  await page.getByTestId("staging-channel-filter").click();
  await page.getByPlaceholder("Find a channel…").fill(`E2E Shop`);
  await page.getByTestId(`staging-channel-option-${A}`).click();
  await page.getByTestId(`staging-channel-option-${STAR}`).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: `Remove channel filter ${A}` })).toBeVisible();
  await expect(page.getByRole("button", { name: `Remove channel filter ${STAR}` })).toBeVisible();
  await expect(page.getByText(`Alpha late ${RUN}`, { exact: true })).toBeVisible();
  await expect(page.getByText(`Star only ${RUN}`, { exact: true })).toBeVisible();
  await expect(page.getByText(`Beta in archive ${RUN}`, { exact: true })).toHaveCount(0);
  // leave the browser's filters clean
  await page.getByRole("button", { name: `Remove channel filter ${A}` }).click();
  await page.getByRole("button", { name: `Remove channel filter ${STAR}` }).click();
});
