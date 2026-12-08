/**
 * Exposure × Details always stored (2026-12-08): photo acts saved without a pair took the strand's default at read
 * time, so a new default moved them. This writes each such act the pair its strand's default holds NOW — its value
 * stays exactly as it is; from then on a change of the default moves nothing already rated. Acts on a strand without
 * a matrix are left alone. Idempotent.
 *
 *     npx tsx scripts/intensity-presentation-fill.ts xpulse            # dry run
 *     npx tsx scripts/intensity-presentation-fill.ts xpulse --apply
 *     npx tsx scripts/intensity-presentation-fill.ts --dev [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");
if (!TENANT) {
  console.error("usage: npx tsx scripts/intensity-presentation-fill.ts <tenant> [--apply] | --dev [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  await runWithTenant(TENANT, async () => {
    const strands = await prisma.intensityStrand.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, sphere: true, name: true, matrix: true, defaultExposure: true, defaultDetails: true },
    });
    const withMatrix = strands.filter((s) => Array.isArray(s.matrix));
    console.log(`# Exposure × Details fill — ${TENANT} — ${apply ? "APPLIED" : "dry run (nothing changed)"}\n`);
    let total = 0;
    for (const s of withMatrix) {
      const open = { strandId: s.id, OR: [{ exposure: null }, { details: null }] };
      const n = await prisma.photoAct.count({ where: open });
      if (!n) continue;
      total += n;
      console.log(`- ${s.sphere} · ${s.name}: ${n} act(s) → default E${s.defaultExposure} × D${s.defaultDetails}`);
      if (apply) {
        await prisma.photoAct.updateMany({ where: { strandId: s.id, exposure: null }, data: { exposure: s.defaultExposure } });
        await prisma.photoAct.updateMany({ where: { strandId: s.id, details: null }, data: { details: s.defaultDetails } });
      }
    }
    console.log(`\n${total} act(s) ${apply ? "filled" : "to fill"}.`);
    if (apply && total) {
      const written = await recomputeSphereValues();
      console.log(`Value cache recomputed: ${written} value(s) changed (expected 0).`);
    }
  });
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
