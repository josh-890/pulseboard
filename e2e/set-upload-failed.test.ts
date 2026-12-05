import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// A set's files that the archive upload agent could not upload (Set.archiveUploadFailed):
// the set page lists them all with their reason; Dismiss clears the list (2026-12-05).

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const SET = `e2e-set-upf-${RUN}`;
const TITLE = `Test Upload Failed ${RUN}`;
const FAILED = [
  "scan 01.tif (not uploadable: tif)",
  "img (1).jpg (not an image)",
  "notes.txt (not an image)",
  "readme",
];

test.describe.configure({ mode: "serial", timeout: 60_000 });

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "Set" (id, type, title, "archiveUploadFailed", "updatedAt") VALUES ($1, 'photo', $2, $3, now())`, [SET, TITLE, FAILED]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "Set" WHERE id = $1`, [SET]);
  await db.end();
});

test("the set page lists every file that did not upload, and Dismiss clears it", async ({ page }) => {
  await page.goto(`/sets/${SET}#upload-failed`);
  const card = page.getByTestId("set-upload-failed");
  await expect(card).toBeVisible();
  await expect(card.getByRole("heading")).toHaveText("4 files from the archive did not upload");
  const rows = card.getByRole("listitem");
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toHaveText(/scan 01\.tif\s*not uploadable: tif/);
  await expect(rows.nth(1)).toHaveText(/img \(1\)\.jpg\s*not an image/);
  await expect(rows.nth(3)).toHaveText("readme");

  await card.getByRole("button", { name: /Dismiss the failed uploads/ }).click();
  await expect(card).toHaveCount(0, { timeout: 30_000 });
  const { rows: after } = await db.query(`SELECT "archiveUploadFailed" FROM "Set" WHERE id = $1`, [SET]);
  expect(after[0].archiveUploadFailed).toEqual([]);
});
