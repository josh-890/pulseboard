/**
 * Intensity dimensions R2 (2026-11-30): the catalogue migration from copies to
 * dimensions (plan "Intensity catalogue restructure", ADR-0036 amendment).
 *
 *     npx tsx scripts/intensity-dimensions-r2.ts xpulse                  # dry run → report
 *     npx tsx scripts/intensity-dimensions-r2.ts xpulse --apply          # after the report is approved
 *     npx tsx scripts/intensity-dimensions-r2.ts --dev [--apply]         # dev (.env)
 *       --flaunting=showing-extreme   (default) Flaunting → Showing · Extreme
 *       --flaunting=exhibiting        Flaunting is renamed Exhibiting instead
 *
 * xpulse only — pulse has no catalogue (it gets the schema only).
 * Everything runs in ONE transaction. It takes every tick's value before and
 * after; a dry run writes the report and rolls back, so nothing changes.
 * The report goes to backups/intensity-r2-<tenant>-<time>.md (and stdout).
 *
 * Moves are lossless: a tick of the old act becomes a tick of the target act
 * for the same person in the same session (joined when it is ticked there
 * already), with its photos, anchors, notes, act extras and set exclusions;
 * the actlets given are ticked and marked on every moved photo; actlets the
 * old act had are carried over by name. Presets follow; saved filters naming
 * the old act are rewritten to the target. Then the old act goes.
 * An act or extra not found is skipped and named in the report.
 */

import dotenv from "dotenv";
import { writeFileSync, mkdirSync } from "node:fs";
import type { Prisma } from "../src/generated/prisma/client";

const args = process.argv.slice(2);
const dev = args.includes("--dev");
const apply = args.includes("--apply");
const flauntingArg = args.find((a) => a.startsWith("--flaunting="))?.split("=")[1] ?? "showing-extreme";
const TENANT = args.filter((a) => !a.startsWith("--"))[0] ?? (dev ? "default" : "");

if (!TENANT || TENANT === "pulse" || !["showing-extreme", "exhibiting"].includes(flauntingArg)) {
  console.error("usage: npx tsx scripts/intensity-dimensions-r2.ts xpulse [--apply] [--flaunting=showing-extreme|exhibiting] | --dev [--apply]");
  process.exit(1);
}
const FLAUNTING = flauntingArg as "showing-extreme" | "exhibiting";

dotenv.config({ path: dev ? ".env" : ".env.production" });

type Tx = Prisma.TransactionClient;
type Act = { id: string; name: string; scenario: string; scenarioId: string; level: number };
type TickRow = { caId: string; contributionId: string; value: number; label: string };

class DryRun extends Error {}

const out: string[] = [];
const log = (line = "") => out.push(line);
const skipped: string[] = [];
const workList: string[] = [];

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : "±0");

// ─── The catalogue, as the steps see it ─────────────────────────────────────

async function findAct(tx: Tx, scenario: string, name: string): Promise<Act | null> {
  const a = await tx.intensityAct.findFirst({
    where: { name, scenario: { name: scenario } },
    select: { id: true, name: true, level: true, scenarioId: true, scenario: { select: { name: true } } },
  });
  return a ? { id: a.id, name: a.name, level: a.level, scenarioId: a.scenarioId, scenario: a.scenario.name } : null;
}

async function needAct(tx: Tx, scenario: string, name: string): Promise<Act | null> {
  const a = await findAct(tx, scenario, name);
  if (!a) skipped.push(`${scenario} · ${name} — not in the catalogue`);
  return a;
}

async function createAct(tx: Tx, scenario: string, name: string, level: number): Promise<Act | null> {
  const existing = await findAct(tx, scenario, name);
  if (existing) return existing;
  const s = await tx.intensityScenario.findUnique({ where: { name: scenario }, select: { id: true } });
  if (!s) {
    skipped.push(`${scenario} — no such scenario (act ${name} not created)`);
    return null;
  }
  const order = (await tx.intensityAct.aggregate({ where: { scenarioId: s.id, level }, _max: { sortOrder: true } }))._max.sortOrder ?? -1;
  const a = await tx.intensityAct.create({ data: { scenarioId: s.id, name, level, sortOrder: order + 1 } });
  log(`- new act **${scenario} · ${name}** at ${fmt(level)}`);
  return { id: a.id, name, level, scenarioId: s.id, scenario };
}

async function renameAct(tx: Tx, scenario: string, from: string, to: string) {
  const a = await needAct(tx, scenario, from);
  if (!a) return null;
  const { rewriteSavedQueries } = await import("../src/lib/services/intensity-catalog-service");
  await tx.intensityAct.update({ where: { id: a.id }, data: { name: to } });
  const nameStaysTaken = (await tx.intensityAct.count({ where: { name: { equals: from, mode: "insensitive" } } })) > 0;
  await rewriteSavedQueries(tx, { kind: "act", scenario, from, to, nameStaysTaken });
  log(`- rename **${scenario} · ${from}** → **${to}**`);
  return { ...a, name: to };
}

/** An actlet group on the act with its actlets (points per act); existing ones are kept as they are */
async function ensureActlets(
  tx: Tx,
  act: Act | null,
  group: { name: string; isSide?: boolean } | null,
  actlets: { name: string; points: number; tags?: string[] }[],
) {
  if (!act) return;
  let groupId: string | null = null;
  if (group) {
    const g = await tx.intensityActletGroup.findUnique({ where: { actId_name: { actId: act.id, name: group.name } } });
    if (g) groupId = g.id;
    else {
      const order = (await tx.intensityActletGroup.aggregate({ where: { actId: act.id }, _max: { sortOrder: true } }))._max.sortOrder ?? -1;
      groupId = (await tx.intensityActletGroup.create({ data: { actId: act.id, name: group.name, isSide: group.isSide ?? false, sortOrder: order + 1 } })).id;
    }
  }
  const made: string[] = [];
  for (const x of actlets) {
    const existing = await tx.intensityActlet.findUnique({ where: { actId_name: { actId: act.id, name: x.name } } });
    if (existing) continue;
    const order = (await tx.intensityActlet.aggregate({ where: { actId: act.id }, _max: { sortOrder: true } }))._max.sortOrder ?? -1;
    const created = await tx.intensityActlet.create({ data: { actId: act.id, name: x.name, points: x.points, groupId, sortOrder: order + 1 } });
    for (const tag of x.tags ?? []) {
      const t = await tx.tagDefinition.findFirst({ where: { name: tag }, select: { id: true } });
      if (t) await tx.intensityActletTag.create({ data: { actletId: created.id, tagDefinitionId: t.id } });
      else skipped.push(`tag “${tag}” for ${act.scenario} · ${act.name} · ${x.name} — no such tag`);
    }
    made.push(`${x.name} ${signed(x.points)}`);
  }
  if (made.length) log(`- actlets on **${act.scenario} · ${act.name}**${group ? ` (${group.name})` : ""}: ${made.join(", ")}`);
}

/**
 * Every tick of `from` becomes a tick of `to` (see the header). `actlets`
 * names actlets of `to` to tick and mark on every moved photo; `addExtra`
 * names an extra added to the moved act alone (act extra, ADD).
 */
async function moveAct(tx: Tx, from: Act | null, to: Act | null, opts: { actlets?: string[]; addExtra?: string; why?: string } = {}) {
  if (!from) return;
  if (!to) {
    skipped.push(`${from.scenario} · ${from.name} — its target is not in the catalogue, left as it is`);
    return;
  }
  const target = new Map(
    (await tx.intensityActlet.findMany({ where: { actId: to.id }, select: { id: true, name: true } })).map((x) => [x.name, x.id]),
  );
  const given = (opts.actlets ?? []).map((n) => {
    const id = target.get(n);
    if (!id) throw new Error(`${to.scenario} · ${to.name} has no actlet “${n}” (moving ${from.scenario} · ${from.name})`);
    return id;
  });
  const sourceActlets = await tx.intensityActlet.findMany({ where: { actId: from.id }, select: { id: true, name: true } });
  const carry = new Map<string, string>();
  for (const s of sourceActlets) {
    const t = target.get(s.name);
    if (t) carry.set(s.id, t);
  }
  const extraId = opts.addExtra ? (await tx.intensityExtra.findUnique({ where: { name: opts.addExtra }, select: { id: true } }))?.id : undefined;
  if (opts.addExtra && !extraId) throw new Error(`No extra “${opts.addExtra}”`);

  const olds = await tx.contributionAct.findMany({
    where: { actId: from.id },
    select: {
      id: true,
      contributionId: true,
      notes: true,
      presetId: true,
      extras: { select: { extraId: true, mode: true } },
      media: { select: { mediaItemId: true, isAnchor: true, actlets: { select: { actletId: true } } } },
      actlets: { select: { actletId: true } },
      setExclusions: { select: { setId: true } },
    },
  });
  let joins = 0;
  let photos = 0;
  for (const old of olds) {
    const lost = [...old.actlets.map((x) => x.actletId), ...old.media.flatMap((m) => m.actlets.map((x) => x.actletId))].filter((id) => !carry.has(id));
    if (lost.length) {
      const names = sourceActlets.filter((s) => lost.includes(s.id)).map((s) => s.name);
      throw new Error(`${from.scenario} · ${from.name}: actlets ${[...new Set(names)].join(", ")} have no counterpart on ${to.scenario} · ${to.name}`);
    }
    let tick = await tx.contributionAct.findUnique({ where: { contributionId_actId: { contributionId: old.contributionId, actId: to.id } } });
    if (!tick) {
      tick = await tx.contributionAct.create({ data: { contributionId: old.contributionId, actId: to.id, notes: old.notes, presetId: old.presetId } });
      if (old.extras.length) await tx.contributionActExtra.createMany({ data: old.extras.map((e) => ({ contributionActId: tick!.id, ...e })) });
      if (old.setExclusions.length) await tx.setActExclusion.createMany({ data: old.setExclusions.map((x) => ({ setId: x.setId, contributionActId: tick!.id })) });
    } else {
      joins++;
      if (!tick.notes && old.notes) await tx.contributionAct.update({ where: { id: tick.id }, data: { notes: old.notes } });
    }
    const tickActlets = [...given, ...old.actlets.map((x) => carry.get(x.actletId)!)];
    if (tickActlets.length) {
      await tx.contributionActActlet.createMany({ data: tickActlets.map((actletId) => ({ contributionActId: tick!.id, actletId })), skipDuplicates: true });
    }
    if (old.media.length) {
      photos += old.media.length;
      await tx.contributionActMedia.createMany({
        data: old.media.map((m) => ({ contributionActId: tick!.id, mediaItemId: m.mediaItemId, isAnchor: m.isAnchor })),
        skipDuplicates: true,
      });
      const marks = old.media.flatMap((m) =>
        [...given, ...m.actlets.map((x) => carry.get(x.actletId)!)].map((actletId) => ({ contributionActId: tick!.id, mediaItemId: m.mediaItemId, actletId })),
      );
      if (marks.length) await tx.contributionActMediaActlet.createMany({ data: marks, skipDuplicates: true });
    }
    if (extraId) await tx.contributionActExtra.createMany({ data: [{ contributionActId: tick.id, extraId, mode: "ADD" }], skipDuplicates: true });
  }
  const presetIds = (await tx.intensityPresetAct.findMany({ where: { actId: from.id }, select: { presetId: true } })).map((p) => p.presetId);
  if (presetIds.length) await tx.intensityPresetAct.createMany({ data: presetIds.map((presetId) => ({ presetId, actId: to.id })), skipDuplicates: true });
  await tx.contributionAct.deleteMany({ where: { actId: from.id } });
  await tx.intensityAct.delete({ where: { id: from.id } });
  if (from.name.toLowerCase() !== to.name.toLowerCase() || from.scenarioId !== to.scenarioId) {
    const { rewriteSavedQueries } = await import("../src/lib/services/intensity-catalog-service");
    const nameStaysTaken = (await tx.intensityAct.count({ where: { name: { equals: from.name, mode: "insensitive" } } })) > 0;
    await rewriteSavedQueries(tx, { kind: "act", scenario: from.scenario, from: from.name, to: to.name, nameStaysTaken });
  }
  const suffix = [...(opts.actlets ?? []), ...(opts.addExtra ? [`extra ${opts.addExtra}`] : [])];
  const nominal = to.level + (await sumPoints(tx, given)) + (extraId ? (await tx.intensityExtra.findUnique({ where: { id: extraId } }))!.points : 0);
  const shift = nominal - from.level;
  log(
    `- **${from.scenario} · ${from.name}** (${fmt(from.level)}) → **${to.scenario} · ${to.name}${suffix.length ? " · " + suffix.join(" · ") : ""}** (${fmt(nominal)}${shift ? `, ${signed(shift)}` : ""}): ` +
      `${olds.length} tick${olds.length === 1 ? "" : "s"}, ${photos} photo${photos === 1 ? "" : "s"}${joins ? `, ${joins} joined` : ""}` +
      `${presetIds.length ? `, ${presetIds.length} preset${presetIds.length === 1 ? "" : "s"}` : ""}${opts.why ? ` — ${opts.why}` : ""}`,
  );
  return olds.length;
}

async function sumPoints(tx: Tx, actletIds: string[]) {
  if (!actletIds.length) return 0;
  return (await tx.intensityActlet.aggregate({ where: { id: { in: actletIds } }, _sum: { points: true } }))._sum.points ?? 0;
}

/** A giving / receiving pair → one act with a Side group (receiving ±0, giving the difference) */
async function foldPair(tx: Tx, scenario: string, base: string) {
  const rec = await findAct(tx, scenario, `${base} (receiving)`);
  const giv = await findAct(tx, scenario, `${base} (giving)`);
  if (!rec || !giv) {
    if (!(await findAct(tx, scenario, base))) skipped.push(`${scenario} · ${base} (giving / receiving) — pair not found`);
    return;
  }
  const act = await renameAct(tx, scenario, rec.name, base);
  await ensureActlets(tx, act, { name: "Side", isSide: true }, [
    { name: "receiving", points: 0 },
    { name: "giving", points: giv.level - rec.level },
  ]);
  const recId = (await tx.intensityActlet.findUnique({ where: { actId_name: { actId: rec.id, name: "receiving" } } }))!.id;
  const ticks = await tx.contributionAct.findMany({ where: { actId: rec.id }, select: { id: true, media: { select: { mediaItemId: true } } } });
  if (ticks.length) {
    await tx.contributionActActlet.createMany({ data: ticks.map((t) => ({ contributionActId: t.id, actletId: recId })), skipDuplicates: true });
    const marks = ticks.flatMap((t) => t.media.map((m) => ({ contributionActId: t.id, mediaItemId: m.mediaItemId, actletId: recId })));
    if (marks.length) await tx.contributionActMediaActlet.createMany({ data: marks, skipDuplicates: true });
  }
  await moveAct(tx, giv, act, { actlets: ["giving"] });
}

// ─── Values before and after ────────────────────────────────────────────────

async function snapshot(tx: Tx, max: number) {
  const { tickValuesSql } = await import("../src/lib/services/tag-predicates");
  const rows = await tx.$queryRaw<{ contributionActId: string; contributionId: string; value: number }[]>(tickValuesSql(max));
  const labels = await tx.contributionAct.findMany({
    where: { id: { in: rows.map((r) => r.contributionActId) } },
    select: { id: true, act: { select: { name: true, scenario: { select: { name: true } } } }, actlets: { select: { actlet: { select: { name: true } } } } },
  });
  const labelOf = new Map(
    labels.map((l) => [l.id, [l.act.scenario.name, l.act.name, ...l.actlets.map((x) => x.actlet.name).sort()].join(" · ")]),
  );
  const maxed = await tx.contributionExtra.findMany({ where: { extra: { isMax: true } }, select: { contributionId: true } });
  const ticks: TickRow[] = rows.map((r) => ({ caId: r.contributionActId, contributionId: r.contributionId, value: Number(r.value), label: labelOf.get(r.contributionActId) ?? "?" }));
  const peak = new Map<string, number>();
  for (const t of ticks) peak.set(t.contributionId, Math.max(peak.get(t.contributionId) ?? 0, t.value));
  for (const m of maxed) peak.set(m.contributionId, max);
  return { ticks, peak };
}

async function compare(tx: Tx, before: Awaited<ReturnType<typeof snapshot>>, after: Awaited<ReturnType<typeof snapshot>>) {
  const ids = [...new Set([...before.peak.keys(), ...after.peak.keys()])];
  const changed = ids.filter((id) => (before.peak.get(id) ?? null) !== (after.peak.get(id) ?? null));
  const all = await tx.sessionContribution.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      session: { select: { name: true } },
      person: { select: { icgId: true, aliases: { where: { isCommon: true }, select: { name: true }, take: 1 } } },
    },
  });
  const whoOf = new Map(all.map((c) => [c.id, `${c.person.aliases[0]?.name ?? "?"} (${c.person.icgId})`]));
  const session = new Map(all.map((c) => [c.id, c.session.name]));
  const list = (snap: typeof before, id: string) =>
    snap.ticks
      .filter((t) => t.contributionId === id)
      .sort((a, b) => b.value - a.value)
      .map((t) => `${t.label} ${fmt(t.value)}`)
      .join("; ");
  log(`\n## Werte, die sich ändern (${changed.length} von ${ids.length} bewerteten Personen-Sessions)\n`);
  if (!changed.length) log("Keine — jeder Session-Wert bleibt, wie er war.");
  else {
    log("| Person | Session | vorher → nachher | Acts vorher | Acts nachher |");
    log("|---|---|---|---|---|");
    for (const id of changed.sort((a, b) => (whoOf.get(a) ?? "").localeCompare(whoOf.get(b) ?? ""))) {
      const b = before.peak.get(id);
      const a = after.peak.get(id);
      log(`| ${whoOf.get(id)} | ${session.get(id)} | ${b === undefined ? "–" : fmt(b)} → ${a === undefined ? "–" : fmt(a)} | ${list(before, id)} | ${list(after, id)} |`);
    }
  }
  return changed.length;
}

// ─── The steps ──────────────────────────────────────────────────────────────

const POSE = { name: "Pose" };
const FRAMING = { name: "Framing" };

async function run(tx: Tx) {
  // ── 1. Solo: the presentation ladder, pose and framing
  log("\n## 1. Solo — Zeigen-Leiter, Pose, Framing\n");
  const visible = await renameAct(tx, "Solo", "Visible Pussy", "Visible");
  const showing = await renameAct(tx, "Solo", "Showing Pussy", "Showing");
  let exhibiting: Act | null;
  const flaunting = await needAct(tx, "Solo", "Flaunting Pussy");
  if (FLAUNTING === "exhibiting") exhibiting = flaunting ? await renameAct(tx, "Solo", "Flaunting Pussy", "Exhibiting") : null;
  else exhibiting = await createAct(tx, "Solo", "Exhibiting", 2.5);
  const crotch = await needAct(tx, "Solo", "Crotch Shot");

  await ensureActlets(tx, crotch, POSE, [
    { name: "Open", points: 0 },
    { name: "Wide", points: 0.5 },
    { name: "Extreme", points: 1 },
  ]);
  await ensureActlets(tx, visible, POSE, [
    { name: "Open", points: 0.5 },
    { name: "Wide", points: 1 },
    { name: "Extreme", points: 1.5 },
  ]);
  for (const act of [showing, exhibiting]) {
    await ensureActlets(tx, act, POSE, [
      { name: "Open", points: 0 },
      { name: "Wide", points: 0 },
      { name: "Extreme", points: 0.5 },
    ]);
    await ensureActlets(tx, act, FRAMING, [
      { name: "Close-up", points: 0.5, tags: ["close-up"] },
      { name: "Macro", points: 1, tags: ["macro"] },
    ]);
  }
  await moveAct(tx, await needAct(tx, "Solo", "Spread Legs"), visible, { actlets: ["Open"] });
  if (FLAUNTING === "showing-extreme") {
    const n = await moveAct(tx, flaunting, showing, { actlets: ["Extreme"], why: "Pose oder Close-up — im Viewer prüfen, ob eigentlich Close-up oder Exhibiting" });
    if (n) workList.push(`${n} Ticks von Flaunting Pussy sind jetzt Showing · Extreme. Wo es ein Close-up war: Extreme → Close-up; wo sie „into it“ ist: Exhibiting.`);
  }

  // ── 2. Anal — the actlet on the base act, points = the old difference (every value stays)
  log("\n## 2. Anal — Actlet statt Zwilling\n");
  const anal = async (scenario: string, base: string, points: number) => {
    const act = await findAct(tx, scenario, base);
    await ensureActlets(tx, act, null, [{ name: "Anal", points }]);
    return act;
  };
  const sShowing = await anal("Solo", "Showing", 1.5);
  if (exhibiting) await anal("Solo", exhibiting.name, 1.5);
  const sInsertion = await anal("Solo", "Insertion", 1.5);
  const sMasturbation = await anal("Solo", "Masturbation", 1.5);
  const sAbsurd = await anal("Solo", "Absurd Objects", 1.5);
  const sOpening = await anal("Solo", "Opening", 1.5);
  const sStretching = await anal("Solo", "Stretching Open", 1.5);
  const sFisting = await anal("Solo", "Fisting", 0.5);
  const sExtreme = await anal("Solo", "Extreme Insertion", 0.5);
  const sGaping = await anal("Solo", "Gaping", 0.5);

  await moveAct(tx, await needAct(tx, "Solo", "Showing Anus"), sShowing, { actlets: ["Anal"] });
  await moveAct(tx, await needAct(tx, "Solo", "Flaunting Anus"), FLAUNTING === "exhibiting" ? exhibiting : sShowing, {
    actlets: FLAUNTING === "exhibiting" ? ["Anal"] : ["Extreme", "Anal"],
  });
  await moveAct(tx, await needAct(tx, "Solo", "Anal Insertion"), sInsertion, { actlets: ["Anal"] });
  await moveAct(tx, await needAct(tx, "Solo", "Anal Masturbation"), sMasturbation, { actlets: ["Anal"] });
  await moveAct(tx, await needAct(tx, "Solo", "Absurd Anal Objects"), sAbsurd, { actlets: ["Anal"] });
  await moveAct(tx, await needAct(tx, "Solo", "Anal Opening"), sOpening, { actlets: ["Anal"] });
  await moveAct(tx, await needAct(tx, "Solo", "Anal Stretching Open"), sStretching, { actlets: ["Anal"] });
  await moveAct(tx, await needAct(tx, "Solo", "Anal Fisting"), sFisting, { actlets: ["Anal"] });
  await moveAct(tx, await needAct(tx, "Solo", "Extreme Anal Insertion"), sExtreme, { actlets: ["Anal"] });
  await moveAct(tx, await needAct(tx, "Solo", "Anal Gaping"), sGaping, { actlets: ["Anal"] });
  await moveAct(tx, await needAct(tx, "Solo", "Visible Anus"), visible, { why: "nur im Bild zählt nichts (Entscheidung 6)" });

  // ── 3. G-G: what she does herself is Solo
  log("\n## 3. G-G — Kopien „gleich wie Solo“ gehen in Solo auf\n");
  const solo = (name: string) => findAct(tx, "Solo", name);
  const gg = (name: string) => needAct(tx, "G-G", name);
  const flauntTo = FLAUNTING === "exhibiting" ? exhibiting : sShowing;
  const flauntActlets = FLAUNTING === "exhibiting" ? [] : ["Extreme"];
  const ggToSolo: [string, Act | null, string[]][] = [
    ["Lingerie", await solo("Lingerie"), []],
    ["Topless", await solo("Topless"), []],
    ["Implied Nude", await solo("Implied Nude"), []],
    ["Nude Posing", await solo("Nude Posing"), []],
    ["Visible Pussy", visible, []],
    ["Spread Legs", visible, ["Open"]],
    ["Showing Pussy", sShowing, []],
    ["Visible Anus", visible, []],
    ["Flaunting Pussy", flauntTo, flauntActlets],
    ["Self Unfolding", await solo("Unfolding"), []],
    ["Insertion", sInsertion, []],
    ["Showing Anus", sShowing, ["Anal"]],
    ["Self Masturbation", sMasturbation, []],
    ["Flaunting Anus", flauntTo, [...flauntActlets, "Anal"]],
    ["Self Opening", sOpening, []],
    ["Anal Insertion", sInsertion, ["Anal"]],
    ["Self Stretching Open", sStretching, []],
    ["Self Anal Opening", sOpening, ["Anal"]],
    ["Wrecked", await solo("Wrecked"), []],
    ["Prolapse", await solo("Prolapse"), []],
  ];
  for (const [name, to, actlets] of ggToSolo) await moveAct(tx, await gg(name), to, { actlets });

  // ── 4. G-G partner acts: pairs folded, anal twins as the actlet
  log("\n## 4. G-G — Partnerin-Acts: Paare mit Seiten, Anal als Actlet\n");
  await foldPair(tx, "G-G", "Fisting");
  await foldPair(tx, "G-G", "Extreme Insertion");
  const ggFisting = await anal("G-G", "Fisting", 0.5);
  const ggExtreme = await anal("G-G", "Extreme Insertion", 0.5);
  const ggStretching = await anal("G-G", "Stretching Open", 1);
  const ggOpening = await anal("G-G", "Opening", 1);
  const ggStimulation = await anal("G-G", "Stimulation", 0.5);
  await moveAct(tx, await gg("Anal Fisting (receiving)"), ggFisting, { actlets: ["receiving", "Anal"] });
  await moveAct(tx, await gg("Anal Fisting (giving)"), ggFisting, { actlets: ["giving", "Anal"] });
  await moveAct(tx, await gg("Extreme Anal Insertion (receiving)"), ggExtreme, { actlets: ["receiving", "Anal"] });
  await moveAct(tx, await gg("Extreme Anal Insertion (giving)"), ggExtreme, { actlets: ["giving", "Anal"] });
  await moveAct(tx, await gg("Anal Stretching Open (receiving)"), ggStretching, { actlets: ["Anal"] });
  await moveAct(tx, await gg("Anal Stretching Open (giving)"), ggStretching, { actlets: ["Anal"], why: "Geben = Empfangen wie bei Stretching Open" });
  await moveAct(tx, await gg("Anal Opening (receiving)"), ggOpening, { actlets: ["Anal"] });
  await moveAct(tx, await gg("Anal Opening (giving)"), ggOpening, { actlets: ["Anal"], why: "Geben = Empfangen wie bei Opening" });
  await moveAct(tx, await gg("Anal Stimulation"), ggStimulation, { actlets: ["Anal"] });

  // ── 5. G-B
  log("\n## 5. G-B — Partner-Acts; Zustände in Solo; Sex regionsneutral\n");
  await createExtra(tx, "Man present", 1, null, ["G-B", "Group"]);
  await createExtra(tx, "Several partners in turn", 0.5, null, ["Solo"]);
  const gb = (name: string) => needAct(tx, "G-B", name);
  await moveAct(tx, await gb("Nude Posing"), await solo("Nude Posing"), { addExtra: "Man present" });
  const sex = await renameAct(tx, "G-B", "Vaginal Sex", "Sex");
  await renameAct(tx, "G-B", "Vaginal Sex with Condom", "Sex with Condom");
  await foldPair(tx, "G-B", "Rimming");
  const gbSex = await anal("G-B", sex?.name ?? "Sex", 1);
  const gbCreampie = await anal("G-B", "Creampie", 0.5);
  const gbFisting = await anal("G-B", "Fisting", 0.5);
  const gbExtreme = await anal("G-B", "Extreme Insertion", 0.5);
  await moveAct(tx, await gb("Anal Sex"), gbSex, { actlets: ["Anal"] });
  await moveAct(tx, await gb("Anal Creampie"), gbCreampie, { actlets: ["Anal"] });
  await moveAct(tx, await gb("Anal Fisting"), gbFisting, { actlets: ["Anal"] });
  await moveAct(tx, await gb("Extreme Anal Insertion"), gbExtreme, { actlets: ["Anal"] });
  await moveAct(tx, await gb("Gaping"), sGaping);
  await moveAct(tx, await gb("Anal Gaping"), sGaping, { actlets: ["Anal"] });
  await moveAct(tx, await gb("Wrecked"), await solo("Wrecked"));
  await moveAct(tx, await gb("Prolapse"), await solo("Prolapse"));

  // ── 6. Group: only what needs several at once stays
  log("\n## 6. Group — nur, was mehrere gleichzeitig braucht, bleibt\n");
  const grp = (name: string) => needAct(tx, "Group", name);
  const gbAct = (name: string) => findAct(tx, "G-B", name);
  const inTurn = "Several partners in turn";
  await moveAct(tx, await grp("Nude Posing"), await solo("Nude Posing"), { addExtra: "Man present" });
  for (const name of ["Touching", "Kissing", "Petting", "Stimulation"]) await moveAct(tx, await grp(name), await gbAct(name));
  await moveAct(tx, await grp("Cunnilingus (receiving)"), await gbAct("Cunnilingus"), { addExtra: inTurn });
  await moveAct(tx, await grp("Cunnilingus (giving)"), await findAct(tx, "G-G", "Cunnilingus"), { actlets: ["giving"], addExtra: inTurn });
  for (const name of ["Handjob", "Blowjob", "Facial", "Squirting", "Creampie", "Rough Sex"]) {
    await moveAct(tx, await grp(name), await gbAct(name), { addExtra: inTurn });
  }
  await moveAct(tx, await grp("Vaginal Sex with Condom"), await gbAct("Sex with Condom"), { addExtra: inTurn });
  await moveAct(tx, await grp("Group Sex"), gbSex, { addExtra: inTurn });
  await moveAct(tx, await grp("Anal Sex"), gbSex, { actlets: ["Anal"], addExtra: inTurn });
  await moveAct(tx, await grp("Rimming (receiving)"), await gbAct("Rimming"), { actlets: ["receiving"], addExtra: inTurn });
  await moveAct(tx, await grp("Rimming (giving)"), await gbAct("Rimming"), { actlets: ["giving"], addExtra: inTurn });
  await moveAct(tx, await grp("Wrecked"), await solo("Wrecked"));
  await moveAct(tx, await grp("Prolapse"), await solo("Prolapse"));

  // ── 7. Special → Control & Dignity
  log("\n## 7. Special → Control & Dignity\n");
  const special = await tx.intensityScenario.findUnique({ where: { name: "Special" } });
  if (special) {
    const { rewriteSavedQueries } = await import("../src/lib/services/intensity-catalog-service");
    await tx.intensityScenario.update({ where: { id: special.id }, data: { name: "Control & Dignity" } });
    await rewriteSavedQueries(tx, { kind: "scenario", from: "Special", to: "Control & Dignity" });
    log("- Spalte **Special** heißt jetzt **Control & Dignity**");
  } else skipped.push("Scenario Special — not found");

  // ── 8. Signs and extras
  log("\n## 8. Signs und Extras\n");
  await extrasAndSigns(tx);
}

async function createExtra(tx: Tx, name: string, points: number, groupId: string | null, offIn: string[]) {
  if (await tx.intensityExtra.findUnique({ where: { name } })) return;
  const order = (await tx.intensityExtra.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? -1;
  const e = await tx.intensityExtra.create({ data: { name, points, groupId, sortOrder: order + 1 } });
  const scenarios = await tx.intensityScenario.findMany({ where: { name: { in: offIn } }, select: { id: true } });
  if (scenarios.length && !groupId) await tx.intensityExtraScenarioOff.createMany({ data: scenarios.map((s) => ({ extraId: e.id, scenarioId: s.id })) });
  log(`- neues Extra **${name}** ${signed(points)}${offIn.length ? ` (zählt nicht in ${offIn.join(", ")})` : ""}`);
}

async function createSign(tx: Tx, name: string, points: number, groupId: string | null) {
  const existing = await tx.intensitySign.findUnique({ where: { name } });
  if (existing) return existing;
  const order = (await tx.intensitySign.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? -1;
  const s = await tx.intensitySign.create({ data: { name, points, groupId, sortOrder: order + 1 } });
  log(`- neues Sign **${name}** ${signed(points)}`);
  return s;
}

async function holders(tx: Tx, extraId: string) {
  return tx.contributionExtra.findMany({
    where: { extraId },
    select: {
      contributionId: true,
      contribution: { select: { personId: true, session: { select: { name: true } }, person: { select: { icgId: true, aliases: { where: { isCommon: true }, select: { name: true }, take: 1 } } } } },
    },
  });
}

const who = (h: Awaited<ReturnType<typeof holders>>[number]) =>
  `${h.contribution.person.aliases[0]?.name ?? "?"} (${h.contribution.person.icgId}) · ${h.contribution.session.name}`;

async function extrasAndSigns(tx: Tx) {
  const extra = (name: string) => tx.intensityExtra.findUnique({ where: { name } });

  // Signs: Visibly Aroused, the Bondage group, With several at once — the old extras retire into them
  const aroused = await createSign(tx, "Visibly Aroused", 0.5, null);
  const oldAroused = await extra("Visibly Aroused");
  if (oldAroused) {
    await tx.intensityExtra.update({ where: { id: oldAroused.id }, data: { placeAsSignId: aroused.id } });
    log(`- Extra **Visibly Aroused** in das Sign überführt — zählt weiter, bis das Sign auf den Fotos steht (${(await holders(tx, oldAroused.id)).length} Sessions → Signs to place)`);
  }
  const bondageGroup =
    (await tx.intensitySignGroup.findUnique({ where: { name: "Bondage" } })) ?? (await tx.intensitySignGroup.create({ data: { name: "Bondage" } }));
  const bondage = await tx.intensityExtra.findMany({ where: { group: { name: "Bondage" } }, orderBy: { sortOrder: "asc" } });
  for (const b of bondage) {
    const sign = await createSign(tx, b.name, b.points, bondageGroup.id);
    await tx.intensityExtra.update({ where: { id: b.id }, data: { placeAsSignId: sign.id } });
    const n = (await holders(tx, b.id)).length;
    if (n) log(`  - Extra **${b.name}** überführt (${n} Sessions → Signs to place)`);
  }
  await createSign(tx, "With several at once", 1, null);

  // Relation: Cast Member → Relation; Partner → Life partner; Anonymous joins; Sibling / Twin is new
  const cast = await tx.intensityExtraGroup.findUnique({ where: { name: "Cast Member" } });
  let relationId = cast?.id ?? null;
  if (cast) {
    await tx.intensityExtraGroup.update({ where: { id: cast.id }, data: { name: "Relation" } });
    log("- Extra-Gruppe **Cast Member** heißt jetzt **Relation**");
  } else {
    relationId = (await tx.intensityExtraGroup.findUnique({ where: { name: "Relation" } }))?.id ?? null;
    if (!relationId) skipped.push("Extra group Cast Member / Relation — not found");
  }
  const partner = await extra("Partner");
  if (partner) {
    await tx.intensityExtra.update({ where: { id: partner.id }, data: { name: "Life partner" } });
    log("- Extra **Partner** heißt jetzt **Life partner**");
  }
  const anonymous = await extra("Anonymous");
  if (anonymous && relationId) {
    const both = await tx.contributionExtra.findMany({
      where: { extraId: anonymous.id, contribution: { intensityExtras: { some: { extra: { groupId: relationId } } } } },
      select: { contributionId: true },
    });
    if (both.length) workList.push(`${both.length} Sessions haben Anonymous und schon ein Relation-Extra — eines wählen (zählen bis dahin beide).`);
    await tx.intensityExtra.update({ where: { id: anonymous.id }, data: { groupId: relationId } });
    log("- Extra **Anonymous** in die Gruppe Relation");
  }
  if (relationId) await createExtra(tx, "Sibling / Twin", 1.5, relationId, []);
  const family = await extra("Family");
  if (family) {
    const hs = await holders(tx, family.id);
    if (hs.length) workList.push(`Family prüfen — Geschwister/Zwilling → Sibling / Twin (+1.5): ${hs.map(who).join("; ")}`);
  }

  // Cultural Taboo: stands on the person
  const taboo = (await extra("Socially Unacceptable")) ?? (await extra("Cultural Taboo"));
  if (taboo) {
    if (taboo.name !== "Cultural Taboo") {
      await tx.intensityExtra.update({ where: { id: taboo.id }, data: { name: "Cultural Taboo" } });
      log("- Extra **Socially Unacceptable** heißt jetzt **Cultural Taboo**");
    }
    if (taboo.groupId) skipped.push("Cultural Taboo sits in a group — it cannot stand on a person");
    else {
      const hs = await holders(tx, taboo.id);
      const people = [...new Set(hs.map((h) => h.contribution.personId))];
      if (people.length) {
        await tx.personIntensityExtra.createMany({ data: people.map((personId) => ({ personId, extraId: taboo.id })), skipDuplicates: true });
        await tx.contributionExtra.deleteMany({ where: { extraId: taboo.id } });
      }
      log(`- **Cultural Taboo** steht jetzt an der Person (${people.length} Personen, aus ${hs.length} Sessions) — gilt in all ihren Sessions`);
    }
  } else skipped.push("Extra Socially Unacceptable — not found");

  // Removed: Shaved (a Composer tag) and Bonus
  for (const name of ["Shaved", "Bonus"]) {
    const e = await extra(name);
    if (!e) continue;
    const hs = await holders(tx, e.id);
    await tx.intensityExtra.delete({ where: { id: e.id } });
    log(`- Extra **${name}** entfernt${hs.length ? ` — war gesetzt bei: ${hs.map(who).join("; ")}` : " (nirgends gesetzt)"}`);
  }
}

// ─── Checks after the run ───────────────────────────────────────────────────

async function checks(tx: Tx) {
  const doubled = await tx.$queryRaw<{ n: bigint }[]>`
    SELECT count(*) AS n FROM (
      SELECT mk."contributionActId", mk."mediaItemId", il."groupId" FROM "ContributionActMediaActlet" mk
      JOIN "IntensityActlet" il ON il.id = mk."actletId" WHERE il."groupId" IS NOT NULL
      GROUP BY 1, 2, 3 HAVING count(*) > 1) x`;
  const n = Number(doubled[0]?.n ?? 0);
  if (n) workList.push(`${n} Fotos tragen zwei Actlets derselben Gruppe (z. B. Open und Extreme) — im Viewer eines wählen.`);
  const left = await tx.intensityAct.findMany({ where: { scenario: { name: "Group" } }, select: { name: true }, orderBy: { level: "asc" } });
  log(`\n**Group behält:** ${left.map((a) => a.name).join(", ") || "—"}`);
  const counts = await tx.intensityScenario.findMany({ orderBy: { sortOrder: "asc" }, select: { name: true, _count: { select: { acts: true } } } });
  log(`**Acts danach:** ${counts.map((c) => `${c.name} ${c._count.acts}`).join(" · ")}`);
}

// ─── Main ───────────────────────────────────────────────────────────────────

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { runWithTenant } = await import("../src/lib/tenant-context");
  const { getIntensityMax } = await import("../src/lib/services/intensity-catalog-service");

  await runWithTenant(TENANT, async () => {
    const max = await getIntensityMax();
    const acts = await prisma.intensityAct.count();
    log(`# Intensity R2 — ${apply ? "AUSGEFÜHRT" : "Probelauf (nichts geändert)"} · ${TENANT} · ${new Date().toISOString().slice(0, 16)}`);
    log(`\nKatalog vorher: ${acts} Acts · Max ${max} · Flaunting → ${FLAUNTING === "exhibiting" ? "Exhibiting (umbenannt)" : "Showing · Extreme"}`);
    let changed = 0;
    try {
      await prisma.$transaction(
        async (tx) => {
          const before = await snapshot(tx, max);
          const filtersBefore = await tx.savedFilter.findMany({ select: { id: true, scope: true, name: true, params: true } });
          await run(tx);
          await checks(tx);
          const filtersAfter = new Map((await tx.savedFilter.findMany({ select: { id: true, params: true } })).map((f) => [f.id, f.params]));
          const rewritten = filtersBefore.filter((f) => filtersAfter.get(f.id) !== f.params);
          if (rewritten.length) {
            log(`\n## Gespeicherte Filter umgeschrieben (${rewritten.length}) — ein Act, der zum Actlet wurde, filtert jetzt das ganze Ziel-Act\n`);
            const tags = (params: string | undefined) => new URLSearchParams(params ?? "").get("tags") ?? "";
            for (const f of rewritten) log(`- ${f.scope} · **${f.name}**: \`${tags(f.params)}\` → \`${tags(filtersAfter.get(f.id))}\``);
          }
          const after = await snapshot(tx, max);
          changed = await compare(tx, before, after);
          if (!apply) throw new DryRun();
        },
        { timeout: 10 * 60_000, maxWait: 30_000 },
      );
    } catch (e) {
      if (!(e instanceof DryRun)) throw e;
    }
    if (workList.length) {
      log("\n## Arbeitsliste danach\n");
      for (const w of workList) log(`- ${w}`);
    }
    if (skipped.length) {
      log("\n## Übersprungen\n");
      for (const s of skipped) log(`- ${s}`);
    }
    log(`\n---\n${changed} Session-Werte ändern sich. ${apply ? "Angewandt." : "Nichts wurde geändert — ausführen mit --apply."}`);
  });

  const text = out.join("\n");
  mkdirSync("backups", { recursive: true });
  const file = `backups/intensity-r2-${TENANT}-${apply ? "applied" : "dry"}-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.md`;
  writeFileSync(file, text + "\n");
  console.log(text);
  console.log(`\nReport: ${file}`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
