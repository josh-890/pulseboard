/**
 * Scale calibration — the trade-off items of round 2 for version "v1 · 2026-12" (decided with the user 2026-12-20):
 * one synthetic profile per attribute level above 0, except Taking in — where (G) and what (X): a substance is not
 * judgeable without its place, so these are judged only as realistic combinations — saliva · mucous contact, and
 * semen / urine / faeces each on her · in her or in the mouth · swallowed (10 items). Brings the version's synthetic
 * profiles to exactly this set (adds the missing, removes others); refused once the version is frozen. Run after
 * scale-calibration-v1-2026-12.ts. Only data. Dry run by default.
 *
 *     npx tsx scripts/scale-calibration-v1-items-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scale-calibration-v1-items-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const VERSION = "v1 · 2026-12";
const COMBINED = ["G", "X"] as const;
/** [G, X]: G 1 mucous contact · 2 on her · 3 in her, in the mouth · 4 swallowed; X 1 saliva · 2 semen · 3 urine · 4 faeces */
const COMBOS: [number, number][] = [[1, 1], [2, 2], [3, 2], [4, 2], [2, 3], [3, 3], [4, 3], [2, 4], [3, 4], [4, 4]];

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { itemKey } = await import("../src/lib/scale-calibration");

  const run = async () => {
    const changes: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const version = await tx.scaleVersion.findUnique({ where: { name: VERSION }, select: { id: true, frozenAt: true } });
        if (!version) { changes.push(`no version "${VERSION}" — run scale-calibration-v1-2026-12.ts first`); throw new DryRun(); }
        if (version.frozenAt) { changes.push(`version "${VERSION}" is frozen — its items stay as they are`); throw new DryRun(); }
        const attributes = await tx.scaleAttribute.findMany({ where: { versionId: version.id }, orderBy: { sortOrder: "asc" }, select: { id: true, key: true, name: true, levels: { orderBy: { ordinal: "asc" }, select: { id: true, ordinal: true, name: true } } } });
        const attr = new Map(attributes.map((a) => [a.key, a]));
        const want: { levels: Record<string, number>; label: string }[] = [];
        for (const a of attributes) {
          if ((COMBINED as readonly string[]).includes(a.key)) continue;
          for (const l of a.levels) if (l.ordinal > 0) want.push({ levels: { [a.key]: l.ordinal }, label: `${a.key} ${a.name}: ${l.name}` });
        }
        const g = attr.get("G"), x = attr.get("X");
        if (!g || !x) throw new Error("attributes G and X are missing");
        for (const [gl, xl] of COMBOS) {
          const where = g.levels.find((l) => l.ordinal === gl)!.name, what = x.levels.find((l) => l.ordinal === xl)!.name;
          want.push({ levels: { G: gl, X: xl }, label: `G×X Taking in: ${what} · ${where}` });
        }

        const have = await tx.scaleProfile.findMany({ where: { versionId: version.id, kind: "SYNTHETIC" }, select: { id: true, label: true, levels: { select: { attribute: { select: { key: true } }, level: { select: { ordinal: true } } } } } });
        const haveKey = new Map(have.map((p) => [itemKey(Object.fromEntries(p.levels.map((l) => [l.attribute.key, l.level.ordinal]))) ?? `none:${p.id}`, p]));
        const wantKeys = new Set(want.map((w) => itemKey(w.levels)!));
        const remove = [...haveKey].filter(([k]) => !wantKeys.has(k)).map(([, p]) => p);
        if (remove.length) {
          const used = await tx.scaleJudgment.count({ where: { OR: [{ leftProfileId: { in: remove.map((p) => p.id) } }, { rightProfileId: { in: remove.map((p) => p.id) } }] } });
          if (used) throw new Error(`${used} judgments use items that would go — stop`);
          await tx.scaleProfile.deleteMany({ where: { id: { in: remove.map((p) => p.id) } } });
          for (const p of remove) changes.push(`- ${p.label}`);
        }
        let n = 0;
        for (const w of want) {
          if (haveKey.has(itemKey(w.levels)!)) continue;
          await tx.scaleProfile.create({ data: { versionId: version.id, kind: "SYNTHETIC", label: w.label, sortOrder: 1000 + want.indexOf(w),
            levels: { create: Object.entries(w.levels).map(([k, o]) => ({ attributeId: attr.get(k)!.id, levelId: attr.get(k)!.levels.find((l) => l.ordinal === o)!.id })) } } });
          changes.push(`+ ${w.label}`);
          n++;
        }
        changes.push(`items: ${want.length} (${want.length - COMBOS.length} single levels, ${COMBOS.length} where × what) · added ${n} · removed ${remove.length}`);
        if (!apply) throw new DryRun();
      }, { timeout: 120_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    console.log(`# Scale calibration v1 items — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
