/**
 * Display calibration (optimiser Display run 2026-12-16, decided with the user): D5 Presenting self 2.8 → 2.7, the anus
 * premium at D5 0.3 → 0, the positive cells of the Showing herself presentation matrix ×0.95; five labia anchors become
 * templates (Showing · natural 2.1 · Presenting · yawning 3.2 · Revealing · separated 3.9 · butterfly 4.2 · view inside
 * 4.5); the targets of Pussy Portrait, Ass spread pose, Anus presented and the two Extreme exposure follow the new value.
 * Only data. Dry run by default.
 *
 *     npx tsx scripts/scene-display-calibration-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-display-calibration-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const ANCHORS: [string, string, string, string, number, string][] = [
  ["Showing · natural", "D4", "closed", "visible", 2.1, "Shows her pussy, the outer labia together, the inner ones visible but clinging — no enhancement."],
  ["Presenting · yawning", "D5", "yawning", "standing free", 3.2, "Presents herself; the outer labia gape, the inner ones stand free like a comb."],
  ["Revealing · separated", "D6", "yawning", "separated", 3.9, "Reveals; the inner labia come apart from each other."],
  ["Revealing · butterfly", "D6", "wide open", "arranged", 4.2, "Reveals; the inner labia laid apart like an opened book (butterfly)."],
  ["Revealing · view inside", "D6", "wide open", "view inside", 4.5, "Reveals so far that one sees into the entrance — no fingers at the opening: above D7."],
];
const FOLLOW = ["Pussy Portrait", "Ass spread pose", "Anus presented", "Extreme exposure, no hands", "Extreme exposure, self-opened"];

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  const { valueTemplatesInTx, recomputeTemplateValues } = await import("../src/lib/services/description-template-service");
  type Draft = Parameters<typeof valueTemplatesInTx>[1][number]["draft"];

  const run = async () => {
    const changes: string[] = [];
    let moved: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const sessions = (await tx.photoAct.findMany({ distinct: ["sessionId"], select: { sessionId: true } })).map((x) => x.sessionId);
        const photoValues = async () => {
          const r = new Map<string, number>();
          for (let i = 0; i < sessions.length; i += 200) for (const rows of (await getSphereValues(sessions.slice(i, i + 200), tx)).values()) for (const row of rows) for (const a of row.acts) { const k = `${a.mediaItemId ?? a.photoActId}|${row.contributionId}`; r.set(k, Math.max(r.get(k) ?? 0, a.value)); }
          return r;
        };
        const before = await photoValues();
        const strand = await tx.intensityStrand.findFirst({ where: { name: "Showing herself" }, select: { id: true, matrix: true, steps: { select: { id: true, code: true, valueSelf: true, anusPoints: true } } } });
        if (!strand) { changes.push("no Showing herself"); throw new DryRun(); }
        const step = (c: string) => strand.steps.find((s) => s.code === c);
        const d5 = step("D5")!;
        // the step and its anus premium; the matrix scale only once (while D5 still has its old value)
        if (d5.valueSelf === 2.8) {
          const m = strand.matrix as number[][] | null;
          if (m) { await tx.intensityStrand.update({ where: { id: strand.id }, data: { matrix: m.map((r) => r.map((x) => (x > 0 ? Math.round(x * 0.95 * 10) / 10 : x))) as never } }); changes.push("presentation matrix: positive cells ×0.95"); }
          await tx.intensityStep.update({ where: { id: d5.id }, data: { valueSelf: 2.7, anusPoints: 0 } });
          changes.push(`D5: self 2.8 → 2.7 · anus ${d5.anusPoints ?? 0} → 0`);
        } else changes.push(`D5 is ${d5.valueSelf} — step and matrix left (already done?)`);

        // the labia anchors as templates
        const [show, pussy] = await Promise.all([tx.intensityAction.findUnique({ where: { name: "show" }, select: { id: true } }), tx.intensitySite.findFirst({ where: { name: "Pussy" }, select: { id: true } })]);
        const opt = new Map((await tx.intensityActionExtraOption.findMany({ where: { group: { actionId: show!.id, name: { in: ["Outer labia", "Inner labia"] } } }, select: { id: true, name: true } })).map((o) => [o.name, o.id]));
        const last = (await tx.descriptionTemplate.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0;
        for (const [i, [name, d, o, inn, target, description]] of ANCHORS.entries()) {
          if (await tx.descriptionTemplate.findUnique({ where: { name } })) continue;
          if (!opt.get(o) || !opt.get(inn)) { changes.push(`${name}: the labia options are missing`); continue; }
          const draft = { persons: [], focus: null, exposure: null, details: null, exposureChecked: false, publicId: null, sitsOff: [],
            sentences: [{ from: { w: "W1" }, fromSiteId: null, objectId: null, size: null, fluid: null, to: { w: "W1" }, toSiteId: pussy!.id, actionId: show!.id, leads: null, depth: null, manners: [], result: null, gradeStepId: step(d)!.id, extraOptionIds: [opt.get(o)!, opt.get(inn)!], sits: false }] };
          await tx.descriptionTemplate.create({ data: { name, description, strandId: strand.id, sortOrder: last + 1 + i, draft: draft as never, targets: [{ person: "W1", strand: "Showing herself", value: target }] as never } });
          changes.push(`+ template ${name} (${d} · ${o} × ${inn}) target ${target}`);
        }
        // the references that follow: target = the new value
        const follow = await tx.descriptionTemplate.findMany({ where: { name: { in: FOLLOW } }, select: { id: true, name: true, draft: true, targets: true } });
        const vals = await valueTemplatesInTx(tx, follow.map((t) => ({ key: t.id, draft: t.draft as unknown as Draft })));
        for (const t of follow) {
          const targets = (t.targets ?? []) as { person: string; strand: string; value: number }[];
          const next = targets.map((x) => { const v = Math.max(-1, ...(vals.get(t.id) ?? []).filter((y) => y.person === x.person && y.strand === x.strand).map((y) => y.value)); return v >= 0 ? { ...x, value: v } : x; });
          if (JSON.stringify(next) !== JSON.stringify(targets)) { await tx.descriptionTemplate.update({ where: { id: t.id }, data: { targets: next as never } }); changes.push(`${t.name}: target ${targets.map((x) => x.value).join(", ")} → ${next.map((x) => x.value).join(", ")}`); }
        }
        const now = await photoValues();
        moved = [...now].filter(([k, v]) => before.has(k) && before.get(k) !== v).map(([k, v]) => `${before.get(k)} → ${v}`);
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) { await recomputeSphereValues(); changes.push(`references re-valued: ${(await recomputeTemplateValues()).count}`); }
    console.log(`# Display calibration — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    for (const c of changes) console.log(`- ${c}`);
    const groups = new Map<string, number>();
    for (const m of moved) groups.set(m, (groups.get(m) ?? 0) + 1);
    console.log(`\n## Photo values that move: ${moved.length}\n`);
    for (const [k, n] of [...groups].sort()) console.log(`- ${k}: ${n}`);
  };

  if (TENANT === "default") await run();
  else await runWithTenant(TENANT, run);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
