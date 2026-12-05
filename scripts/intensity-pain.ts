/**
 * Intensity round 5b (2026-12-05): Pulling and pain (plan "Intensity catalogue round 5", ADR-0036 amendment).
 *
 *     npx tsx scripts/intensity-pain.ts xpulse            # dry run → report
 *     npx tsx scripts/intensity-pain.ts xpulse --apply    # after the report is approved (xpulse backup first)
 *     npx tsx scripts/intensity-pain.ts --dev [--apply]
 *
 * One transaction; a dry run writes the report to backups/ and rolls back (scripts/lib/intensity-migration.ts).
 * New things only — no value changes.
 *
 *   1. Playing · Pulling — she pulls at her labia, not to open them: Solo +1 (→ 4), Partner +0.5 (→ 4.5, under 5)
 *   2. Sign group Pain — worn, on top of every act of hers on the photo (like Bondage): Clamps +1 · Heavy clamps +1.5
 *   3. Solo act Self-Inflicted Pain at 8 (the Pain boundary) on a new ladder Pain — hurting herself on purpose
 */

import dotenv from "dotenv";
import { createAct, ensureActlets, findAct, log, needAct, runMigration, signed, skipped, type Tx } from "./lib/intensity-migration";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");
if (!TENANT || TENANT === "pulse") {
  console.error("usage: npx tsx scripts/intensity-pain.ts xpulse [--apply] | --dev [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });

const PULLING = "Pulls at her labia — not to open them (that is Unfolding): tugging, stretching the lips.";
const PAIN_ACT =
  "She hurts herself on purpose, with visible effect — spanking or slapping herself, a cane or crop, hot wax. A playful pat without effect is not this (Playing). Worn clamps are the sign Pain. Spanking herself, self-spanking, wax, cane.";
const SIGNS: { name: string; points: number; description: string }[] = [
  { name: "Clamps", points: 1, description: "Clamps or pegs on her breasts or labia." },
  { name: "Heavy clamps", points: 1.5, description: "Weights, many pegs, or clamps under pull." },
];

async function steps(tx: Tx) {
  // ── 1. Pulling
  log("\n## 1. Playing · Pulling — Solo +1, Partner +0.5\n");
  for (const [scenario, points] of [
    ["Solo", 1],
    ["Partner", 0.5],
  ] as const) {
    const act = await needAct(tx, scenario, "Playing");
    await ensureActlets(tx, act, null, [{ name: "Pulling", points }]);
    if (act) await tx.intensityActlet.updateMany({ where: { actId: act.id, name: "Pulling", description: null }, data: { description: PULLING } });
  }

  // ── 2. The sign group Pain
  log("\n## 2. Sign-Gruppe Pain — getragen, auf jedem ihrer Acts auf dem Foto\n");
  const group = (await tx.intensitySignGroup.findUnique({ where: { name: "Pain" } })) ?? (await tx.intensitySignGroup.create({ data: { name: "Pain" } }));
  for (const s of SIGNS) {
    if (await tx.intensitySign.findUnique({ where: { name: s.name } })) {
      skipped.push(`Sign ${s.name} — exists already`);
      continue;
    }
    const order = (await tx.intensitySign.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? -1;
    await tx.intensitySign.create({ data: { ...s, groupId: group.id, sortOrder: order + 1 } });
    log(`- neues Sign **${s.name}** ${signed(s.points)} (Pain) — ${s.description}`);
  }

  // ── 3. Self-Inflicted Pain
  log("\n## 3. Solo · Self-Inflicted Pain auf 8 — neue Leiter Pain\n");
  const ladder =
    (await tx.intensityLadder.findUnique({ where: { name: "Pain" } })) ??
    (await tx.intensityLadder.create({ data: { name: "Pain", color: "violet", sortOrder: ((await tx.intensityLadder.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1 } }));
  const had = await findAct(tx, "Solo", "Self-Inflicted Pain");
  const act = had ?? (await createAct(tx, "Solo", "Self-Inflicted Pain", 8));
  if (act && !had) {
    await tx.intensityAct.update({ where: { id: act.id }, data: { description: PAIN_ACT, ladderId: ladder.id } });
    log(`  - Leiter **Pain** · Beschreibung: „${PAIN_ACT}“`);
  }
}

runMigration({ title: "Intensity Pain", tenant: TENANT, apply, steps }).catch((e) => {
  console.error(e);
  process.exit(1);
});
