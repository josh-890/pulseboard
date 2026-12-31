/**
 * Tag areas (2026-12-31, with the user): the Composer's paths become the areas of every tag view. The tag groups in no
 * section get a home in new areas / sections that are NOT shown in the Composer (`inComposer = false`), and the areas
 * take the agreed order. Groups are found by name; one already in a section is left where it is; a section whose groups
 * this tenant lacks is not created, an area without sections neither. Only data (needs migration 20261231090000).
 * Dry run by default; idempotent.
 *
 *     npx tsx scripts/tag-areas-2026-12.ts <tenant|default> [--apply]
 */
import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/tag-areas-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}

/** area → sections → groups (by name), all outside the Composer */
const PLAN: { area: string; sections: { name: string; groups: string[] }[] }[] = [
  {
    area: "Workflow & judgment",
    sections: [
      { name: "Workflow", groups: ["Workflow"] },
      { name: "Judgment", groups: ["Judgment", "Rating"] },
    ],
  },
  {
    area: "Scene",
    sections: [
      { name: "Setting", groups: ["Setting", "Location"] },
      { name: "Mood", groups: ["Mood & Light", "Vibe"] },
      { name: "Theme", groups: ["Theme"] },
    ],
  },
  {
    area: "Clothing",
    sections: [
      { name: "Outfit (set)", groups: ["Outfit", "Outfit color", "Outfit material"] },
      { name: "Accessories", groups: ["Accessories"] },
    ],
  },
  {
    area: "Appearance",
    sections: [{ name: "Styling", groups: ["Appearance", "Hair styling", "Makeup", "Nails", "Grooming", "Body decoration"] }],
  },
  {
    area: "Person",
    sections: [
      { name: "Traits", groups: ["Person traits", "Ptype"] },
      { name: "Signs (to place)", groups: ["Signs"] },
    ],
  },
];

// the Composer keeps its own order (Figure · Clothing · Camera …); the new areas sit around it (user, 2026-12-31)
const ORDER = ["Workflow & judgment", "Scene", "Figure", "Clothing", "Camera", "Expression", "Appearance", "Detail", "Acts", "Person"];

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");

  const run = async () => {
    const changes: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const groups = await tx.tagGroup.findMany({ select: { id: true, name: true, composerSections: { select: { section: { select: { name: true, path: { select: { name: true } } } } } } } });
        const byName = new Map(groups.map((g) => [g.name.toLowerCase(), g]));
        for (const { area, sections } of PLAN) {
          let path = await tx.composerPath.findUnique({ where: { name: area }, select: { id: true } });
          for (const s of sections) {
            const found = s.groups.flatMap((n) => {
              const g = byName.get(n.toLowerCase());
              if (!g) {
                changes.push(`${area} › ${s.name}: no group "${n}" here — skipped`);
                return [];
              }
              const home = g.composerSections[0]?.section;
              if (home && !(home.path.name === area && home.name === s.name)) {
                changes.push(`${area} › ${s.name}: "${g.name}" already lives in ${home.path.name} › ${home.name} — left there`);
                return [];
              }
              return [g];
            });
            if (!found.length) continue;
            if (!path) {
              const last = await tx.composerPath.aggregate({ _max: { sortOrder: true } });
              path = await tx.composerPath.create({ data: { name: area, sortOrder: (last._max.sortOrder ?? -1) + 1 }, select: { id: true } });
              changes.push(`new area "${area}"`);
            }
            let section = await tx.composerSection.findUnique({ where: { pathId_name: { pathId: path.id, name: s.name } }, select: { id: true, inComposer: true } });
            if (!section) {
              const last = await tx.composerSection.aggregate({ where: { pathId: path.id }, _max: { sortOrder: true } });
              section = await tx.composerSection.create({
                data: { pathId: path.id, name: s.name, inComposer: false, sortOrder: (last._max.sortOrder ?? -1) + 1 },
                select: { id: true, inComposer: true },
              });
              changes.push(`new section ${area} › ${s.name} (not in the Composer)`);
            }
            for (const [i, g] of found.entries()) {
              const there = await tx.composerSectionGroup.findUnique({ where: { sectionId_groupId: { sectionId: section.id, groupId: g.id } } });
              if (there) continue;
              await tx.composerSectionGroup.create({ data: { sectionId: section.id, groupId: g.id, sortOrder: i } });
              changes.push(`${area} › ${s.name} ← "${g.name}"`);
            }
          }
        }
        // the agreed order; areas not named keep their order after these
        const paths = await tx.composerPath.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, sortOrder: true } });
        const rank = (n: string) => (ORDER.includes(n) ? ORDER.indexOf(n) : ORDER.length);
        const sorted = paths.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p.name) - rank(b.p.name) || a.i - b.i).map(({ p }) => p);
        for (const [i, p] of sorted.entries()) {
          if (p.sortOrder === i) continue;
          await tx.composerPath.update({ where: { id: p.id }, data: { sortOrder: i } });
        }
        const before = paths.map((p) => p.name).join(" · ");
        const after = sorted.map((p) => p.name).join(" · ");
        if (before !== after) changes.push(`order: ${after}`);
        const loose = await tx.tagGroup.findMany({ where: { composerSections: { none: {} } }, orderBy: { sortOrder: "asc" }, select: { name: true } });
        changes.push(`without area afterwards: ${loose.map((g) => g.name).join(", ") || "none"}`);
        if (!apply) throw new DryRun();
      });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    console.log(`# Tag areas — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
