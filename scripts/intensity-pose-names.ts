/**
 * Intensity dimensions (2026-11-30): the Pose actlets get names that say "pose"
 * on their own — the picker and the Level wall show "Showing · Extreme" without
 * the group, and "Open" sounded like the hands' ladder (Unfolding → Opening).
 *     Open → Spread · Wide → Wide spread · Extreme → Extreme spread
 * Only actlets in a group called "Pose"; ticks and photo marks keep pointing at
 * the same actlets, so no value changes.
 *
 *     npx tsx scripts/intensity-pose-names.ts xpulse            # dry run
 *     npx tsx scripts/intensity-pose-names.ts xpulse --apply
 *     npx tsx scripts/intensity-pose-names.ts --dev [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");
if (!TENANT || TENANT === "pulse") {
  console.error("usage: npx tsx scripts/intensity-pose-names.ts xpulse [--apply] | --dev [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });

const NAMES: Record<string, string> = { Open: "Spread", Wide: "Wide spread", Extreme: "Extreme spread" };

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  await runWithTenant(TENANT, async () => {
    const actlets = await prisma.intensityActlet.findMany({
      where: { group: { name: "Pose" }, name: { in: Object.keys(NAMES) } },
      select: { id: true, name: true, act: { select: { name: true, scenario: { select: { name: true } } } }, _count: { select: { marks: true } } },
      orderBy: [{ act: { name: "asc" } }, { sortOrder: "asc" }],
    });
    console.log(`${apply ? "Renaming" : "Dry run —"} ${actlets.length} Pose actlets on ${TENANT}:`);
    for (const a of actlets) console.log(`- ${a.act.scenario.name} · ${a.act.name} · ${a.name} → ${NAMES[a.name]} (${a._count.marks} photos)`);
    if (apply && actlets.length) {
      await prisma.$transaction(actlets.map((a) => prisma.intensityActlet.update({ where: { id: a.id }, data: { name: NAMES[a.name]! } })));
      console.log("Done.");
    } else if (!apply) console.log("Nothing changed — run with --apply.");
  });
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
