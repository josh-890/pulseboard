/**
 * Intensity dimensions R2b (2026-12-01): the catalogue after grilling round 2
 * (plan "Intensity catalogue restructure", section "Grilling 2", Q1–Q27).
 *
 *     npx tsx scripts/intensity-dimensions-r2b.ts xpulse            # dry run → report
 *     npx tsx scripts/intensity-dimensions-r2b.ts xpulse --apply    # after the report is approved (xpulse backup first)
 *     npx tsx scripts/intensity-dimensions-r2b.ts --dev [--apply]
 *
 * One transaction; a dry run writes the report to backups/ and rolls back
 * (scripts/lib/intensity-migration.ts). Needs the migration
 * 20261201090000_intensity_partner_group (the partner group flag).
 *
 *   0. Pose actlets: Open / Wide / Extreme → Spread / Wide spread / Extreme spread
 *   1. Boundaries 3.5 Sexual Display, 5 Interpersonal Sexual, 6 Body Protection
 *   2. Solo: Masturbation → Stimulation; Means and Climax; Absurd Objects,
 *      Squirting, Wrecked into actlets; Body as Playground → Experimenting; Sensual
 *   3. Partner: G-G and G-B are one column; Woman / Man per photo; sides on the
 *      hand acts; Insertion and Pissing new; Sex 5.5 with Condom and + Toy;
 *      Facial and Swallowing → Cumshot
 *   4. Group: Spitroast · Anal; Double Penetration with Openings
 *   5. Control & Dignity: Forced Orgasm · Squirting; Degradation
 */

import dotenv from "dotenv";
import {
  createAct,
  ensureActlets,
  findAct,
  log,
  markAll,
  moveAct,
  moveToScenario,
  needAct,
  renameAct,
  runMigration,
  setActletPoints,
  setBoundaryTitle,
  setLevel,
  skipped,
  workList,
  type Tx,
} from "./lib/intensity-migration";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");
if (!TENANT || TENANT === "pulse") {
  console.error("usage: npx tsx scripts/intensity-dimensions-r2b.ts xpulse [--apply] | --dev [--apply]");
  process.exit(1);
}
dotenv.config({ path: dev ? ".env" : ".env.production" });

const MEANS = { name: "Means" };
const CLIMAX = { name: "Climax" };
const PARTNER = { name: "Partner", isPartner: true };
const SIDE = { name: "Side", isSide: true };
const meansOf = (absurd: number) => [
  { name: "3+ fingers", points: 0.5 },
  { name: "Large toy", points: 0.5 },
  { name: "Everyday object", points: 0.5 },
  { name: "Absurd object", points: absurd },
];

async function renameScenario(tx: Tx, from: string, to: string) {
  const s = await tx.intensityScenario.findUnique({ where: { name: from } });
  if (!s) {
    if (!(await tx.intensityScenario.findUnique({ where: { name: to } }))) skipped.push(`Scenario ${from} — not found`);
    return;
  }
  const { rewriteSavedQueries } = await import("../src/lib/services/intensity-catalog-service");
  await tx.intensityScenario.update({ where: { id: s.id }, data: { name: to } });
  await rewriteSavedQueries(tx, { kind: "scenario", from, to });
  log(`- Spalte **${from}** heißt jetzt **${to}**`);
}

async function steps(tx: Tx) {
  // ── 0. Pose names
  log("\n## 0. Pose-Namen\n");
  const POSE_NAMES: Record<string, string> = { Open: "Spread", Wide: "Wide spread", Extreme: "Extreme spread" };
  const pose = await tx.intensityActlet.findMany({
    where: { group: { name: "Pose" }, name: { in: Object.keys(POSE_NAMES) } },
    select: { id: true, name: true, act: { select: { name: true } } },
  });
  for (const x of pose) await tx.intensityActlet.update({ where: { id: x.id }, data: { name: POSE_NAMES[x.name]! } });
  log(pose.length ? `- ${pose.length} Pose-Actlets umbenannt (Open → Spread, Wide → Wide spread, Extreme → Extreme spread)` : "- schon umbenannt");

  // ── 1. Boundaries
  log("\n## 1. Grenzen\n");
  await setBoundaryTitle(tx, 3.5, "Sexual Display Boundary");
  await setBoundaryTitle(tx, 5, "Interpersonal Sexual Boundary");
  await setBoundaryTitle(tx, 6, "Body Protection Boundary");

  // ── 2. Solo
  log("\n## 2. Solo — Stimulation, Means, Climax, Experimenting, Sensual\n");
  const stim = (await findAct(tx, "Solo", "Stimulation")) ?? (await renameAct(tx, "Solo", "Masturbation", "Stimulation"));
  const ins = await needAct(tx, "Solo", "Insertion");
  await ensureActlets(tx, ins, MEANS, meansOf(1));
  await ensureActlets(tx, stim, MEANS, meansOf(0.5));
  await ensureActlets(tx, stim, CLIMAX, [
    { name: "Orgasm", points: 0.5 },
    { name: "Squirting", points: 1.5 },
  ]);
  const absurd = await moveAct(tx, await needAct(tx, "Solo", "Absurd Objects"), ins, { actlets: ["Absurd object"] });
  if (absurd) workList.push(`${absurd} Ticks von Absurd Objects sind jetzt Insertion · Absurd object — wo sie Lust zeigt: Stimulation · Absurd object (gleicher Wert).`);
  await moveAct(tx, await needAct(tx, "Solo", "Squirting"), stim, { actlets: ["Squirting"] });
  if (!(await findAct(tx, "Solo", "Experimenting"))) await renameAct(tx, "Solo", "Body as Playground", "Experimenting");
  const gaping = await needAct(tx, "Solo", "Gaping");
  await ensureActlets(tx, gaping, null, [{ name: "Wrecked", points: 1 }]);
  await moveAct(tx, await needAct(tx, "Solo", "Wrecked"), gaping, { actlets: ["Wrecked"] });
  for (const name of ["Lingerie", "Topless", "Implied Nude", "Nude Posing", "Crotch Shot"]) {
    await ensureActlets(tx, await needAct(tx, "Solo", name), null, [{ name: "Sensual", points: 0.5 }]);
  }

  // ── 3. Partner
  log("\n## 3. Partner — G-G und G-B werden eine Spalte\n");
  await renameScenario(tx, "G-G", "Partner");
  const p = (name: string) => findAct(tx, "Partner", name);
  if (!(await p("Light Petting"))) await renameAct(tx, "Partner", "Petting", "Light Petting");
  if (await findAct(tx, "G-B", "Petting")) await renameAct(tx, "G-B", "Petting", "Light Petting");
  if (!(await p("Experimenting"))) await renameAct(tx, "Partner", "Body as Playground", "Experimenting");
  await setLevel(tx, await p("Opening"), 4.5);

  // The acts done with a woman or a man: the Partner group; every tick there so far was with a woman
  const withBoth: [string, number][] = [
    ["Touching", 0.5],
    ["Kissing", 0.5],
    ["Light Petting", 0.5],
    ["Unfolding", 0.5],
    ["Opening", 0.5],
    ["Stimulation", 0],
    ["Cunnilingus", 0],
    ["Stretching Open", 0],
    ["Experimenting", 0],
    ["Rimming", 1],
    ["Extreme Insertion", 0],
    ["Fisting", 0],
  ];
  for (const [name, man] of withBoth) {
    let act = await p(name);
    // An act only G-B had: it comes over as the Partner act, its ticks with a man
    const fromGb = !act;
    if (!act) act = await moveToScenario(tx, await findAct(tx, "G-B", name), "Partner");
    if (!act) {
      skipped.push(`Partner · ${name} — neither in G-G nor in G-B`);
      continue;
    }
    await ensureActlets(tx, act, PARTNER, [
      { name: "Woman", points: 0 },
      { name: "Man", points: man },
    ]);
    await markAll(tx, act, fromGb ? "Man" : "Woman");
  }
  // Every direction: the hand acts and Stimulation get sides (same hurdle both ways — R4 calibrates)
  for (const name of ["Unfolding", "Opening", "Stretching Open", "Experimenting", "Stimulation"]) {
    await ensureActlets(tx, await p(name), SIDE, [
      { name: "receiving", points: 0 },
      { name: "giving", points: 0 },
    ]);
  }
  const pStim = await p("Stimulation");
  await ensureActlets(tx, pStim, MEANS, meansOf(0.5));
  await ensureActlets(tx, pStim, CLIMAX, [
    { name: "Orgasm", points: 0 },
    { name: "Squirting", points: 0.5 },
  ]);
  // New: Insertion by / at a partner (mechanical, to show), Pissing with a partner (consensual)
  const pIns = await createAct(tx, "Partner", "Insertion", 4);
  await ensureActlets(tx, pIns, SIDE, [
    { name: "receiving", points: 0 },
    { name: "giving", points: 0 },
  ]);
  await ensureActlets(tx, pIns, PARTNER, [
    { name: "Woman", points: 0 },
    { name: "Man", points: 0.5 },
  ]);
  await ensureActlets(tx, pIns, MEANS, meansOf(1));
  await ensureActlets(tx, pIns, null, [{ name: "Anal", points: 1.5 }]);
  const pPiss = await createAct(tx, "Partner", "Pissing", 6);
  await ensureActlets(tx, pPiss, SIDE, [
    { name: "receiving", points: 1 },
    { name: "giving", points: 0.5 },
  ]);
  await ensureActlets(tx, pPiss, PARTNER, [
    { name: "Woman", points: 0 },
    { name: "Man", points: 0 },
  ]);
  // G-G copies that are actlets now
  await moveAct(tx, await p("Absurd Objects"), pStim, { actlets: ["Absurd object", "Woman"] });
  await moveAct(tx, await p("Squirting"), pStim, { actlets: ["Squirting", "Woman"] });

  // G-B: the acts done with both join their Partner act with Man
  const gb = (name: string) => findAct(tx, "G-B", name);
  for (const [name] of withBoth) {
    const from = await gb(name);
    if (!from) continue;
    await moveAct(tx, from, await p(name), { actlets: name === "Cunnilingus" ? ["Man", "receiving"] : ["Man"] });
  }
  await moveAct(tx, await gb("Squirting"), pStim, { actlets: ["Squirting", "Man"], why: "mit einem Mann jetzt 5,5 (vorher 6) — R4" });
  // Sex: 5.5, the condom −0.5, a toy in the second opening +1.5, anal stays at 7
  const sex = await setLevel(tx, await needAct(tx, "G-B", "Sex"), 5.5);
  await ensureActlets(tx, sex, null, [
    { name: "Condom", points: -0.5 },
    { name: "+ Toy (double)", points: 1.5 },
  ]);
  await setActletPoints(tx, sex, "Anal", 1.5);
  await moveAct(tx, await gb("Sex with Condom"), sex, { actlets: ["Condom"] });
  await moveAct(tx, await gb("Double Penetration with Toy"), sex, { actlets: ["+ Toy (double)"] });
  // The finish: Cumshot on the body, the face or the mouth; swallowed
  const cumshot = await createAct(tx, "G-B", "Cumshot", 5.5);
  await ensureActlets(tx, cumshot, { name: "Finish" }, [
    { name: "Face", points: 0.5 },
    { name: "Mouth", points: 0.5 },
  ]);
  await ensureActlets(tx, cumshot, null, [{ name: "Swallowed", points: 0.5 }]);
  const facial = await moveAct(tx, await gb("Facial"), cumshot, { actlets: ["Face"] });
  if (facial) workList.push(`${facial} Ticks von Facial sind jetzt Cumshot · Face — wo es in den Mund ging: Mouth.`);
  await moveAct(tx, await gb("Swallowing"), cumshot, { actlets: ["Mouth", "Swallowed"] });
  // What is left in G-B needs a man — it moves over as it is; then G-B goes
  const g = await tx.intensityScenario.findUnique({ where: { name: "G-B" }, include: { acts: { select: { id: true } } } });
  const partner = await tx.intensityScenario.findUnique({ where: { name: "Partner" } });
  if (g && partner) {
    const rest = await tx.intensityAct.findMany({ where: { scenarioId: g.id }, select: { name: true } });
    for (const a of rest) await moveToScenario(tx, await gb(a.name), "Partner");
    const presets = await tx.intensityPreset.updateMany({ where: { scenarioId: g.id }, data: { scenarioId: partner.id } });
    if (presets.count) log(`- ${presets.count} Presets von G-B gehören jetzt zu Partner`);
    const { rewriteSavedQueries } = await import("../src/lib/services/intensity-catalog-service");
    await rewriteSavedQueries(tx, { kind: "scenario", from: "G-B", to: "Partner" });
    await tx.intensityScenario.delete({ where: { id: g.id } });
    log("- Spalte **G-B** aufgelöst — gespeicherte Filter auf G-B zeigen auf Partner");
    workList.push("Das Extra Man present zählt jetzt auch in Partner — bei Acts mit Man pro Tick abwählen, wo es nicht passt.");
  }

  // ── 4. Group
  log("\n## 4. Group — Spitroast · Anal, Double Penetration mit Openings\n");
  const spit = await needAct(tx, "Group", "Spitroast");
  await ensureActlets(tx, spit, null, [{ name: "Anal", points: 1 }]);
  await moveAct(tx, await needAct(tx, "Group", "Spitroast Anal"), spit, { actlets: ["Anal"] });
  const dp = await needAct(tx, "Group", "Double Penetration");
  await ensureActlets(tx, dp, { name: "Openings" }, [
    { name: "Same opening", points: 0.5 },
    { name: "Airtight", points: 1 },
  ]);
  await ensureActlets(tx, dp, null, [{ name: "Anal", points: 0.5 }]);
  await moveAct(tx, await needAct(tx, "Group", "Double Vaginal"), dp, { actlets: ["Same opening"] });
  await moveAct(tx, await needAct(tx, "Group", "Double Anal"), dp, { actlets: ["Same opening", "Anal"] });
  await moveAct(tx, await needAct(tx, "Group", "Airtight"), dp, { actlets: ["Airtight"] });

  // ── 5. Control & Dignity
  log("\n## 5. Control & Dignity\n");
  const forced = await needAct(tx, "Control & Dignity", "Forced Orgasm");
  await ensureActlets(tx, forced, null, [{ name: "Squirting", points: 0.5 }]);
  await moveAct(tx, await needAct(tx, "Control & Dignity", "Forced Squirting"), forced, { actlets: ["Squirting"] });
  if (!(await findAct(tx, "Control & Dignity", "Degradation"))) await renameAct(tx, "Control & Dignity", "Degradation as Theme", "Degradation");

  // ── Checks
  const doubled = await tx.$queryRaw<{ n: bigint }[]>`
    SELECT count(*) AS n FROM (
      SELECT mk."contributionActId", mk."mediaItemId", il."groupId" FROM "ContributionActMediaActlet" mk
      JOIN "IntensityActlet" il ON il.id = mk."actletId"
      JOIN "IntensityActletGroup" g ON g.id = il."groupId" AND NOT g."isSide"
      GROUP BY 1, 2, 3 HAVING count(*) > 1) x`;
  const n = Number(doubled[0]?.n ?? 0);
  if (n) workList.push(`${n} Fotos tragen zwei Actlets derselben Gruppe — im Viewer eines wählen.`);
}

runMigration({ title: "Intensity R2b", tenant: TENANT, apply, steps }).catch((e) => {
  console.error(e);
  process.exit(1);
});
