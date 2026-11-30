/**
 * The building blocks of the intensity catalogue migrations (R2, R2b): every
 * step runs in one transaction; a dry run takes every tick's value before and
 * after, writes the report and rolls back. See scripts/intensity-dimensions-r2.ts
 * for how a move works (lossless; actlets carried by name; presets follow;
 * saved filters rewritten).
 */

import { mkdirSync, writeFileSync } from "node:fs";
import type { Prisma } from "../../src/generated/prisma/client";

export type Tx = Prisma.TransactionClient;
export type Act = { id: string; name: string; scenario: string; scenarioId: string; level: number };
type TickRow = { caId: string; contributionId: string; value: number; label: string };

export class DryRun extends Error {}

export const out: string[] = [];
export const log = (line = "") => out.push(line);
export const skipped: string[] = [];
export const workList: string[] = [];

export const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
export const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : "±0");

// ─── The catalogue, as the steps see it ─────────────────────────────────────

export async function findAct(tx: Tx, scenario: string, name: string): Promise<Act | null> {
  const a = await tx.intensityAct.findFirst({
    where: { name, scenario: { name: scenario } },
    select: { id: true, name: true, level: true, scenarioId: true, scenario: { select: { name: true } } },
  });
  return a ? { id: a.id, name: a.name, level: a.level, scenarioId: a.scenarioId, scenario: a.scenario.name } : null;
}

export async function needAct(tx: Tx, scenario: string, name: string): Promise<Act | null> {
  const a = await findAct(tx, scenario, name);
  if (!a) skipped.push(`${scenario} · ${name} — not in the catalogue`);
  return a;
}

export async function createAct(tx: Tx, scenario: string, name: string, level: number): Promise<Act | null> {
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

export async function renameAct(tx: Tx, scenario: string, from: string, to: string) {
  const a = await needAct(tx, scenario, from);
  if (!a) return null;
  const { rewriteSavedQueries } = await import("../../src/lib/services/intensity-catalog-service");
  await tx.intensityAct.update({ where: { id: a.id }, data: { name: to } });
  const nameStaysTaken = (await tx.intensityAct.count({ where: { name: { equals: from, mode: "insensitive" } } })) > 0;
  await rewriteSavedQueries(tx, { kind: "act", scenario, from, to, nameStaysTaken });
  log(`- rename **${scenario} · ${from}** → **${to}**`);
  return { ...a, name: to };
}

/** An actlet group on the act with its actlets (points per act); existing ones are kept as they are */
export async function ensureActlets(
  tx: Tx,
  act: Act | null,
  group: { name: string; isSide?: boolean; isPartner?: boolean } | null,
  actlets: { name: string; points: number; tags?: string[] }[],
) {
  if (!act) return;
  let groupId: string | null = null;
  if (group) {
    const g = await tx.intensityActletGroup.findUnique({ where: { actId_name: { actId: act.id, name: group.name } } });
    if (g) groupId = g.id;
    else {
      const order = (await tx.intensityActletGroup.aggregate({ where: { actId: act.id }, _max: { sortOrder: true } }))._max.sortOrder ?? -1;
      groupId = (
        await tx.intensityActletGroup.create({
          data: { actId: act.id, name: group.name, isSide: group.isSide ?? false, isPartner: group.isPartner ?? false, sortOrder: order + 1 },
        })
      ).id;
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
export async function moveAct(tx: Tx, from: Act | null, to: Act | null, opts: { actlets?: string[]; addExtra?: string; why?: string } = {}) {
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
    const { rewriteSavedQueries } = await import("../../src/lib/services/intensity-catalog-service");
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

export async function sumPoints(tx: Tx, actletIds: string[]) {
  if (!actletIds.length) return 0;
  return (await tx.intensityActlet.aggregate({ where: { id: { in: actletIds } }, _sum: { points: true } }))._sum.points ?? 0;
}

/** A giving / receiving pair → one act with a Side group (receiving ±0, giving the difference) */
export async function foldPair(tx: Tx, scenario: string, base: string) {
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

export async function snapshot(tx: Tx, max: number) {
  const { tickValuesSql } = await import("../../src/lib/services/tag-predicates");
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

export async function compare(tx: Tx, before: Awaited<ReturnType<typeof snapshot>>, after: Awaited<ReturnType<typeof snapshot>>) {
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

// ─── More blocks (R2b) ──────────────────────────────────────────────────────

/** Ticks and marks one actlet of the act on every tick and photo it has (the receiving side of a fold, Woman of G-G) */
export async function markAll(tx: Tx, act: Act | null, actletName: string) {
  if (!act) return 0;
  const actlet = await tx.intensityActlet.findUnique({ where: { actId_name: { actId: act.id, name: actletName } } });
  if (!actlet) throw new Error(`${act.scenario} · ${act.name} has no actlet “${actletName}”`);
  // A tick or photo that already holds an actlet of the group keeps it (re-runs, joined ticks)
  const inGroup = actlet.groupId ? { actlet: { groupId: actlet.groupId } } : { actletId: actlet.id };
  const ticks = await tx.contributionAct.findMany({
    where: { actId: act.id, actlets: { none: inGroup } },
    select: { id: true, media: { where: { actlets: { none: inGroup } }, select: { mediaItemId: true } } },
  });
  if (ticks.length) {
    await tx.contributionActActlet.createMany({ data: ticks.map((t) => ({ contributionActId: t.id, actletId: actlet.id })), skipDuplicates: true });
    const marks = ticks.flatMap((t) => t.media.map((m) => ({ contributionActId: t.id, mediaItemId: m.mediaItemId, actletId: actlet.id })));
    if (marks.length) await tx.contributionActMediaActlet.createMany({ data: marks, skipDuplicates: true });
    log(`- ${ticks.length} Ticks von **${act.scenario} · ${act.name}** tragen jetzt **${actletName}**`);
  }
  return ticks.length;
}

/** An act's level — its ticks' values move with it */
export async function setLevel(tx: Tx, act: Act | null, level: number) {
  if (!act || act.level === level) return act;
  await tx.intensityAct.update({ where: { id: act.id }, data: { level } });
  const n = await tx.contributionAct.count({ where: { actId: act.id } });
  log(`- **${act.scenario} · ${act.name}**: Level ${fmt(act.level)} → ${fmt(level)} (${n} Ticks, ${signed(level - act.level)})`);
  return { ...act, level };
}

/** An actlet's points */
export async function setActletPoints(tx: Tx, act: Act | null, name: string, points: number) {
  if (!act) return;
  const x = await tx.intensityActlet.findUnique({ where: { actId_name: { actId: act.id, name } } });
  if (!x) {
    skipped.push(`${act.scenario} · ${act.name} · ${name} — no such actlet`);
    return;
  }
  if (x.points === points) return;
  await tx.intensityActlet.update({ where: { id: x.id }, data: { points } });
  log(`- **${act.scenario} · ${act.name} · ${name}**: ${signed(x.points)} → ${signed(points)}`);
}

/** An act moves to another column as it is (its saved filters follow when the old column is renamed away) */
export async function moveToScenario(tx: Tx, act: Act | null, scenario: string) {
  if (!act) return null;
  const s = await tx.intensityScenario.findUnique({ where: { name: scenario }, select: { id: true } });
  if (!s) throw new Error(`No scenario ${scenario}`);
  if (await findAct(tx, scenario, act.name)) throw new Error(`${scenario} already has ${act.name}`);
  await tx.intensityAct.update({ where: { id: act.id }, data: { scenarioId: s.id } });
  log(`- **${act.scenario} · ${act.name}** → Spalte **${scenario}**`);
  return { ...act, scenario, scenarioId: s.id };
}

/** A boundary's title */
export async function setBoundaryTitle(tx: Tx, value: number, title: string) {
  const b = await tx.intensityBoundary.findUnique({ where: { value } });
  if (!b) {
    await tx.intensityBoundary.create({ data: { value, title } });
    log(`- neue Grenze **${fmt(value)}**: ${title}`);
  } else if (b.title !== title) {
    await tx.intensityBoundary.update({ where: { id: b.id }, data: { title } });
    log(`- Grenze **${fmt(value)}**: ${b.title} → **${title}**`);
  }
}

// ─── The harness ────────────────────────────────────────────────────────────

/**
 * Runs `steps` in one transaction on the tenant, compares every value before
 * and after, lists rewritten saved filters, and writes the report; rolls back
 * unless `apply`.
 */
export async function runMigration(o: { title: string; tenant: string; apply: boolean; intro?: string; steps: (tx: Tx) => Promise<void> }) {
  const { prisma } = await import("../../src/lib/db");
  const { runWithTenant } = await import("../../src/lib/tenant-context");
  const { getIntensityMax } = await import("../../src/lib/services/intensity-catalog-service");

  await runWithTenant(o.tenant, async () => {
    const max = await getIntensityMax();
    const acts = await prisma.intensityAct.count();
    log(`# ${o.title} — ${o.apply ? "AUSGEFÜHRT" : "Probelauf (nichts geändert)"} · ${o.tenant} · ${new Date().toISOString().slice(0, 16)}`);
    log(`\nKatalog vorher: ${acts} Acts · Max ${max}${o.intro ? ` · ${o.intro}` : ""}`);
    let changed = 0;
    try {
      await prisma.$transaction(
        async (tx) => {
          const before = await snapshot(tx, max);
          const filtersBefore = await tx.savedFilter.findMany({ select: { id: true, scope: true, name: true, params: true } });
          await o.steps(tx);
          const counts = await tx.intensityScenario.findMany({ orderBy: { sortOrder: "asc" }, select: { name: true, _count: { select: { acts: true } } } });
          log(`\n**Acts danach:** ${counts.map((c) => `${c.name} ${c._count.acts}`).join(" · ")}`);
          const filtersAfter = new Map((await tx.savedFilter.findMany({ select: { id: true, params: true } })).map((f) => [f.id, f.params]));
          const rewritten = filtersBefore.filter((f) => filtersAfter.get(f.id) !== f.params);
          if (rewritten.length) {
            log(`\n## Gespeicherte Filter umgeschrieben (${rewritten.length})\n`);
            const tags = (params: string | undefined) => new URLSearchParams(params ?? "").get("tags") ?? "";
            for (const f of rewritten) log(`- ${f.scope} · **${f.name}**: \`${tags(f.params)}\` → \`${tags(filtersAfter.get(f.id))}\``);
          }
          const after = await snapshot(tx, max);
          changed = await compare(tx, before, after);
          if (!o.apply) throw new DryRun();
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
    log(`\n---\n${changed} Session-Werte ändern sich. ${o.apply ? "Angewandt." : "Nichts wurde geändert — ausführen mit --apply."}`);
  });

  const text = out.join("\n");
  mkdirSync("backups", { recursive: true });
  const slug = o.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const file = `backups/${slug}-${o.tenant}-${o.apply ? "applied" : "dry"}-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.md`;
  writeFileSync(file, text + "\n");
  console.log(text);
  console.log(`\nReport: ${file}`);
  await prisma.$disconnect();
}
