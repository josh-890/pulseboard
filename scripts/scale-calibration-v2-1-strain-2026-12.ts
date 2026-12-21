/**
 * Scale calibration v2.1 — U Strain re-cut (2026-12-21, with the user, docs/intensity-scale-calibration.md §11): VP / VA
 * only say what is seen, so how it is reached — fingers helping, pull, something inside — is the strain. U is the load
 * on the tissue whatever causes it; each level names the way from outside and from inside. The ordinals stay, so no
 * recode: only U's description and level names change in "v2.1 · 2026-12". Photos where fingers help and U was set to 0
 * are re-set by hand on the page. Only data. Dry run by default.
 *
 *     npx tsx scripts/scale-calibration-v2-1-strain-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";
import { U_LEVELS } from "../src/lib/scale-strain";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scale-calibration-v2-1-strain-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const VERSION = "v2.1 · 2026-12";
const DESCRIPTION =
  "The load on the tissue, whatever causes it — from outside (holding open, pull, clamps, weight) or inside (something enters); the pose alone is no strain";

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");

  const run = async () => {
    const changes: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const attr = await tx.scaleAttribute.findFirst({
          where: { key: "U", version: { name: VERSION } },
          select: { id: true, description: true, levels: { select: { id: true, ordinal: true, name: true }, orderBy: { ordinal: "asc" } } },
        });
        if (!attr) { changes.push(`no U in "${VERSION}" — nothing to do`); throw new DryRun(); }
        if (attr.levels.length !== U_LEVELS.length) throw new Error(`U has ${attr.levels.length} levels, expected ${U_LEVELS.length}`);
        if (attr.description !== DESCRIPTION) {
          await tx.scaleAttribute.update({ where: { id: attr.id }, data: { description: DESCRIPTION } });
          changes.push("U description");
        }
        for (const l of attr.levels) {
          const name = U_LEVELS[l.ordinal];
          if (l.name === name) continue;
          await tx.scaleLevel.update({ where: { id: l.id }, data: { name } });
          changes.push(`U${l.ordinal}: "${l.name}" → "${name}"`);
        }
        if (!changes.length) changes.push("already up to date");
        if (!apply) throw new DryRun();
      });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    console.log(`# Scale calibration v2.1 Strain — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
