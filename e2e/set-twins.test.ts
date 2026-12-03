import "dotenv/config";
import { test, expect } from "@playwright/test";
import { Client } from "pg";

// Twins in the set's hero (2026-12-03): recorded as Twin in the Connections,
// the two stand side by side in the cast rail, joined by ⚢ ("Twins").

const db = new Client({ connectionString: process.env.DATABASE_URL });
const RUN = Date.now().toString(36);
const SET = `e2e-set-tw-${RUN}`;
const P = ["a", "c", "b"].map((k) => ({ id: `e2e-person-tw${k}-${RUN}`, icg: `E2E-TW${k}-${RUN}`.toUpperCase(), name: `Tw ${k.toUpperCase()} ${RUN}` }));
const [A, C, B] = P as [(typeof P)[number], (typeof P)[number], (typeof P)[number]];
const REL = `e2e-rel-tw-${RUN}`;

test.beforeAll(async () => {
  await db.connect();
  await db.query(`INSERT INTO "Set" (id, title, type, "updatedAt") VALUES ($1, $2, 'photo', now())`, [SET, `Tw set ${RUN}`]);
  for (const p of P) {
    await db.query(`INSERT INTO "Person" (id, "icgId", "sexAtBirth") VALUES ($1, $2, 'female')`, [p.id, p.icg]);
    await db.query(`INSERT INTO "PersonAlias" (id, "personId", name, "isCommon") VALUES ($1, $2, $3, true)`, [`${p.id}-a`, p.id, p.name]);
    await db.query(`INSERT INTO "SetParticipant" ("setId", "personId", "roleDefinitionId") VALUES ($1, $2, 'crd_model')`, [SET, p.id]);
  }
  const twin = (await db.query<{ id: string }>(`SELECT id FROM "RelationshipRole" WHERE slug = 'twin'`)).rows[0]!.id;
  await db.query(`INSERT INTO "PersonRelationship" (id, "personId", "toPersonId", "roleId") VALUES ($1, $2, $3, $4)`, [REL, A.id, B.id, twin]);
});

test.afterAll(async () => {
  await db.query(`DELETE FROM "PersonRelationship" WHERE id = $1`, [REL]);
  await db.query(`DELETE FROM "SetParticipant" WHERE "setId" = $1`, [SET]);
  await db.query(`DELETE FROM "Set" WHERE id = $1`, [SET]);
  for (const p of P) {
    await db.query(`DELETE FROM "PersonAlias" WHERE "personId" = $1`, [p.id]);
    await db.query(`DELETE FROM "Person" WHERE id = $1`, [p.id]);
  }
  await db.end();
});

test("twins stand side by side in the hero's cast rail, joined by ⚢", async ({ page }) => {
  await page.goto(`/sets/${SET}`);
  const bond = page.getByTestId("twin-bond");
  await expect(bond).toHaveCount(1);
  await expect(bond).toHaveAttribute("aria-label", new RegExp(`Twins: Tw [AB] ${RUN} and Tw [AB] ${RUN}`));
  // The rail's order: the twins next to each other, with the bond between them
  const names = await page
    .locator(`a[href^="/people/e2e-person-tw"], [data-testid="twin-bond"]`)
    .evaluateAll((els) => els.map((e) => (e.getAttribute("data-testid") === "twin-bond" ? "⚢" : (e.getAttribute("data-trail-name") ?? ""))));
  const i = names.indexOf("⚢");
  expect([names[i - 1], names[i + 1]].sort()).toEqual([A.name, B.name].sort());
  await page.locator('[data-testid="twin-bond"]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/set-twins-${RUN}.png`, clip: { x: 260, y: 0, width: 900, height: 420 } });
});
