/**
 * Scale calibration v2.1 — Z becomes "Address" (2026-12-28, with the user, docs/intensity-scale-calibration.md): her
 * intention to show (film theory: to-be-looked-at-ness — the picture addresses the viewer), read from her signs only
 * (orientation, arrangement, gaze, hands, holding) — not how much is seen (VP / VA), not how extreme the pose is (M),
 * not the crop (Details). 0 covered or not relevant · 1 hinted · 2 visible · 3 shown · 4 presented · 5 flaunted.
 * In "v2.1 · 2026-12" Z's name, description and the short names of Z0–Z5; no renumbering — every placed photo, item
 * and judgment keeps its level. Only data. Dry run by default; idempotent.
 *
 *     npx tsx scripts/scale-calibration-v2-1-address-2026-12.ts <tenant|default> [--apply]
 */
import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scale-calibration-v2-1-address-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const VERSION = "v2.1 · 2026-12";
const NAME = "Address";
const DESCRIPTION =
  "How strongly she turns her private parts to the viewer — her intention to show, read from her signs (orientation, arrangement, gaze, hands, holding); not how much is seen (VP / VA), not how extreme the pose is (M), not the crop (Details)";
const NAMES: Record<number, string> = {
  0: "covered or not relevant: still under clothing, or not in the frame",
  1: "hinted: bare, but hidden by her own pose or its angle",
  2: "visible: part of an (almost) natural pose, her address is elsewhere",
  3: "shown: she lets them be seen on purpose, sharing her address with face or body",
  4: "presented: the point of her pose, a further sign points there",
  5: "flaunted: every sign points there, shown off without reserve",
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
          select: { id: true, name: true, description: true, levels: { select: { id: true, ordinal: true, name: true, _count: { select: { profiles: true } } }, orderBy: { ordinal: "asc" } } },
        });
        if (!z) { changes.push(`no Z in "${VERSION}" — nothing to do`); throw new DryRun(); }
        if (z.levels.length !== 6) throw new Error(`Z has ${z.levels.length} levels, expected 6`);
        if (z.name !== NAME) {
          await tx.scaleAttribute.update({ where: { id: z.id }, data: { name: NAME } });
          changes.push(`Z name: "${z.name}" → "${NAME}"`);
        }
        if (z.description !== DESCRIPTION) {
          await tx.scaleAttribute.update({ where: { id: z.id }, data: { description: DESCRIPTION } });
          changes.push(`Z description: "${z.description}" → "${DESCRIPTION}"`);
        }
        for (const l of z.levels) {
          const name = NAMES[l.ordinal];
          if (!name || l.name === name) continue;
          await tx.scaleLevel.update({ where: { id: l.id }, data: { name } });
          changes.push(`Z${l.ordinal}: "${l.name}" → "${name}" (${l._count.profiles} profile(s) keep it)`);
        }
        if (!changes.length) changes.push("already up to date");
        if (!apply) throw new DryRun();
      });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    console.log(`# Scale calibration v2.1 Z → Address — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
