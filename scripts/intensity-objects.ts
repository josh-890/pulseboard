/**
 * Objects (ADR-0036 amendment 2026-12-07): seeds the object catalogue (groups, the researched objects, the scale),
 * turns the Means options of Openings and Stimulation and the Penetration fillings into objects, rewrites the
 * presets, grades the anus per strand (no longer +1.5 everywhere) and adds the "Anal focus" toggles.
 *
 * The dry run does everything inside a transaction and rolls it back, so its report — every act whose value
 * changes — is exactly what --apply will do. After --apply the value cache is written again.
 *
 *     npx tsx scripts/intensity-objects.ts xpulse            # dry run
 *     npx tsx scripts/intensity-objects.ts xpulse --apply
 *     npx tsx scripts/intensity-objects.ts --dev [--apply]
 *
 * After a backup; when no rating is going on.
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");
if (!TENANT) {
  console.error("usage: npx tsx scripts/intensity-objects.ts <tenant> [--apply] | --dev [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });

class DryRun extends Error {}

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { migrateObjects } = await import("../src/lib/services/intensity-objects-migration");
  const { recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  type Report = Awaited<ReturnType<typeof migrateObjects>>;
  await runWithTenant(TENANT, async () => {
    let report: Report | null = null;
    try {
      await prisma.$transaction(
        async (tx) => {
          report = await migrateObjects(tx);
          if (!apply) throw new DryRun();
        },
        { timeout: 900_000, maxWait: 30_000 },
      );
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    const r = report as Report | null;
    if (!r) return;
    if (apply) await recomputeSphereValues();
    console.log(`# Objects — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"} — ${new Date().toISOString().slice(0, 16)}\n`);
    const list = (title: string, rows: string[], max = Infinity) => {
      console.log(`## ${title} (${rows.length})\n`);
      for (const x of rows.slice(0, max)) console.log(`- ${x}`);
      if (rows.length > max) console.log(`- … ${rows.length - max} more`);
      if (rows.length === 0) console.log("—");
      console.log("");
    };
    console.log(`- Groups created: ${r.groups}\n- Objects created: ${r.objects}\n- Strands taking an object: ${r.objectStrands.join(", ") || "—"}\n`);
    list("Means → object", r.means);
    list("Fillings → object", r.fills);
    list("Presets rewritten", r.presets);
    list("Anus graded", r.anus);
    list("Anal focus added", r.focus);
    list("Problems", r.problems);
    list(`Values that change — biggest first`, r.changes, 60);
    if (!apply) console.log("Nothing was changed — run with --apply.");
  });
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
