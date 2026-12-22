/**
 * Scale calibration v2.1 — VP as opening stages with anatomy anchors (2026-12-22, with the user,
 * docs/intensity-scale-calibration.md): VP measures how far she is opened; stages 1–3 read by her anatomy (yawning ·
 * groove · pink are one stage, "free"), from 4 the same for all. In "v2.1 · 2026-12":
 *   - VP renumbered in place: 0–3 stay · 4 parted (unused) is deleted, its rows (if any) join 5 · 5 pink → 4 vestibule
 *     open · 6–9 → 5–8; new names and description (src/lib/scale-anchors.ts). Profiles keep their level rows, so every
 *     boundary, item, placed photo and judgment keeps its meaning.
 *   - placed photos that stood at old VP 5 get the note "VP to check — was 5 pink" (stage 3 when only a pink line shows).
 *   - VA: names and description only (stage 3 "free"), no renumbering.
 *   - the synthetic items' labels follow the new names.
 * Only data. Dry run by default; idempotent.
 *
 *     npx tsx scripts/scale-calibration-v2-1-vp-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";
import { OPENING_DESCRIPTION, recodeVp, VA_LEVELS, VP_LEVELS } from "../src/lib/scale-anchors";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scale-calibration-v2-1-vp-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const VERSION = "v2.1 · 2026-12";
const NAMES = { VP: "Pussy — how far opened", VA: "Anus — how far opened" } as const;
const FLAG = "VP to check — was 5 pink (2026-12-22): 4 vestibule open, or 3 free if only a pink line shows";

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");

  const run = async () => {
    const changes: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const attrs = await tx.scaleAttribute.findMany({
          where: { key: { in: ["VP", "VA"] }, version: { name: VERSION } },
          select: { id: true, key: true, name: true, description: true, levels: { select: { id: true, ordinal: true, name: true, profiles: { select: { profileId: true, profile: { select: { kind: true, label: true, note: true } } } } }, orderBy: { ordinal: "asc" } } },
        });
        const vp = attrs.find((a) => a.key === "VP");
        const va = attrs.find((a) => a.key === "VA");
        if (!vp || !va) { changes.push(`no VP / VA in "${VERSION}" — nothing to do`); throw new DryRun(); }

        // VP renumbering — only while it still has the old ten levels
        if (vp.levels.length === 10) {
          const at = (o: number) => vp.levels.find((l) => l.ordinal === o)!;
          const four = at(4);
          const five = at(5);
          if (four.profiles.length) {
            await tx.scaleProfileLevel.updateMany({ where: { levelId: four.id }, data: { levelId: five.id } });
            changes.push(`VP4 → VP4 (new): ${four.profiles.length} profile(s) moved onto the old VP5 row`);
          }
          await tx.scaleLevel.delete({ where: { id: four.id } });
          changes.push(`VP4 "${four.name}" deleted`);
          // the placed photos at old 5 (and 4) are checked by hand
          for (const l of [four, five]) for (const p of l.profiles) {
            if (p.profile.kind !== "PLACED" || p.profile.note?.includes("VP to check")) continue;
            await tx.scaleProfile.update({ where: { id: p.profileId }, data: { note: p.profile.note ? `${p.profile.note}\n${FLAG}` : FLAG } });
            changes.push(`placed photo ${p.profileId}: note "VP to check"`);
          }
          const rest = vp.levels.filter((l) => l.ordinal !== 4);
          for (const l of rest) await tx.scaleLevel.update({ where: { id: l.id }, data: { ordinal: l.ordinal + 100 } });
          for (const l of rest) {
            const to = recodeVp(l.ordinal);
            await tx.scaleLevel.update({ where: { id: l.id }, data: { ordinal: to, name: VP_LEVELS[to] } });
            const kinds = l.profiles.reduce<Record<string, number>>((m, p) => ({ ...m, [p.profile.kind]: (m[p.profile.kind] ?? 0) + 1 }), {});
            const who = Object.entries(kinds).map(([k, n]) => `${n} ${k}`).join(", ") || "no profile";
            changes.push(`VP${l.ordinal} "${l.name}" → VP${to} "${VP_LEVELS[to]}" (${who})`);
          }
        } else if (vp.levels.length === VP_LEVELS.length) {
          for (const l of vp.levels) if (l.name !== VP_LEVELS[l.ordinal]) {
            await tx.scaleLevel.update({ where: { id: l.id }, data: { name: VP_LEVELS[l.ordinal] } });
            changes.push(`VP${l.ordinal}: "${l.name}" → "${VP_LEVELS[l.ordinal]}"`);
          }
        } else throw new Error(`VP has ${vp.levels.length} levels, expected 10 (old) or ${VP_LEVELS.length} (new)`);

        if (va.levels.length !== VA_LEVELS.length) throw new Error(`VA has ${va.levels.length} levels, expected ${VA_LEVELS.length}`);
        for (const l of va.levels) if (l.name !== VA_LEVELS[l.ordinal]) {
          await tx.scaleLevel.update({ where: { id: l.id }, data: { name: VA_LEVELS[l.ordinal] } });
          changes.push(`VA${l.ordinal}: "${l.name}" → "${VA_LEVELS[l.ordinal]}"`);
        }
        for (const a of [vp, va]) {
          const key = a.key as "VP" | "VA";
          if (a.name !== NAMES[key] || a.description !== OPENING_DESCRIPTION[key]) {
            await tx.scaleAttribute.update({ where: { id: a.id }, data: { name: NAMES[key], description: OPENING_DESCRIPTION[key] } });
            changes.push(`${key}: name "${NAMES[key]}", description`);
          }
        }

        // the synthetic items' labels follow the new names ("VP Pussy — how far opened: inside: the walls")
        const items = await tx.scaleProfile.findMany({
          where: { kind: "SYNTHETIC", version: { name: VERSION }, levels: { some: { attributeId: { in: [vp.id, va.id] } } } },
          select: { id: true, label: true, levels: { select: { attribute: { select: { key: true } }, level: { select: { id: true, ordinal: true } } } } },
        });
        const oldName = new Map([...vp.levels, ...va.levels].map((l) => [l.id, l.name]));
        for (const it of items) {
          let label = it.label;
          for (const a of [vp, va]) label = label.replace(a.name, NAMES[a.key as "VP" | "VA"]);
          for (const l of it.levels) {
            const key = l.attribute.key;
            if (key !== "VP" && key !== "VA") continue;
            const now = (key === "VP" ? VP_LEVELS : VA_LEVELS)[l.level.ordinal]!;
            const was = oldName.get(l.level.id);
            if (was && was !== now) label = label.replace(was, now);
          }
          if (it.label === label) continue;
          await tx.scaleProfile.update({ where: { id: it.id }, data: { label } });
          changes.push(`item "${it.label}" → "${label}"`);
        }

        if (!changes.length) changes.push("already up to date");
        if (!apply) throw new DryRun();
      });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    console.log(`# Scale calibration v2.1 VP opening stages — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
