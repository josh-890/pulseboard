/**
 * Framing in zoom order (2026-12-13): the Framing tags ordered by zoom level (Z1 wide … Z7 macro), the missing shots
 * of the pelvis and the upper body added, close-up kept to the face and detail to body parts, and each tag's
 * intensity Details size set — the size a subject in the shot's focus has, which the rating card suggests.
 *
 * Existing tags are found by name and only updated (description, order, Details size); none is deleted or renamed.
 * Dry run by default (a transaction rolled back), reporting every change.
 *
 *     npx tsx scripts/framing-zoom-order.ts --dev [--apply]
 *     npx tsx scripts/framing-zoom-order.ts xpulse [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");
if (!TENANT) {
  console.error("usage: npx tsx scripts/framing-zoom-order.ts <tenant> [--apply] | --dev [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });

/** In zoom order; Details 0 XXS … 6 XXL for a subject in the shot's focus */
const FRAMING: { name: string; zoom: string; details: number; description: string }[] = [
  { name: "wide-shot", zoom: "Z1", details: 0, description: "Head to feet visible, but the person takes up only a small part of the frame." },
  { name: "full-body", zoom: "Z2", details: 1, description: "Head to feet visible, and the person fills most of the frame." },
  { name: "cowboy-shot", zoom: "Z3", details: 2, description: "From the head to about mid-thigh." },
  { name: "thigh-shot", zoom: "Z3", details: 2, description: "From the chest to about the knees — the pelvis in the middle of the frame." },
  { name: "upper-body", zoom: "Z4", details: 3, description: "From the head to about the waist." },
  { name: "hip-shot", zoom: "Z4", details: 3, description: "From under the chest to about mid-thigh — the hips and pelvis the main part." },
  { name: "lower-body", zoom: "Z4", details: 3, description: "Waist down only." },
  { name: "portrait", zoom: "Z5", details: 4, description: "Head and shoulders." },
  { name: "bust-shot", zoom: "Z5", details: 4, description: "From the shoulders to under the chest — the breasts the main part." },
  { name: "pelvis-shot", zoom: "Z5", details: 4, description: "From the navel to the top of the thighs — the pelvis fills the frame, its surroundings still in it." },
  { name: "close-up", zoom: "Z6", details: 5, description: "The face fills the frame. For any other body part: detail." },
  { name: "detail", zoom: "Z6", details: 5, description: "One body part (not the face) or a garment detail fills the frame — not the person as a whole." },
  { name: "macro", zoom: "Z7", details: 6, description: "Extreme detail beyond the frame: skin texture, a mole, a tattoo line, an eyelash." },
];
const SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL"];

class DryRun extends Error {}

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  await runWithTenant(TENANT, async () => {
    const lines: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const group = await tx.tagGroup.findUnique({ where: { name: "Framing" }, include: { tags: true } });
        if (!group) throw new Error(`no tag group "Framing" on ${TENANT}`);
        for (const [i, f] of FRAMING.entries()) {
          const t = group.tags.find((x) => x.name === f.name);
          const data = { description: f.description, sortOrder: i, detailsSize: f.details };
          if (!t) {
            await tx.tagDefinition.create({ data: { ...data, groupId: group.id, name: f.name, slug: f.name, nameNorm: f.name } });
            lines.push(`+ ${f.zoom} ${f.name} (new) · Details ${SIZES[f.details]} — ${f.description}`);
            continue;
          }
          const diff = [
            t.sortOrder !== i ? `order ${t.sortOrder} → ${i}` : null,
            t.detailsSize !== f.details ? `Details ${t.detailsSize == null ? "—" : SIZES[t.detailsSize]} → ${SIZES[f.details]}` : null,
            (t.description ?? "") !== f.description ? `description "${t.description ?? ""}" → "${f.description}"` : null,
          ].filter(Boolean);
          if (!diff.length) continue;
          await tx.tagDefinition.update({ where: { id: t.id }, data });
          lines.push(`~ ${f.zoom} ${f.name}: ${diff.join(" · ")}`);
        }
        const others = group.tags.filter((x) => !FRAMING.some((f) => f.name === x.name));
        for (const [k, o] of others.entries()) {
          await tx.tagDefinition.update({ where: { id: o.id }, data: { sortOrder: FRAMING.length + k } });
          lines.push(`· ${o.name}: not in the zoom order — kept, placed last`);
        }
        if (!apply) throw new DryRun();
      });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    console.log(`# Framing in zoom order — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    for (const l of lines) console.log(`- ${l}`);
    if (!lines.length) console.log("- nothing to change");
    if (!apply) console.log("\nNothing was changed — run with --apply.");
  });
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
