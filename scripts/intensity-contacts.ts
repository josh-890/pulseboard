/**
 * The contact model, slice 3 (2026-12-09): turns Showing herself, Openings, On the body, Stimulation, Oral and
 * Penetration to sentences — every act and preset translated (Region, Means / object, fills, strap-on, Oral target,
 * Throat, Depth, 2nd opening, Several objects, Condom, Rough, In turn, Expelling), the replaced options taken off,
 * Anal focus moved to "a sentence at the anus".
 *
 * The dry run does everything inside a transaction and rolls it back, so its report — every act whose value
 * changes — is exactly what --apply will do. After --apply the value cache is written again.
 *
 *     npx tsx scripts/intensity-contacts.ts xpulse            # dry run
 *     npx tsx scripts/intensity-contacts.ts xpulse --apply
 *     npx tsx scripts/intensity-contacts.ts --dev [--apply]
 *
 * After a backup; when no rating is going on.
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");
if (!TENANT) {
  console.error("usage: npx tsx scripts/intensity-contacts.ts <tenant> [--apply] | --dev [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });

class DryRun extends Error {}

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { migrateContacts } = await import("../src/lib/services/intensity-contacts-migration");
  const { recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  type Report = Awaited<ReturnType<typeof migrateContacts>>;
  await runWithTenant(TENANT, async () => {
    let report: Report | null = null;
    try {
      await prisma.$transaction(
        async (tx) => {
          report = await migrateContacts(tx);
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
    console.log(`# Contacts — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"} — ${new Date().toISOString().slice(0, 16)}\n`);
    const list = (title: string, rows: string[], max = Infinity) => {
      console.log(`## ${title} (${rows.length})\n`);
      for (const x of rows.slice(0, max)) console.log(`- ${x}`);
      if (rows.length > max) console.log(`- … ${rows.length - max} more`);
      if (rows.length === 0) console.log("—");
      console.log("");
    };
    console.log(`- Strands switched to sentences: ${r.strands.join(", ") || "—"}\n- Acts translated: ${r.acts}\n- Sentences created: ${r.contacts}\n`);
    list("Conditions moved", r.conditions);
    list("Presets rewritten", r.presets);
    list("Problems", r.problems, 80);
    list("Values that change — biggest first", r.changes, 80);
    if (!apply) console.log("Nothing was changed — run with --apply.");
  });
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
