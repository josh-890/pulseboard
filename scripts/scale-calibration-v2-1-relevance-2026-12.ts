/**
 * Scale calibration v2.1 — VP / VA only where the region matters (2026-12-24, with the user,
 * docs/intensity-scale-calibration.md): an opening is graded when the pose is there to show it (Z ≥ 3) or something
 * happens at it (UP / UA); seen only by the way (Z ≤ 2, nothing there) it stays 0 — Z and E carry that sight. In
 * "v2.1 · 2026-12" level 0 of VP and VA is named "not in view / not relevant …"; no renumbering, no level of any photo,
 * item or judgment changes. Only data. Dry run by default; idempotent.
 *
 *     npx tsx scripts/scale-calibration-v2-1-relevance-2026-12.ts <tenant|default> [--apply]
 */
import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scale-calibration-v2-1-relevance-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const VERSION = "v2.1 · 2026-12";

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { VP_LEVELS, VA_LEVELS } = await import("../src/lib/scale-anchors");
  const NAME: Record<string, string> = { VP: VP_LEVELS[0], VA: VA_LEVELS[0] };

  const run = async () => {
    const changes: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        for (const key of ["VP", "VA"]) {
          const l = await tx.scaleLevel.findFirst({
            where: { ordinal: 0, attribute: { key, version: { name: VERSION } } },
            select: { id: true, name: true },
          });
          if (!l) { changes.push(`no ${key} 0 in "${VERSION}" — skipped`); continue; }
          if (l.name === NAME[key]) continue;
          await tx.scaleLevel.update({ where: { id: l.id }, data: { name: NAME[key] } });
          changes.push(`${key}0: "${l.name}" → "${NAME[key]}"`);
        }
        if (!changes.length) changes.push("already up to date");
        if (!apply) throw new DryRun();
      });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    console.log(`# Scale calibration v2.1 VP / VA relevance — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
