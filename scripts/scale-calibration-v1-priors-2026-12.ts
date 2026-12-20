/**
 * Scale calibration — the literature-based priors of version "v1 · 2026-12" (agreed with the user 2026-12-20 as a
 * starting point): a value on 0 … 10 for each attribute level alone (and each where × what combination), with the
 * reason and its source. A profile's prior = the sum of its levels' priors, its rationale = their reasons — so every
 * recommendation shown on the bar follows from one consistent scale (no circles of its own). The recommendation is
 * shown before answering (decided with the user); each judgment stores the recommendation it was given.
 * Refused once a recommendation has been shown (a judgment stores one): the priors shape what is shown. A frozen version
 * whose judgments were all made without a recommendation may still get them (user, 2026-12-20 — xpulse had 23 round-1
 * judgments before the recommendation existed; they stay as the unbiased control). Only data. Dry run by default.
 *
 *     npx tsx scripts/scale-calibration-v1-priors-2026-12.ts <tenant|default> [--apply]
 */

import dotenv from "dotenv";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? "";
if (!TENANT) {
  console.error("usage: npx tsx scripts/scale-calibration-v1-priors-2026-12.ts <tenant|default> [--apply]");
  process.exit(1);
}
dotenv.config({ path: TENANT === "default" ? ".env" : ".env.production" });

class DryRun extends Error {}
const VERSION = "v1 · 2026-12";

/** attribute → level → [value of this level alone, why] */
const LEVELS: Record<string, Record<number, [number, string]>> = {
  E: {
    1: [1.0, "Naked: nakedness alone causes measurable body shame (objectification; Fredrickson et al. 1998)."],
    2: [1.8, "The intimate area shown on purpose — it becomes the subject of the picture."],
    3: [3.0, "The inside visible: the first violation of the body envelope — 'animal-reminder' disgust (Haidt, Rozin et al. 1997)."],
  },
  M: {
    1: [0.5, "She poses for the region — her own intent (Display ladder D4)."],
    2: [0.9, "She actively helps the view, still without touching (D5)."],
    3: [1.4, "She handles the region herself — the most active part of showing (D6)."],
  },
  I: {
    1: [1.0, "Someone watches: the intimate is shared with another person."],
    2: [3.0, "Another person in her intimacy — the classic first milestone with a partner (cumulative sexual ladders; de Graaf 2009)."],
    3: [4.5, "Several at once or in turn — more partners, more given up."],
  },
  S: {
    1: [2.0, "Light pain — mild on the 0–10 pain scale (1–4; Serlin et al. 1995)."],
    2: [5.5, "Clear pain — moderate (5–6); slapping and choking are frequent 'no' items on performers' limit lists."],
    3: [7.0, "Strong pain — severe (7–10)."],
  },
  U: {
    1: [1.0, "Changed for a while: reddened, stretched — reversible."],
    2: [2.2, "At the limit: the body at its natural limit (gaping, load limit)."],
    3: [3.0, "Harmed: marks, prolapse, injury — the highest bodily consequence."],
  },
  W: {
    1: [3.0, "Embarrassed, shamed: dignity touched (shame; Fredrickson & Roberts 1997)."],
    2: [6.0, "Objectified, demeaned: treated as less than a person."],
    3: [8.5, "Deliberately humiliated or degraded (Humiliation Inventory; Hartling & Luchetta 1999)."],
  },
  A: {
    1: [3.5, "Restricted: tied or held — freedom of movement given up, as play."],
    2: [6.5, "A reaction forced from her that she cannot resist."],
    3: [10.0, "Her stop overridden: self-determination given up — the top anchor (10)."],
  },
  D: {
    1: [0.5, "The consequence lasts days (marks, swelling)."],
    2: [2.0, "The consequence lasts (piercing, scar)."],
  },
  O: {
    1: [1.0, "Could be seen by others."],
    2: [2.5, "Strangers watch — a social risk beyond the shoot."],
  },
};
/** G × X: [G, X] → [value, why] — disgust centres on taking in by mouth; body products rise saliva < semen < urine < faeces */
const COMBOS: [number, number, number, string][] = [
  [1, 1, 0.3, "Contact of mucous membranes with someone's saliva — the mildest taking in."],
  [2, 2, 1.5, "Someone's semen on her skin or face — a body product (pathogen disgust; Tybur et al. 2009)."],
  [3, 2, 2.5, "Semen in her or in her mouth — disgust centres on the mouth (Rozin & Fallon 1987)."],
  [4, 2, 3.5, "Semen swallowed — oral incorporation, the core of disgust."],
  [2, 3, 3.0, "Someone's urine on her — a body product above semen in disgust."],
  [3, 3, 5.0, "Urine in her or in her mouth."],
  [4, 3, 6.5, "Urine swallowed — core disgust."],
  [2, 4, 6.0, "Faeces on her — the strongest body-product disgust."],
  [3, 4, 8.5, "Faeces in her or in her mouth."],
  [4, 4, 9.5, "Faeces swallowed — the extreme of core disgust."],
];

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");

  const run = async () => {
    const changes: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const version = await tx.scaleVersion.findUnique({ where: { name: VERSION }, select: { id: true, frozenAt: true } });
        if (!version) { changes.push(`no version "${VERSION}"`); throw new DryRun(); }
        const shown = await tx.scaleJudgment.count({ where: { versionId: version.id, recommendedChoice: { not: null } } });
        if (shown) { changes.push(`version "${VERSION}" has ${shown} judgments made with a recommendation — its priors stay as they were shown`); throw new DryRun(); }
        if (version.frozenAt) changes.push(`version "${VERSION}" is frozen, but no recommendation was shown yet — its ${await tx.scaleJudgment.count({ where: { versionId: version.id } })} judgments stay as the control without one`);
        const profiles = await tx.scaleProfile.findMany({ where: { versionId: version.id }, orderBy: [{ kind: "asc" }, { sortOrder: "asc" }],
          select: { id: true, kind: true, label: true, boundary: { select: { value: true } }, levels: { select: { attribute: { select: { key: true } }, level: { select: { ordinal: true } } } } } });
        for (const p of profiles) {
          const lv = Object.fromEntries(p.levels.map((l) => [l.attribute.key, l.level.ordinal]));
          const parts: [number, string][] = [];
          for (const [k, o] of Object.entries(lv)) {
            if (k === "G" || k === "X" || !o) continue;
            const x = LEVELS[k]?.[o];
            if (!x) throw new Error(`${p.label}: no prior for ${k}${o}`);
            parts.push(x);
          }
          const g = lv.G ?? 0, x = lv.X ?? 0;
          if (g || x) {
            // the heaviest combination it dominates (as in the fit)
            const c = COMBOS.filter(([cg, cx]) => cg <= g && cx <= x).sort((a, b) => b[2] - a[2])[0];
            if (c) parts.push([c[2], c[3]]);
          }
          const value = Math.round(parts.reduce((s, [v]) => s + v, 0) * 10) / 10;
          const rationale = parts.length ? parts.map(([, why]) => why).join("\n") : "Nothing given up.";
          await tx.scaleProfile.update({ where: { id: p.id }, data: { priorValue: value, priorRationale: rationale } });
          if (p.kind !== "SYNTHETIC") changes.push(`${p.label}: ${p.boundary ? `present ${p.boundary.value} → ` : ""}prior ${value}`);
        }
        changes.push(`priors set on ${profiles.length} profiles (${profiles.filter((p) => p.kind === "SYNTHETIC").length} round-2 items)`);
        if (!apply) throw new DryRun();
      }, { timeout: 120_000, maxWait: 30_000 });
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    console.log(`# Scale calibration v1 priors — ${TENANT} — ${apply ? "APPLIED" : "dry run (rolled back, nothing changed)"}\n`);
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
