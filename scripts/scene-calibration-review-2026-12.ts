/**
 * Calibration from the reference review (optimiser run 2026-12-16, step 0.1; the labia-independent part — Display waits
 * for the labia refiners):
 *   depth "significant" at Pussy and Anus 0.2 · anus premium at O1 1.1 → 0.7 (his finger in her anus below anal sex) ·
 *   Anus · expel 0.8 (Enema) · Pussy · touch 0.1 · mark "ass to mouth" at Mouth 2.0 · Finish · Region · Anus counts at F4
 *   (an anal creampie, derived from the sentence) · the Fingering templates without "aroused"; the targets of the
 *   references that follow by decision are set to the new value.
 * Dry run: templates in the sandbox before → after and the photo values that move; --apply writes, recomputes values and
 * references.
 *
 *     npx tsx scripts/scene-calibration-review-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scene-calibration-review-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
type Target = { person: string; strand: string; value: number };

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  const { valueTemplatesInTx, recomputeTemplateValues } = await import("../src/lib/services/description-template-service");
  type Draft = Parameters<typeof valueTemplatesInTx>[1][number]["draft"];

  const run = async () => {
    const changes: string[] = [];
    let moved: string[] = [];
    const report: { name: string; target: string; before: string; after: string }[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const sessions = (await tx.photoAct.findMany({ distinct: ["sessionId"], select: { sessionId: true } })).map((x) => x.sessionId);
        const photoValues = async () => {
          const r = new Map<string, number>();
          for (let i = 0; i < sessions.length; i += 200) for (const rows of (await getSphereValues(sessions.slice(i, i + 200), tx)).values()) for (const row of rows) for (const a of row.acts) r.set(`${a.photoActId}|${row.contributionId}`, a.value);
          return r;
        };
        const templates = await tx.descriptionTemplate.findMany({ select: { id: true, name: true, draft: true, targets: true } });
        const peaks = async () => {
          const vals = await valueTemplatesInTx(tx, templates.map((t) => ({ key: t.id, draft: t.draft as unknown as Draft })));
          return new Map(templates.map((t) => [t.id, vals.get(t.id) ?? []]));
        };
        const before = await photoValues();
        const refsBefore = apply ? null : await peaks();

        // ── catalogue ──
        const site = (n: string) => tx.intensitySite.findFirst({ where: { name: n }, select: { id: true, depthPoints: true } });
        for (const n of ["Pussy", "Anus"]) {
          const s = await site(n);
          if (!s) continue;
          const dp = [...s.depthPoints]; while (dp.length < 3) dp.push(0);
          if (dp[1] !== 0.2) { const was = dp[1]; dp[1] = 0.2; await tx.intensitySite.update({ where: { id: s.id }, data: { depthPoints: dp } }); changes.push(`${n}: depth significant ${was} → 0.2`); }
        }
        const o1 = await tx.intensityStep.findFirst({ where: { code: "O1", strand: { name: "Openings" } }, select: { id: true, anusPoints: true } });
        if (o1 && o1.anusPoints !== 0.7) { await tx.intensityStep.update({ where: { id: o1.id }, data: { anusPoints: 0.7 } }); changes.push(`O1: anus premium ${o1.anusPoints} → 0.7`); }
        const pair = async (siteName: string, verb: string, points: number) => {
          const [s, a] = await Promise.all([site(siteName), tx.intensityAction.findUnique({ where: { name: verb }, select: { id: true } })]);
          if (!s || !a) return;
          const k = { siteId_actionId: { siteId: s.id, actionId: a.id } };
          const had = await tx.intensitySiteAction.findUnique({ where: k });
          if (had?.points === points) return;
          await tx.intensitySiteAction.upsert({ where: k, create: { siteId: s.id, actionId: a.id, points }, update: { points } });
          changes.push(`${siteName} · ${verb}: ${had?.points ?? "—"} → ${points}`);
        };
        await pair("Anus", "expel", 0.8);
        await pair("Pussy", "touch", 0.1);
        const atm = await tx.intensityMarkPoints.findFirst({ where: { mark: { name: "ass to mouth" } }, select: { id: true, pointsReceives: true } });
        if (atm && atm.pointsReceives !== 2) { await tx.intensityMarkPoints.update({ where: { id: atm.id }, data: { pointsReceives: 2 } }); changes.push(`mark ass to mouth: receives ${atm.pointsReceives} → 2`); }
        const [region, f4] = await Promise.all([
          tx.intensityModifier.findFirst({ where: { name: "Region", strand: { name: "Finish" } }, select: { id: true, stepIds: true } }),
          tx.intensityStep.findFirst({ where: { code: "F4", strand: { name: "Finish" } }, select: { id: true } }),
        ]);
        if (region && f4 && region.stepIds.length && !region.stepIds.includes(f4.id)) { await tx.intensityModifier.update({ where: { id: region.id }, data: { stepIds: [...region.stepIds, f4.id] } }); changes.push("Finish · Region: counts at F4 too (Anal creampie)"); }
        for (const t of templates.filter((x) => ["Fingering", "Lesbian fingering"].includes(x.name))) {
          const d = t.draft as unknown as Draft;
          if (!(d.persons ?? []).some((p) => p.aroused)) continue;
          const nd = { ...d, persons: d.persons.map((p) => ({ ...p, aroused: false })) };
          await tx.descriptionTemplate.update({ where: { id: t.id }, data: { draft: nd as never } });
          t.draft = nd as never;
          changes.push(`${t.name}: without aroused`);
        }
        // the references that follow by decision: target = the new value
        const after = await peaks();
        const FOLLOW = ["Anal toy", "Anal beads", "Butt plug", "Double toys", "DP with toy", "Fucking with fingers in anus", "ATOGM", "Ass to mouth", "Tribbing"];
        for (const t of templates) {
          const targets = (t.targets ?? []) as Target[];
          const peak = (x: Target) => Math.max(-1, ...(after.get(t.id) ?? []).filter((v) => v.person === x.person && v.strand === x.strand).map((v) => v.value));
          const next = FOLLOW.includes(t.name) ? targets.map((x) => (peak(x) >= 0 ? { ...x, value: peak(x) } : x)) : targets;
          if (JSON.stringify(next) !== JSON.stringify(targets)) { await tx.descriptionTemplate.update({ where: { id: t.id }, data: { targets: next as never } }); changes.push(`${t.name}: target ${targets.map((x) => x.value).join(", ")} → ${next.map((x) => x.value).join(", ")}`); }
          if (refsBefore) {
            const fmt = (vals: { person: string; strand: string; value: number }[]) => next.map((x) => `${Math.max(-1, ...vals.filter((v) => v.person === x.person && v.strand === x.strand).map((v) => v.value))}`).join(", ");
            const b = fmt(refsBefore.get(t.id) ?? []), a = fmt(after.get(t.id) ?? []);
            if (b !== a) report.push({ name: t.name, target: next.map((x) => `${x.person} ${x.strand} ${x.value}`).join(", "), before: b, after: a });
          }
        }
        const now = await photoValues();
        moved = [...now].filter(([k, v]) => before.has(k) && before.get(k) !== v).map(([k, v]) => `${before.get(k)} → ${v}`);
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) { await recomputeSphereValues(); changes.push(`references re-valued: ${(await recomputeTemplateValues()).count}`); }
    console.log(`# Calibration (reference review) — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    for (const c of changes) console.log(`- ${c}`);
    if (report.length) {
      console.log("\n## References that move\n\n| Template | Target | Before | After |\n|---|---|---|---|");
      for (const r of report) console.log(`| ${r.name} | ${r.target} | ${r.before} | ${r.after} |`);
    }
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
