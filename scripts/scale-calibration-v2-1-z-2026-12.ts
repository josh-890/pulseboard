/**
 * Scale calibration v2.1 — Z re-cut by how far the pose is about the region (2026-12-23, with the user,
 * docs/intensity-scale-calibration.md): 2 incidental (the pose is for something else) · 3 shown (the pose is there to show
 * it) · 4 presented (laid open) — beyond showing, she offers it, the body arranged for it · 5 maximal display — the
 * offering pushed to the limit. In "v2.1 · 2026-12" the short names of Z2–Z5 and Z's description; 0 and 1 stay, no
 * renumbering — every placed photo, item and judgment keeps its level. Only data. Dry run by default; idempotent.
 *
 *     npx tsx scripts/scale-calibration-v2-1-z-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scale-calibration-v2-1-z-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const VERSION = "v2.1 · 2026-12";
const DESCRIPTION = "How far the pose is about them: by the way · shown · offered · offered to the limit — read from the picture (her effort is M; the closeness of the lens is not Z)";
const NAMES: Record<number, string> = {
  2: "incidental: visible, the pose is for something else",
  3: "shown: the pose is there to show it",
  4: "presented (laid open): beyond showing — she offers it; the body is arranged for it",
  5: "maximal display: the offering pushed to the limit",
};

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");

  const run = async () => {
    const changes: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const z = await tx.scaleAttribute.findFirst({
          where: { key: "Z", version: { name: VERSION } },
          select: { id: true, description: true, levels: { select: { id: true, ordinal: true, name: true, _count: { select: { profiles: true } } }, orderBy: { ordinal: "asc" } } },
        });
        if (!z) { changes.push(`no Z in "${VERSION}" — nothing to do`); throw new DryRun(); }
        if (z.levels.length !== 6) throw new Error(`Z has ${z.levels.length} levels, expected 6`);
        for (const l of z.levels) {
          const name = NAMES[l.ordinal];
          if (!name || l.name === name) continue;
          await tx.scaleLevel.update({ where: { id: l.id }, data: { name } });
          changes.push(`Z${l.ordinal}: "${l.name}" → "${name}" (${l._count.profiles} profile(s) keep it)`);
        }
        if (z.description !== DESCRIPTION) {
          await tx.scaleAttribute.update({ where: { id: z.id }, data: { description: DESCRIPTION } });
          changes.push(`Z description: "${z.description}" → "${DESCRIPTION}"`);
        }
        if (!changes.length) changes.push("already up to date");
        if (!apply) throw new DryRun();
      });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    console.log(`# Scale calibration v2.1 Z re-cut — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    for (const c of changes) console.log(`- ${c}`);
  };

  if (TENANT === "default") await run();
  else await runWithTenant(TENANT, run);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
