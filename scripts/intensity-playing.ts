/**
 * Intensity round 5 (2026-12-05): Playing and the plain means (plan "Intensity catalogue round 5", ADR-0036
 * amendment).
 *
 *     npx tsx scripts/intensity-playing.ts xpulse            # dry run → report
 *     npx tsx scripts/intensity-playing.ts xpulse --apply    # after the report is approved (xpulse backup first)
 *     npx tsx scripts/intensity-playing.ts --dev [--apply]
 *
 * One transaction; a dry run writes the report to backups/ and rolls back (scripts/lib/intensity-migration.ts).
 *
 *   1. New act Playing — Solo 3, Partner 4 — on the Hand ladder: playful touch at the genitals with fingers or a toy,
 *      nothing in, nothing spread, no visible pleasure. Means Finger(s) ±0 · Toy ±0 · Everyday object +0.5 · Absurd
 *      object +0.5; Region (Pussy · Anus · Delta at Insertion's Anus points); Partner: Side ±0 / ±0, Woman ±0 / Man +0.5
 *   2. Insertion and Stimulation (Solo + Partner) gain the plain means 1–2 fingers ±0 and Toy ±0; the Means actlets
 *      imply their Composer tags (fingering, sex-toy, object-insertion — missing tags are listed, not created)
 *   3. Insertion rises: Solo 3 → 3.5, Partner 4 → 4.5
 */

import dotenv from "dotenv";
import { createAct, ensureActlets, findAct, log, needAct, runMigration, setLevel, skipped, workList, type Act, type Tx } from "./lib/intensity-migration";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");
if (!TENANT || TENANT === "pulse") {
  console.error("usage: npx tsx scripts/intensity-playing.ts xpulse [--apply] | --dev [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });

const MEANS = { name: "Means" };
const SIDE = { name: "Side", isSide: true };
const PARTNER = { name: "Partner", isPartner: true };
const FINGERING = "fingering";
const TOY = "sex-toy";
const OBJECT = "object-insertion";

const DESCRIPTION: Record<string, string> = {
  Solo:
    "Playful touch at her genitals — fingers at the lips, clit or anus, a toy or an object against them; teasing. Nothing goes in (Insertion), nothing is spread open (Unfolding), no visible pleasure (Stimulation). Toying, teasing, touching herself, playing with herself, toy against.",
  Partner:
    "A partner's hand or toy plays at her genitals — or hers at theirs; teasing, without sexual stimulation (Stimulation) and without the mouth (Cunnilingus). Toying, teasing, touching, toy against.",
};

/** The Means actlets in the order the card shows them */
const ORDER = ["Finger(s)", "1–2 fingers", "3+ fingers", "Toy", "Large toy", "Everyday object", "Absurd object"];

/** Implied tags an existing actlet gets when it has none yet */
async function tagActlet(tx: Tx, act: Act | null, name: string, tags: string[]) {
  if (!act) return;
  const x = await tx.intensityActlet.findUnique({ where: { actId_name: { actId: act.id, name } }, select: { id: true, _count: { select: { tags: true } } } });
  if (!x || x._count.tags > 0) return;
  const added: string[] = [];
  for (const tag of tags) {
    const t = await tx.tagDefinition.findFirst({ where: { name: tag }, select: { id: true } });
    if (!t) {
      skipped.push(`tag “${tag}” for ${act.scenario} · ${act.name} · ${name} — no such tag`);
      continue;
    }
    await tx.intensityActletTag.create({ data: { actletId: x.id, tagDefinitionId: t.id } });
    added.push(tag);
  }
  if (added.length) log(`- **${act.scenario} · ${act.name} · ${name}** implies ${added.join(", ")}`);
}

async function orderMeans(tx: Tx, act: Act | null) {
  if (!act) return;
  const means = await tx.intensityActlet.findMany({ where: { actId: act.id, group: { name: MEANS.name } }, select: { id: true, name: true, sortOrder: true } });
  if (!means.length) return;
  const base = Math.min(...means.map((m) => m.sortOrder));
  const rank = (n: string) => (ORDER.indexOf(n) < 0 ? ORDER.length : ORDER.indexOf(n));
  const sorted = [...means].sort((a, b) => rank(a.name) - rank(b.name));
  for (const [i, m] of sorted.entries()) if (m.sortOrder !== base + i) await tx.intensityActlet.update({ where: { id: m.id }, data: { sortOrder: base + i } });
}

/** Insertion's Anus points in a column — the Region of Playing takes them */
async function anusPoints(tx: Tx, scenario: string) {
  const ins = await findAct(tx, scenario, "Insertion");
  if (!ins) return 0;
  const x = await tx.intensityActlet.findFirst({ where: { actId: ins.id, name: { in: ["Anus", "Anal"] } }, select: { points: true } });
  return x?.points ?? 0;
}

async function steps(tx: Tx) {
  const { ensureRegionGroup } = await import("../src/lib/services/intensity-presentation-migration");
  const hand = await tx.intensityLadder.findUnique({ where: { name: "Hand" }, select: { id: true } });
  if (!hand) skipped.push("Ladder Hand — not found (Playing gets no ladder, no Region)");

  // ── 1. Playing
  log("\n## 1. Playing — Solo 3, Partner 4 (Hand ladder)\n");
  for (const [scenario, level] of [
    ["Solo", 3],
    ["Partner", 4],
  ] as const) {
    const had = await findAct(tx, scenario, "Playing");
    const act = had ?? (await createAct(tx, scenario, "Playing", level));
    if (!act) continue;
    if (!had) {
      await tx.intensityAct.update({ where: { id: act.id }, data: { description: DESCRIPTION[scenario], ladderId: hand?.id ?? null } });
      log(`  - Beschreibung: „${DESCRIPTION[scenario]}“`);
    }
    if (scenario === "Partner") {
      await ensureActlets(tx, act, SIDE, [
        { name: "receiving", points: 0 },
        { name: "giving", points: 0 },
      ]);
      await ensureActlets(tx, act, PARTNER, [
        { name: "Woman", points: 0 },
        { name: "Man", points: 0.5 },
      ]);
    }
    await ensureActlets(tx, act, MEANS, [
      { name: "Finger(s)", points: 0 },
      { name: "Toy", points: 0, tags: [TOY] },
      { name: "Everyday object", points: 0.5 },
      { name: "Absurd object", points: 0.5 },
    ]);
    await orderMeans(tx, act);
    if (hand) {
      const r = await ensureRegionGroup(tx, act.id, { breasts: false, points: await anusPoints(tx, scenario) });
      log(`- Region on **${scenario} · Playing**: Pussy ±0 / Anus / Delta +${r.points}`);
    }
  }

  // ── 2. The plain means
  log("\n## 2. Insertion und Stimulation — 1–2 fingers und Toy\n");
  for (const scenario of ["Solo", "Partner"]) {
    for (const name of ["Insertion", "Stimulation"]) {
      const act = await needAct(tx, scenario, name);
      if (!act) continue;
      if (!(await tx.intensityActletGroup.findUnique({ where: { actId_name: { actId: act.id, name: MEANS.name } } }))) {
        workList.push(`${scenario} · ${name} hat keine Means-Gruppe — die neuen Mittel kommen in eine neue Gruppe Means.`);
      }
      await ensureActlets(tx, act, MEANS, [
        { name: "1–2 fingers", points: 0, tags: [FINGERING] },
        { name: "Toy", points: 0, tags: [TOY] },
      ]);
      await tagActlet(tx, act, "3+ fingers", [FINGERING]);
      if (name === "Insertion") {
        await tagActlet(tx, act, "Everyday object", [OBJECT]);
        await tagActlet(tx, act, "Absurd object", [OBJECT]);
      }
      await orderMeans(tx, act);
    }
  }

  // ── 3. Insertion rises
  log("\n## 3. Insertion steigt — Solo 3 → 3.5, Partner 4 → 4.5\n");
  await setLevel(tx, await needAct(tx, "Solo", "Insertion"), 3.5);
  await setLevel(tx, await needAct(tx, "Partner", "Insertion"), 4.5);
}

runMigration({ title: "Intensity Playing", tenant: TENANT, apply, steps }).catch((e) => {
  console.error(e);
  process.exit(1);
});
