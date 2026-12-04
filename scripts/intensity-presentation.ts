/**
 * Presentation (2026-12-04, intensity round 4): the ladders get their Exposure ×
 * Details matrix and anchors, Display / Hand / Body limit a Region group (Anal →
 * Anus, Both and Delta at the same points), Framing marks become Details sizes
 * (Close-up → XL, Macro → XXL), Pose marks a provisional, value-neutral Exposure
 * grade (the one whose M cell is nearest the old pose points; unchecked, for the
 * Atlas list) and the tag spread-legs on the photo; then the Pose and Framing groups go.
 *
 * The dry run does everything inside a transaction and rolls it back, so its
 * report — every act whose value changes — is exactly what --apply will do.
 *
 *     npx tsx scripts/intensity-presentation.ts xpulse            # dry run
 *     npx tsx scripts/intensity-presentation.ts xpulse --apply
 *     npx tsx scripts/intensity-presentation.ts --dev [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");
if (!TENANT) {
  console.error("usage: npx tsx scripts/intensity-presentation.ts <tenant> [--apply] | --dev [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });

class DryRun extends Error {}

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { migratePresentation } = await import("../src/lib/services/intensity-presentation-migration");
  type Report = Awaited<ReturnType<typeof migratePresentation>>;
  await runWithTenant(TENANT, async () => {
    let report: Report | null = null;
    try {
      await prisma.$transaction(
        async (tx) => {
          report = await migratePresentation(tx);
          if (!apply) throw new DryRun();
        },
        { timeout: 600_000, maxWait: 30_000 },
      );
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    const r = report as Report | null;
    if (!r) return;
    console.log(`# Presentation — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"} — ${new Date().toISOString().slice(0, 16)}\n`);
    const list = (title: string, rows: string[]) => {
      console.log(`## ${title} (${rows.length})\n`);
      for (const x of rows) console.log(`- ${x}`);
      if (rows.length === 0) console.log("—");
      console.log("");
    };
    list("Ladders with presentation", r.ladders);
    list("Acts with anchors of their own", r.acts);
    list("Region groups", r.regions);
    console.log(`## Marks\n\n- Framing → Details: ${r.details}\n- Pose → Exposure (unchecked): ${r.exposure}\n- Tags written to photos: ${r.tags}\n- Pose / Framing groups removed: ${r.groupsDropped}\n`);
    list("Pose / Framing ticked without a photo — they go", r.loose);
    list("Values that change", r.changes);
    if (!apply) console.log("Nothing was changed — run with --apply.");
  });
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
