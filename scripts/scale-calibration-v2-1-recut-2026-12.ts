/**
 * Scale calibration v2.1 — recut on real photos (2026-12-21, with the user, docs/intensity-scale-calibration.md §11).
 * Rule behind it: only what is visible on the photo is valued; interpretations stay description (premiums one sets one
 * time and forgets the next are no measure).
 * - T (taboo at the anus) leaves: VA carries the anus, the fit weighs it; acts at the anus are UA.
 * - Strain splits like V: UP at the pussy, UA at the anus (only when VP > 0 / VA > 0), U stays for the rest of the body
 *   as "Body load" (mouth, throat, nipples, skin). Stretching, Interpersonal sexual, Body limit, O2: U → UP; Pain,
 *   Integrity and the single U items stay U; Active revealing and Opening get UP 1 (she holds the region open); placed
 *   photos: U → UA where T was set, else UP.
 * - H (attitude) leaves the valuation — an interpretation; it may come back as an unvalued description later.
 * - R becomes "Arousal signs": none · signs · unmistakable (R 3 had no profile).
 * Changed in place in "v2.1 · 2026-12" (the user: "nimm es in v2.1 auf"); every judgment and rating stays. Only data.
 * Dry run by default; refused when UP already exists.
 *
 *     npx tsx scripts/scale-calibration-v2-1-recut-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";
import { BODY_LOAD_LEVELS, UA_LEVELS, UP_LEVELS } from "../src/lib/scale-strain";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scale-calibration-v2-1-recut-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const VERSION = "v2.1 · 2026-12";
const ORDER = ["E", "Z", "VP", "UP", "VA", "UA", "M", "U", "F", "R", "O", "I", "S", "G", "X", "W", "A", "D"];
const NEW: [string, string, string, string[]][] = [
  ["UP", "Strain at the pussy", "The load on the tissue, whatever causes it — from outside (holding open, pull, clamps, weight) or inside (something enters); only when VP > 0", UP_LEVELS],
  ["UA", "Strain at the anus", "The load on the tissue, whatever causes it — from outside (spreading, pull, hooks) or inside (something enters); only when VA > 0", UA_LEVELS],
];
const BODY = ["Body load", "Load on the rest of her body — mouth, throat, nipples, skin; the openings are UP / UA"] as const;
const R = ["Arousal signs", "Only what is visible: wet, hard nipples, swollen or reddened labia, flushed skin — no interpretation", ["none", "signs: one visible sign", "unmistakable: several at once, dripping wet, or a visible orgasm"]] as const;
/** boundary label → strain at the pussy */
const TO_UP: Record<string, number | "move"> = { Stretching: "move", "Interpersonal sexual": "move", "Body limit": "move", "Body protection · O2": "move", "Active revealing": 1, Opening: 1 };

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");

  const run = async () => {
    const changes: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const version = await tx.scaleVersion.findUnique({ where: { name: VERSION }, select: { id: true } });
        if (!version) { changes.push(`no "${VERSION}" — nothing to do`); throw new DryRun(); }
        const attrs = await tx.scaleAttribute.findMany({ where: { versionId: version.id }, select: { id: true, key: true, levels: { select: { id: true, ordinal: true } } } });
        const byKey = new Map(attrs.map((a) => [a.key, a]));
        if (byKey.has("UP")) { changes.push("UP is already there — nothing to do"); throw new DryRun(); }
        const U = byKey.get("U"), T = byKey.get("T"), H = byKey.get("H"), Rattr = byKey.get("R");
        if (!U || !Rattr) throw new Error("U or R missing");

        // the strain axes at the openings
        const created: Record<string, { id: string; level: Map<number, string> }> = {};
        for (const [key, name, description, levels] of NEW) {
          const a = await tx.scaleAttribute.create({ data: { versionId: version.id, key, name, description, sortOrder: ORDER.indexOf(key) } });
          const level = new Map<number, string>();
          for (const [ordinal, n] of levels.entries()) level.set(ordinal, (await tx.scaleLevel.create({ data: { attributeId: a.id, ordinal, name: n } })).id);
          created[key] = { id: a.id, level };
          changes.push(`${key} ${name}: ${levels.length} levels`);
        }

        // profiles: U → UP / UA where it is strain at an opening
        const profiles = await tx.scaleProfile.findMany({
          where: { versionId: version.id },
          select: { id: true, kind: true, label: true, levels: { select: { attributeId: true, level: { select: { ordinal: true } } } } },
        });
        const ordinalOf = (p: (typeof profiles)[number], a?: { id: string }) => (a ? p.levels.find((l) => l.attributeId === a.id)?.level.ordinal ?? 0 : 0);
        for (const p of profiles) {
          const u = ordinalOf(p, U);
          let port: "UP" | "UA" | null = null, ordinal = 0;
          if (p.kind === "PLACED" && u > 0) { port = ordinalOf(p, T) > 0 ? "UA" : "UP"; ordinal = u; }
          if (p.kind === "BOUNDARY" && p.label in TO_UP) { port = "UP"; ordinal = TO_UP[p.label] === "move" ? u : (TO_UP[p.label] as number); }
          if (!port || !ordinal) continue;
          if (u > 0) await tx.scaleProfileLevel.delete({ where: { profileId_attributeId: { profileId: p.id, attributeId: U.id } } });
          await tx.scaleProfileLevel.create({ data: { profileId: p.id, attributeId: created[port].id, levelId: created[port].level.get(ordinal)! } });
          changes.push(`${p.kind === "PLACED" ? `placed photo ${p.id}` : p.label}: ${u ? `U${u} → ` : ""}${port}${ordinal}`);
        }

        // U is the body's load now
        await tx.scaleAttribute.update({ where: { id: U.id }, data: { name: BODY[0], description: BODY[1] } });
        for (const l of U.levels) await tx.scaleLevel.update({ where: { id: l.id }, data: { name: BODY_LOAD_LEVELS[l.ordinal] } });
        changes.push("U → Body load (mouth, throat, nipples, skin)");

        // R: arousal signs; the top level had no profile
        const r3 = Rattr.levels.filter((l) => l.ordinal > 2);
        for (const l of r3) {
          const used = await tx.scaleProfileLevel.count({ where: { levelId: l.id } });
          if (used) throw new Error(`R${l.ordinal} is set on ${used} profiles`);
          await tx.scaleLevel.delete({ where: { id: l.id } });
        }
        await tx.scaleAttribute.update({ where: { id: Rattr.id }, data: { name: R[0], description: R[1] } });
        for (const l of Rattr.levels.filter((x) => x.ordinal <= 2)) await tx.scaleLevel.update({ where: { id: l.id }, data: { name: R[2][l.ordinal] } });
        changes.push("R → Arousal signs: none · signs · unmistakable");

        // T and H leave (their profile levels go with them)
        for (const a of [T, H]) {
          if (!a) continue;
          const n = await tx.scaleProfileLevel.count({ where: { attributeId: a.id, level: { ordinal: { gt: 0 } } } });
          await tx.scaleAttribute.delete({ where: { id: a.id } });
          changes.push(`${a.key} removed (${n} profiles had a level)`);
        }

        for (const a of await tx.scaleAttribute.findMany({ where: { versionId: version.id }, select: { id: true, key: true } })) {
          await tx.scaleAttribute.update({ where: { id: a.id }, data: { sortOrder: ORDER.indexOf(a.key) } });
        }
        if (!apply) throw new DryRun();
      }, { timeout: 120_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    console.log(`# Scale calibration v2.1 recut — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
