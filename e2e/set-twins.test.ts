import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Family in the set's hero (2026-12-03): people recorded in the Connections as
// Twin, Sibling or Parent / Child stand side by side in the cast rail, joined by
// a sign — ⚢ twins, ♀♀ sisters, two profiles for mother & daughter (the words on hover).

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const SET = `e2e-set-tw-${RUN}`;
// Rail order as credited: A, C, E, B, D, F — the bonds pull B next to A, D next to C, F next to E
const P = ["a", "c", "e", "b", "d", "f", "g", "h"].map((k) => ({ k, id: `e2e-person-tw${k}-${RUN}`, icg: `E2E-TW${k}-${RUN}`.toUpperCase(), name: `Tw ${k.toUpperCase()} ${RUN}` }));
const by = (k: string) => P.find((p) => p.k === k)!;
const BONDS: [string, string, string][] = [
  ["a", "b", "twin"],
  ["c", "d", "sibling"],
  ["e", "f", "parent"], // f is e's parent → daughter first: the silhouette as drawn
  ["g", "h", "child"], // h is g's child → mother first: mirrored
];

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "Set" (id, title, type, "updatedAt") VALUES ($1, $2, 'photo', now())`, [SET, `Tw set ${RUN}`]);
  for (const p of P) {
    await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [p.id, p.icg]);
    await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${p.id}-a`, p.id, p.name]);
    await db.query(`INSERT INTO "SetParticipant" ("setId", "personId", "roleDefinitionId") VALUES ($1, $2, 'crd_model')`, [SET, p.id]);
  }
  for (const [x, y, slug] of BONDS) {
    const role = (await db.query<{ id: string }>(`SELECT id FROM "RelationshipRole" WHERE slug = $1`, [slug])).rows[0]!.id;
    await db.query(`INSERT INTO "PersonRelationship" (id, "personId", "toPersonId", "roleId") VALUES ($1, $2, $3, $4)`, [`e2e-rel-tw${x}${y}-${RUN}`, by(x).id, by(y).id, role]);
  }
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "PersonRelationship" WHERE id LIKE $1`, [`e2e-rel-tw%-${RUN}`]);
  await db.query(`DELETE FROM "SetParticipant" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "Set" WHERE id = $1`, [SET]);
  for (const p of P) {
    await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [p.id]);
    await db.query(`DELETE FROM "Person" WHERE id = $1`, [p.id]);
  }
  await db.end();
});

test("family stands side by side in the hero's cast rail, joined by a sign per bond", async ({ page }) => {
  await page.goto(`/sets/${SET}`);
  await expect(page.getByTestId("cast-bond")).toHaveCount(4);
  const rail = await page
    .locator(`a[href^="/people/e2e-person-tw"], [data-testid="cast-bond"]`)
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-bond") ?? e.getAttribute("data-trail-name") ?? ""));
  const n = (k: string) => by(k).name;
  expect(rail).toEqual([n("a"), "twin", n("b"), n("c"), "sibling", n("d"), n("e"), "parent", n("f"), n("g"), "parent", n("h")]);
  await expect(page.locator('[data-bond="twin"]')).toHaveText("⚢");
  await expect(page.locator('[data-bond="sibling"]')).toHaveAttribute("aria-label", new RegExp(`^Sisters: `));
  const parents = page.locator('[data-bond="parent"]');
  await expect(parents.first()).toHaveAttribute("aria-label", new RegExp(`^Mother & daughter: `));
  await expect(parents.first()).toHaveAttribute("data-parent-first", "false");
  await expect(parents.first().locator(".mask-mother-daughter")).not.toHaveClass(/-scale-x-100/);
  await expect(parents.nth(1)).toHaveAttribute("data-parent-first", "true");
  await expect(parents.nth(1).locator(".mask-mother-daughter")).toHaveClass(/-scale-x-100/);
  await page.screenshot({ path: `test-results/set-family-${RUN}.png`, clip: { x: 260, y: 120, width: 1200, height: 260 } });
});
