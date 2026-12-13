/**
 * The giver (2026-12-13, decided one by one with the user after a comparative analysis): the one who does something to
 * another carries far less than the one it is done to — except with the mouth, at the anus (direct contact) and with
 * her own bodily function. Step values stay the model (the shares of the analysis were only a calculation aid):
 *
 * - each step's "gives" value (Stimulation, Openings, On the body, Showing herself, Penetration, Body function)
 * - the abuse steps get a gives value — the perpetrator (the engine lifts the one who gives to it, 2026-12-13)
 * - the doer column of the sites: a hand at the anus +2 (half with an object between), licking her pussy −0.5, her
 *   anus +1, his anus +2 (it serves him), touching his penis +0.5
 *
 * Dry run by default (a transaction rolled back): every catalogue change, the anchor scenes (presets) with the giver's
 * value before → after against the agreed anchor, and every act value that moves.
 *
 *     npx tsx scripts/intensity-giver-2026-12-13.ts xpulse [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/intensity-giver-2026-12-13.ts <tenant> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}

const GIVES: [strand: string, code: string, gives: number][] = [
  ["Stimulation", "St1", 1], ["Stimulation", "St2", 3], ["Stimulation", "St3", 2], ["Stimulation", "St4", 2.5],
  ["Openings", "O1", 2.5], ["Openings", "O2", 3.5], ["Openings", "O3", 4.5],
  ["On the body", "A1", 2], ["On the body", "A2", 2.5], ["On the body", "A3", 2.8], ["On the body", "A4", 3],
  ["Showing herself", "D5", 1.8], ["Showing herself", "D6", 2], ["Showing herself", "D7", 2.5], ["Showing herself", "D8", 2.8], ["Showing herself", "D9", 3],
  ["Penetration", "Pe", 2.5],
  ["Body function", "K3", 6.5], ["Body function", "K4", 6.5], ["Body function", "K5", 6.5],
  ["Physical", "B1", 4], ["Physical", "B2", 4.5], ["Control", "C0", 3], ["Control", "C1", 4], ["Control", "C2", 5], ["Psychological", "P1", 5],
];
const DOER: [site: string, action: string, doer: number][] = [
  ["Anus", "touch", 2], ["Anus", "spread", 2], ["Anus", "insert", 2],
  ["His anus", "touch", 2], ["His anus", "insert", 2], ["His anus", "lick", 2],
  ["Pussy", "lick", -0.5], ["Clitoris", "lick", -0.5],
  ["Anus", "lick", 1],
  ["Penis", "touch", 0.5],
];
/** The agreed anchors: the giver's value of the scene */
const ANCHOR: Record<string, number> = {
  Fingering: 2.5, "Lesbian fingering": 2.5, "Anal fingering": 4.5, Shocker: 4.5, Fisting: 3.5, "Anal fisting": 5.5, "Nipple play": 1.5,
  "Strap-on": 2.5, Pegging: 3.5, Vibrator: 2, Handjob: 3, Footjob: 3, Kissing: 3, "Lesbian kissing": 3, Cunnilingus: 5, Blowjob: 5.5, "69": 5.5,
  Rimming: 6.5, "Rimming him": 7.5, Felching: 7, "Cum swap": 7, "Golden shower": 6, "Pee in mouth": 6.5, "Pee drinking": 6.5,
  Spanking: 4, "Pussy slapping": 4, "Breast slapping": 4, "Face slapping": 4, "Forced orgasm": 4, "Hard spanking": 4.5, "Wax play": 4.5, "Writing on the body": 5,
};

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getSphereValues, recomputeSphereValues } = await import("../src/lib/services/photo-act-value-service");
  const { getSpheresCatalog } = await import("../src/lib/services/intensity-spheres-catalog-service");
  const { getIntensityMax } = await import("../src/lib/services/intensity-catalog-service");
  const { intensityCap } = await import("../src/lib/intensity");
  const m = await import("../src/components/intensity/rating-card/rating-card-model");
  type Tx = Parameters<typeof getSpheresCatalog>[0];

  // The giver's value of each preset: the women who give; where a man acts on her with his hands or a toy, the same
  // with a woman giving (the anchors are about women)
  const giverOfPresets = async (db: Tx) => {
    const cat = await getSpheresCatalog(db);
    const cap = intensityCap(await getIntensityMax());
    const ctxV = { cap, extrasOf: () => 0, signsOf: () => 0, relationOf: () => 0 };
    const objName = (id: string | null | undefined) => (id ? cat.objects.find((o) => o.id === id)?.name ?? "" : "");
    const out = new Map<string, number>();
    for (const p of cat.presets) {
      let st;
      try { st = m.applyPreset(cat, m.sampleState(cat, m.presetSample(p.limits, p.payload), p.strandId, p.stepId), p); } catch { continue; }
      const givers = m.previewValues(cat, st, ctxV).filter((v) => v.role === "GIVES" || v.role === "BOTH");
      if (givers.length) { out.set(p.name, Math.max(...givers.map((g) => g.value))); continue; }
      const manActs = (st.contacts ?? []).filter((c) => "manPosition" in c.actor && "contributionId" in c.target && objName(c.objectId) !== "Penis");
      if (!manActs.length || (st.fills ?? []).length) continue;
      try {
        const w = m.sampleWoman(st.women.length);
        const v = m.normalise(cat, { ...st, women: [...st.women, w], men: [], sides: { ...st.sides, [w]: "GIVES" },
          contacts: (st.contacts ?? []).map((c) => ("manPosition" in c.actor ? { ...c, actor: { contributionId: w } } : c)) });
        const g = m.previewValues(cat, v, ctxV).find((x) => x.contributionId === w);
        if (g) out.set(p.name, g.value);
      } catch { /* a scene that needs the man */ }
    }
    return out;
  };

  await runWithTenant(TENANT, async () => {
    const changes: string[] = [];
    let moves: { act: string; who: string; from: number | undefined; to: number }[] = [];
    let anchors: { name: string; from: number | undefined; to: number | undefined; anchor: number }[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const sessions = (await tx.photoAct.findMany({ distinct: ["sessionId"], select: { sessionId: true } })).map((x) => x.sessionId);
        const valuesOf = async () => {
          const r = new Map<string, number>();
          for (let i = 0; i < sessions.length; i += 200) for (const rows of (await getSphereValues(sessions.slice(i, i + 200), tx)).values()) for (const row of rows) for (const a of row.acts) r.set(`${a.photoActId}|${row.contributionId}`, a.value);
          return r;
        };
        const before = await valuesOf();
        const presetsBefore = await giverOfPresets(tx);

        for (const [strandName, code, gives] of GIVES) {
          const st = await tx.intensityStep.findFirst({ where: { code, strand: { name: strandName } } });
          if (!st) throw new Error(`no step ${strandName} ${code}`);
          if (st.valueGives === gives) continue;
          await tx.intensityStep.update({ where: { id: st.id }, data: { valueGives: gives } });
          changes.push(`${strandName} ${code} ${st.name}: gives ${st.valueGives ?? "—"} → ${gives}`);
        }
        for (const [site, action, doer] of DOER) {
          const sa = await tx.intensitySiteAction.findFirst({ where: { site: { name: site }, action: { name: action } } });
          if (!sa) throw new Error(`no site-action ${site} · ${action}`);
          if (sa.pointsGiver === doer) continue;
          await tx.intensitySiteAction.update({ where: { siteId_actionId: { siteId: sa.siteId, actionId: sa.actionId } }, data: { pointsGiver: doer } });
          changes.push(`${site} · ${action}: for the doer ${sa.pointsGiver ?? "—"} → ${doer}`);
        }

        const after = await valuesOf();
        const presetsAfter = await giverOfPresets(tx);
        moves = [...after].filter(([k, v]) => before.get(k) !== v).map(([k, v]) => ({ act: k.split("|")[0]!, who: k.split("|")[1]!, from: before.get(k), to: v }));
        anchors = Object.entries(ANCHOR).map(([name, anchor]) => ({ name, anchor, from: presetsBefore.get(name), to: presetsAfter.get(name) }));
        if (!apply) throw new DryRun();
      }, { timeout: 900_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (apply) await recomputeSphereValues();
    console.log(`# The giver 2026-12-13 — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
    console.log(`## Catalogue (${changes.length})\n`);
    for (const c of changes) console.log(`- ${c}`);
    console.log(`\n## Anchor scenes — the giver (preset; a woman giving where a man acts on her)\n`);
    console.log("| Scene | before | after | anchor | |\n|---|---|---|---|---|");
    for (const a of anchors) console.log(`| ${a.name} | ${a.from ?? "—"} | ${a.to ?? "—"} | ${a.anchor} | ${a.to == null ? "no giver" : Math.abs(a.to - a.anchor) < 0.05 ? "✓" : `off ${a.to > a.anchor ? "+" : ""}${Math.round((a.to - a.anchor) * 10) / 10}`} |`);
    const hist = new Map<string, number>();
    for (const mv of moves) { const k = `${mv.from} → ${mv.to}`; hist.set(k, (hist.get(k) ?? 0) + 1); }
    console.log(`\n## Act values that move (${moves.length})\n`);
    for (const [k, n] of [...hist].sort((a, b) => b[1] - a[1])) console.log(`- ${k}: ${n}`);
    const up = moves.filter((mv) => mv.to > (mv.from ?? 0));
    if (up.length) {
      const acts = await prisma.photoAct.findMany({ where: { id: { in: up.map((b) => b.act) } }, select: { id: true, strand: { select: { name: true } }, step: { select: { code: true } }, mediaItem: { select: { filename: true } } } });
      console.log(`\n## Values that rise (${up.length})\n`);
      for (const b of up.slice(0, 40)) { const a = acts.find((x) => x.id === b.act); console.log(`- ${a?.mediaItem?.filename ?? b.act} · ${a?.strand?.name} ${a?.step?.code ?? ""}: ${b.from} → ${b.to}`); }
    }
    if (!apply) console.log("\nNothing was changed — run with --apply.");
  });
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
