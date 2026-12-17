/**
 * The psychological ladder (decided with the user 2026-12-17): the Abuse strand "Psychological" had one step, P1
 * Humiliation. It becomes a ladder of what is done to her dignity — P1 Embarrassed 4 · P2 Shamed 5 · P3 Objectified 7 ·
 * P4 Demeaned 8 · P5 Humiliated 9 (the old P1 — the same step, recoded, its value and everything that brings it kept) ·
 * P6 Degraded 9.5. A frame is a floor (the act is at least its value). The mark "used" brings P3 Objectified (it brought
 * P1). Only data. Dry run by default.
 *
 *     npx tsx scripts/scene-psychological-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-psychological-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const LADDER: [string, string, number, string][] = [
  ["P1", "Embarrassed", 4, "Exposed, awkward — made to feel embarrassed"],
  ["P2", "Shamed", 5, "Shamed — shown against her will"],
  ["P3", "Objectified", 7, "Used as an object — passed around, put aside"],
  ["P4", "Demeaned", 8, "Talked down, treated as less"],
  ["P5", "Humiliated", 9, "Deliberately humiliated — spat on, called names, made to crawl, on a leash"],
  ["P6", "Degraded", 9.5, "Degradation as the point — systematic"],
];

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  const { recomputeTemplateValues } = await import("../src/lib/services/description-template-service");

  const run = async () => {
    const changes: string[] = [];
    let moved = 0;
    try {
      await prisma.$transaction(async (tx) => {
        const sessions = (await tx.photoAct.findMany({ distinct: ["sessionId"], select: { sessionId: true } })).map((x) => x.sessionId);
        const photoValues = async () => {
          const r = new Map<string, number>();
          for (let i = 0; i < sessions.length; i += 200) for (const rows of (await getSphereValues(sessions.slice(i, i + 200), tx)).values()) for (const row of rows) for (const a of row.acts) { const k = `${a.mediaItemId ?? a.photoActId}|${row.contributionId}`; r.set(k, Math.max(r.get(k) ?? 0, a.value)); }
          return r;
        };
        const before = await photoValues();
        const strand = await tx.intensityStrand.findFirst({ where: { sphere: "ABUSE", name: "Psychological" }, include: { steps: true } });
        if (!strand) { changes.push("no strand Psychological — nothing to do"); throw new DryRun(); }
        if (strand.steps.some((s) => s.name === "Objectified")) { changes.push("the ladder is already there — nothing to do"); throw new DryRun(); }
        const humiliation = strand.steps.find((s) => s.code === "P1" && /humiliat/i.test(s.name));
        if (!humiliation) { changes.push("no P1 Humiliation to recode — stop"); throw new DryRun(); }
        // the old P1 first moves out of the way (codes are unique per strand)
        await tx.intensityStep.update({ where: { id: humiliation.id }, data: { code: "P5", name: "Humiliated", description: LADDER[4]![3], sortOrder: 4 } });
        changes.push("P1 Humiliation → P5 Humiliated (the same step: its value 9 and whatever brings it kept)");
        const ids = new Map<string, string>([["P5", humiliation.id]]);
        for (const [i, [code, name, value, description]] of LADDER.entries()) {
          if (code === "P5") continue;
          ids.set(code, (await tx.intensityStep.create({ data: { strandId: strand.id, code, name, description, sortOrder: i, valueReceives: value, valueSelf: value }, select: { id: true } })).id);
          changes.push(`+ ${code} ${name} ${value}`);
        }
        const used = await tx.intensityMark.findUnique({ where: { name: "used" }, select: { id: true } });
        if (used) { await tx.intensityMark.update({ where: { id: used.id }, data: { bringsAbuseStepId: ids.get("P3")! } }); changes.push("mark used: brings P3 Objectified (was P1)"); }
        const brings = [
          ...(await tx.intensityAction.findMany({ where: { bringsAbuseStepId: humiliation.id }, select: { name: true } })).map((a) => `verb ${a.name}`),
          ...(await tx.intensityMark.findMany({ where: { bringsAbuseStepId: humiliation.id }, select: { name: true } })).map((m) => `mark ${m.name}`),
        ];
        changes.push(`P5 Humiliated is brought by: ${brings.join(", ") || "—"}`);
        const now = await photoValues();
        moved = [...now].filter(([k, v]) => before.has(k) && before.get(k) !== v).length;
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) { await recomputeSphereValues(); changes.push(`references re-valued: ${(await recomputeTemplateValues()).count}`); }
    const leaked = await prisma.session.count({ where: { name: { startsWith: "SANDBOX-" } } });
    console.log(`# Psychological ladder — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    for (const c of changes) console.log(`- ${c}`);
    console.log(`\n## Photo values that move: ${moved} · SANDBOX left: ${leaked}`);
  };

  if (TENANT === "default") await run();
  else await runWithTenant(TENANT, run);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
