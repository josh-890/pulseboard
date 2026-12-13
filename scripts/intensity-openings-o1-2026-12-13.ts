/**
 * Openings O1 (2026-12-13, decided with the user): being entered by another person counts the step to her
 * counterpart as Stimulation St4 does — O1 receives 4.2 → 5.5 (between St4 receives 5.1, outside, and Penetration
 * 5.9, a man in her). Solo: inside is half a step above outside — O1 self 3.5 → 4 (St4 self 3.7).
 * Mouth: depth and lead are two things. "Depth · mouth" keeps normal / deep (into the throat, +1, whoever leads); a
 * new "Lead · mouth" (insert at the mouth with a penis) says who leads — she leads 0 · he leads +1 (Facefuck: he
 * penetrates her mouth, sets pace and depth). The old option "throat, he leads" (+2) becomes deep + he leads on every
 * sentence and preset that had it, then goes.
 * The giver value of O1 (2.5) comes with the giver package.
 *
 * Dry run by default (a transaction rolled back), reporting every change and every act value that moves.
 *
 *     npx tsx scripts/intensity-openings-o1-2026-12-13.ts xpulse [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/intensity-openings-o1-2026-12-13.ts <tenant> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const DEPTH_HINT = "How deep into her mouth — into the throat or not, whoever leads.";
const DEEP_HINT = "Into the throat.";
const LEAD_HINT = "Who leads when a man is in her mouth: she (a blowjob) or he (he penetrates her mouth — Facefuck).";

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
        await setStep("Openings", "O1", { valueSelf: 4, valueReceives: 5.5 });
        // Mouth: depth and lead apart
        const depth = await tx.intensityActionExtraGroup.findFirst({ where: { name: "Depth · mouth" }, include: { options: true } });
        if (!depth) throw new Error('no extra "Depth · mouth"');
        const deep = depth.options.find((o) => o.name === "deep");
        const old = depth.options.find((o) => o.name === "throat, he leads");
        if (!deep) throw new Error('no option "Depth · mouth: deep"');
        if (deep.hint !== DEEP_HINT) {
          await tx.intensityActionExtraOption.update({ where: { id: deep.id }, data: { hint: DEEP_HINT } });
          changes.push(`Extra Depth · mouth "deep": hint "${deep.hint ?? ""}" → "${DEEP_HINT}"`);
        }
        if (depth.hint !== DEPTH_HINT) {
          await tx.intensityActionExtraGroup.update({ where: { id: depth.id }, data: { hint: DEPTH_HINT } });
          changes.push(`Extra Depth · mouth: hint "${depth.hint ?? ""}" → "${DEPTH_HINT}"`);
        }
        let lead = await tx.intensityActionExtraGroup.findFirst({ where: { actionId: depth.actionId, name: "Lead · mouth" }, include: { options: true } });
        if (!lead) {
          const later = await tx.intensityActionExtraGroup.findMany({ where: { actionId: depth.actionId, sortOrder: { gt: depth.sortOrder } } });
          for (const g of later) await tx.intensityActionExtraGroup.update({ where: { id: g.id }, data: { sortOrder: g.sortOrder + 1 } });
          lead = await tx.intensityActionExtraGroup.create({
            data: {
              actionId: depth.actionId, name: "Lead · mouth", hint: LEAD_HINT, siteIds: depth.siteIds, withWhat: ["Penis"], sortOrder: depth.sortOrder + 1,
              options: { create: [
                { name: "she leads", hint: "She sets pace and depth — a blowjob, however deep.", points: 0, sortOrder: 0 },
                { name: "he leads", hint: "He penetrates her mouth and sets pace and depth; she is used (Facefuck).", points: 1, sortOrder: 1 },
              ] },
            },
            include: { options: true },
          });
          changes.push('New extra "Lead · mouth" (insert at the mouth, with Penis): she leads 0 · he leads +1');
        }
        const heLeads = lead.options.find((o) => o.name === "he leads")!;
        if (old) {
          const contacts = await tx.photoActContact.findMany({ where: { extraOptionIds: { has: old.id } } });
          for (const c of contacts) {
            const ids = [...new Set([...c.extraOptionIds.filter((x) => x !== old.id), deep.id, heLeads.id])];
            await tx.photoActContact.update({ where: { id: c.id }, data: { extraOptionIds: ids } });
          }
          changes.push(`Sentences with "throat, he leads" → deep + he leads: ${contacts.length}`);
          const OLD = "Depth · mouth:throat, he leads";
          // Facefuck is about the lead, not the depth (he leads only); Irrumatio and Rough throat go into the throat
          const swapTo = (to: string[]) => { const swap = (v: unknown): unknown => Array.isArray(v)
            ? (v.includes(OLD) ? v.flatMap((x) => (x === OLD ? to : [x])) : v.map(swap))
            : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)])) : v; return swap; };
          for (const pr of await tx.intensityPreset.findMany()) {
            if (!JSON.stringify(pr.payload).includes(OLD)) continue;
            const to = pr.name === "Facefuck" ? ["Lead · mouth:he leads"] : ["Depth · mouth:deep", "Lead · mouth:he leads"];
            await tx.intensityPreset.update({ where: { id: pr.id }, data: { payload: swapTo(to)(pr.payload) as object } });
            changes.push(`Preset ${pr.name}: "throat, he leads" → ${to.map((x) => x.split(":")[1]).join(" + ")}`);
          }
          await tx.intensityActionExtraOption.delete({ where: { id: old.id } });
          changes.push('Extra Depth · mouth: option "throat, he leads" removed');
        }

        const after = await valuesOf();
        moves = [...after].filter(([k, v]) => before.get(k) !== v).map(([k, v]) => ({ act: k.split("|")[0]!, who: k.split("|")[1]!, from: before.get(k), to: v }));
        if (!apply) throw new DryRun();
      }, { timeout: 600_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) await recomputeSphereValues();
    console.log(`# Openings O1 2026-12-13 — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
