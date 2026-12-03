/**
 * "In set" derived from the photos (2026-12-02, grilling round 3 — U2): an act
 * counts in a set when linked to one of its photos, or to no photo at all. The
 * manual "not in set" switch (SetActExclusion) is retired. This report lists
 * every row it left behind, read only:
 *
 *   - redundant — the act's photos are all in other sets: the rule leaves it
 *     out anyway, nothing changes when the row goes;
 *   - conflict · photo here — linked to a photo of this set: the rule counts it;
 *   - conflict · no photo — linked to no photo: the rule counts it everywhere.
 *
 * A conflict changes a value when the tables go: unlink the photo (or link the
 * act's photos in the set it belongs to) before the drop, or accept it.
 * Also counts the ticks still carrying a preset (they keep their value).
 *
 *     npx tsx scripts/intensity-in-set-report.ts xpulse
 *     npx tsx scripts/intensity-in-set-report.ts pulse
 *     npx tsx scripts/intensity-in-set-report.ts --dev
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");
if (!TENANT) {
  console.error("usage: npx tsx scripts/intensity-in-set-report.ts <tenant> | --dev");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });

type Row = { setTitle: string; person: string; act: string; value: number; photos: number; here: number };

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  await runWithTenant(TENANT, async () => {
    const rows = await prisma.$queryRaw<Row[]>`
      SELECT s.title AS "setTitle",
             COALESCE((SELECT pa.name FROM "PersonAlias" pa WHERE pa."personId" = p.id AND pa."isCommon" LIMIT 1), p.id) || ' (' || p."icgId" || ')' AS person,
             a.name AS act, a.level::float8 AS value,
             (SELECT count(*)::int FROM "ContributionActMedia" ev WHERE ev."contributionActId" = ca.id) AS photos,
             (SELECT count(*)::int FROM "ContributionActMedia" ev JOIN "SetMediaItem" sm ON sm."mediaItemId" = ev."mediaItemId"
               WHERE ev."contributionActId" = ca.id AND sm."setId" = x."setId") AS here
        FROM "SetActExclusion" x
        JOIN "Set" s ON s.id = x."setId"
        JOIN "ContributionAct" ca ON ca.id = x."contributionActId"
        JOIN "IntensityAct" a ON a.id = ca."actId"
        JOIN "SessionContribution" sc ON sc.id = ca."contributionId"
        JOIN "Person" p ON p.id = sc."personId"
       ORDER BY s.title, person, a.level DESC`;
    const presetTicks = (await prisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM "ContributionAct" WHERE "presetId" IS NOT NULL`)[0]?.n ?? 0;
    const presets = (await prisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM "IntensityPreset"`)[0]?.n ?? 0;

    const kind = (r: Row) => (r.photos > 0 && r.here === 0 ? "redundant" : r.here > 0 ? "conflict · photo here" : "conflict · no photo");
    const conflicts = rows.filter((r) => kind(r) !== "redundant");
    console.log(`# "Not in set" rows on ${TENANT} — ${new Date().toISOString().slice(0, 16)}\n`);
    console.log(`${rows.length} rows: ${rows.length - conflicts.length} redundant, ${conflicts.length} conflicts.\n`);
    for (const r of conflicts) {
      console.log(`- ${kind(r)} — ${r.setTitle} · ${r.person} · ${r.act} (level ${r.value}; ${r.photos} photo${r.photos === 1 ? "" : "s"}, ${r.here} in this set)`);
    }
    if (conflicts.length === 0) console.log("No conflicts — dropping the table changes no value.");
    console.log(`\nPresets: ${presets} in the catalog; ${presetTicks} ticks still name one (they keep their value).`);
  });
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
