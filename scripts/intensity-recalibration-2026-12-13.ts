/**
 * Recalibration 2026-12-13 (decided one by one with the user): the user's own edits after the scene calibration came
 * from a partial misunderstanding of how the score is built; this sets the agreed values instead.
 *
 * - Showing herself: the ladder D4 2 · D5 2.8 · D6 3.5 · D7 4 · D8 5 · D9 6.6 — showing and opening nearly overlap,
 *   opening after Revealing is a small technical step (D6 → D7 only half a step); anal premium D1 0 · D2 0 · D3 0.5 ·
 *   D4 0.8 · D5 0.3 · D6 0.3 (nothing of it is shown when dressed; at Nude only by the way); matrix Clear × M 0 and
 *   Clear × S −0.2 (the default presentation is neutral)
 * - Stimulation: St4 Pleasuring self 3.7 (half a step above St3 Petting)
 * - Finish: Swallowed is a level above Inside her — Inside her becomes F4 (7), Swallowed F5 at 7.5
 * - Shocker: a description that does not say who gives
 *
 * Dry run by default (a transaction rolled back), reporting every change and every act value that moves.
 *
 *     npx tsx scripts/intensity-recalibration-2026-12-13.ts xpulse [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/intensity-recalibration-2026-12-13.ts <tenant> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const SHOCKER = "Fingers of one hand in her pussy and her anus at the same time — both openings at once.";

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  await runWithTenant(TENANT, async () => {
    const changes: string[] = [];
    let moves: { act: string; who: string; from: number | undefined; to: number }[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const strand = async (name: string) => {
          const s = await tx.intensityStrand.findFirst({ where: { name }, include: { steps: true } });
          if (!s) throw new Error(`no strand ${name}`);
          return s;
        };
        const sessions = (await tx.photoAct.findMany({ distinct: ["sessionId"], select: { sessionId: true } })).map((x) => x.sessionId);
        const valuesOf = async () => {
          const m = new Map<string, number>();
          for (let i = 0; i < sessions.length; i += 200) for (const rows of (await getSphereValues(sessions.slice(i, i + 200), tx)).values()) for (const r of rows) for (const a of r.acts) m.set(`${a.photoActId}|${r.contributionId}`, a.value);
          return m;
        };
        const before = await valuesOf();

        const setStep = async (strandName: string, code: string, data: { valueSelf?: number; valueReceives?: number; anusPoints?: number }) => {
          const s = await strand(strandName);
          const st = s.steps.find((x) => x.code === code);
          if (!st) throw new Error(`no step ${strandName} ${code}`);
          const diff = (Object.keys(data) as (keyof typeof data)[]).filter((k) => st[k] !== data[k]).map((k) => `${k} ${st[k] ?? "—"} → ${data[k]}`);
          if (!diff.length) return;
          await tx.intensityStep.update({ where: { id: st.id }, data });
          changes.push(`${strandName} ${code} ${st.name}: ${diff.join(" · ")}`);
        };
        // Showing herself
        await setStep("Showing herself", "D1", { anusPoints: 0 });
        await setStep("Showing herself", "D2", { anusPoints: 0 });
        await setStep("Showing herself", "D3", { anusPoints: 0.5 });
        await setStep("Showing herself", "D4", { valueSelf: 2, anusPoints: 0.8 });
        await setStep("Showing herself", "D5", { valueSelf: 2.8, anusPoints: 0.3 });
        await setStep("Showing herself", "D6", { valueSelf: 3.5, anusPoints: 0.3 });
        await setStep("Showing herself", "D7", { valueSelf: 4 });
        await setStep("Showing herself", "D8", { valueSelf: 5 });
        await setStep("Showing herself", "D9", { valueSelf: 6.6 });
        const dsp = await strand("Showing herself");
        const matrix = (dsp.matrix as number[][] | null)?.map((r) => [...r]);
        if (matrix) {
          const was = [...matrix[1]!];
          matrix[1]![2] = -0.2; matrix[1]![3] = 0;
          if (was[2] !== -0.2 || was[3] !== 0) {
            await tx.intensityStrand.update({ where: { id: dsp.id }, data: { matrix } });
            changes.push(`Showing herself matrix Clear row: ${was.join(" ")} → ${matrix[1]!.join(" ")}`);
          }
        }
        // Stimulation
        await setStep("Stimulation", "St4", { valueSelf: 3.7 });
        // Finish: Inside her F4 (7), Swallowed F5 (7.5) — codes swapped through a free code
        const fin = await strand("Finish");
        const swallowed = fin.steps.find((x) => x.name === "Swallowed");
        const inside = fin.steps.find((x) => x.name === "Inside her");
        if (!swallowed || !inside) throw new Error("Finish: Swallowed / Inside her not found");
        if (swallowed.code !== "F5" || inside.code !== "F4") {
          const [so, io, sc, ic] = [swallowed.sortOrder, inside.sortOrder, swallowed.code, inside.code];
          await tx.intensityStep.update({ where: { id: swallowed.id }, data: { code: `${sc}-tmp` } });
          await tx.intensityStep.update({ where: { id: inside.id }, data: { code: sc, sortOrder: Math.min(so, io) } });
          await tx.intensityStep.update({ where: { id: swallowed.id }, data: { code: ic, sortOrder: Math.max(so, io) } });
          changes.push(`Finish: Inside her ${ic} → ${sc}, Swallowed ${sc} → ${ic} (order swapped)`);
        }
        if (swallowed.valueReceives !== 7.5) {
          await tx.intensityStep.update({ where: { id: swallowed.id }, data: { valueReceives: 7.5 } });
          changes.push(`Finish Swallowed: valueReceives ${swallowed.valueReceives} → 7.5`);
        }
        // Shocker
        const shocker = await tx.intensityPreset.findFirst({ where: { name: "Shocker" } });
        if (shocker && shocker.description !== SHOCKER) {
          await tx.intensityPreset.update({ where: { id: shocker.id }, data: { description: SHOCKER } });
          changes.push(`Preset Shocker: description "${shocker.description ?? ""}" → "${SHOCKER}"`);
        }

        const after = await valuesOf();
        moves = [...after].filter(([k, v]) => before.get(k) !== v).map(([k, v]) => ({ act: k.split("|")[0]!, who: k.split("|")[1]!, from: before.get(k), to: v }));
        if (!apply) throw new DryRun();
      }, { timeout: 600_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) await recomputeSphereValues();
    console.log(`# Recalibration 2026-12-13 — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    console.log(`## Catalogue (${changes.length})\n`);
    for (const c of changes) console.log(`- ${c}`);
    const hist = new Map<string, number>();
    for (const mv of moves) { const k = `${mv.from} → ${mv.to}`; hist.set(k, (hist.get(k) ?? 0) + 1); }
    console.log(`\n## Act values that move (${moves.length})\n`);
    for (const [k, n] of [...hist].sort((a, b) => b[1] - a[1])) console.log(`- ${k}: ${n}`);
    const big = moves.filter((mv) => Math.abs(mv.to - (mv.from ?? 0)) >= 0.5);
    if (big.length) {
      const acts = await prisma.photoAct.findMany({ where: { id: { in: big.map((b) => b.act) } }, select: { id: true, strand: { select: { name: true } }, step: { select: { code: true } }, mediaItem: { select: { filename: true } } } });
      console.log(`\n## Moves of 0.5 or more (${big.length})\n`);
      for (const b of big.slice(0, 40)) { const a = acts.find((x) => x.id === b.act); console.log(`- ${a?.mediaItem?.filename ?? b.act} · ${a?.strand?.name} ${a?.step?.code ?? ""}: ${b.from} → ${b.to}`); }
    }
    if (!apply) console.log("\nNothing was changed — run with --apply.");
  });
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
