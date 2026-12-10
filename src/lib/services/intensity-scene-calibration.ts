// The scene calibration (ADR-0036 amendment 2026-12-09/10) as data: the catalogue the calibration settled on, by
// names, written onto a tenant's spheres catalogue — values that differ are updated, new steps / modifiers / extras are
// created, presets upserted by name; nothing is deleted. Runs inside the caller's transaction, so a dry run sees its
// own writes (and the value moves they cause) and rolls back. Used by scripts/intensity-scene-calibration.ts.
import type { Prisma } from "@/generated/prisma/client";
import { parsePresetPayload } from "@/lib/intensity-spheres";
import { CONNECTION_BONUS_KEY, parseConnectionBonus, type ConnectionBonus } from "@/lib/contact-value";
import { OBJECT_SCALE_KEY, parseObjectScale, type ObjectScale } from "@/lib/intensity-objects";
import { getSphereValues } from "@/lib/services/photo-act-value-service";

type Tx = Prisma.TransactionClient;
type Num = number | null;

export type CalibrationStep = {
  code: string; name: string; description: string | null; sortOrder: number;
  valueSelf: Num; valueReceives: Num; valueGives: Num; manBonus: number;
  anusPoints: Num; includesSize: boolean; frameSurcharge: number; isNew: boolean;
};
export type CalibrationOption = { name: string; points: number; pointsReceiver: Num; pointsGiver: Num; pointsGiverMan: Num };
export type CalibrationModifier = { name: string; kind: "TOGGLE" | "ONE" | "MULTI"; load: boolean; giverOnly: boolean; perPerson: boolean; isNew: boolean; options: CalibrationOption[] };
export type CalibrationStrand = { sphere: string; name: string; matrix: number[][] | null; steps: CalibrationStep[]; modifiers: CalibrationModifier[] };
export type CalibrationData = {
  catalogue: {
    strands: CalibrationStrand[];
    siteActions: { site: string; action: string; points: number; pointsGiver: Num }[];
    extraGroups: { action: string; name: string; hint?: string | null; sites: string[]; withWhat: string[]; isNew: boolean; options: { name: string; hint?: string | null; points: number; pointsGiver: Num }[] }[];
    objectScale: Pick<ObjectScale, "classes" | "weirdPoints">;
    bonus: ConnectionBonus;
  };
  texts: {
    steps: { strand: string; code: string; name?: string; description: string }[];
    modifiers: { strand: string; name: string; hint: string }[];
  };
  presets: { name: string; aliases: string[]; description?: string | null; strand: string; step: string | null; payload: unknown; limits: Record<string, Num>; expected: Num }[];
  /** Existing presets whose combination the calibration corrects (seed faults, decided fixes); the others keep theirs */
  correct: string[];
  /** Presets renamed first, where the old name exists and the new one is free (Gaping → Pussy gape: name and gape agree) */
  renames?: { from: string; to: string }[];
};

export type CalibrationReport = {
  changes: string[];
  created: string[];
  presets: { created: string[]; changed: string[]; kept: string[]; unchanged: number };
  /** Stored value → the value now (the code's cap and rules, before the catalogue changes) */
  capMoves: string[];
  /** The value now → after the calibration */
  moves: { d: number; line: string }[];
  movesBy: Record<string, number>;
};

const r1 = (x: number) => Math.round(x * 10) / 10;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** A value compared by content, not by the order its keys were stored in */
const canon = (v: unknown): unknown => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, canon(x)])) : v);
const fmt = (v: unknown) => (v === null || v === undefined ? "—" : typeof v === "number" ? String(r1(v)) : JSON.stringify(v));

/** Names the data uses that the catalogue lacks (things marked new excepted) — empty means it fits */
export function missingNames(data: CalibrationData, have: {
  strands: { name: string; steps: string[]; modifiers: { name: string; options: string[] }[] }[];
  sites: string[]; actions: { name: string; fills: boolean; instruments: string[]; groups: { name: string; options: string[] }[] }[]; objects: string[];
}): string[] {
  const out: string[] = [];
  const strandOf = (n: string) => have.strands.find((s) => s.name === n);
  for (const s of data.catalogue.strands) {
    const h = strandOf(s.name);
    if (!h) { out.push(`strand ${s.name}`); continue; }
    for (const t of s.steps) if (!t.isNew && !h.steps.includes(t.code)) out.push(`step ${s.name} ${t.code}`);
    for (const m of s.modifiers) {
      if (m.isNew) continue;
      const hm = h.modifiers.find((x) => x.name === m.name);
      if (!hm) { out.push(`modifier ${s.name} · ${m.name}`); continue; }
      for (const o of m.options) if (!hm.options.includes(o.name)) out.push(`option ${s.name} · ${m.name}: ${o.name}`);
    }
  }
  for (const p of data.catalogue.siteActions) {
    if (!have.sites.includes(p.site)) out.push(`site ${p.site}`);
    if (!have.actions.some((a) => a.name === p.action)) out.push(`action ${p.action}`);
  }
  for (const g of data.catalogue.extraGroups) {
    const a = have.actions.find((x) => x.name === g.action);
    if (!a) { out.push(`action ${g.action}`); continue; }
    for (const s of g.sites) if (!have.sites.includes(s)) out.push(`site ${s}`);
    if (g.isNew) continue;
    const hg = a.groups.find((x) => x.name === g.name);
    if (!hg) { out.push(`extra group ${g.action} · ${g.name}`); continue; }
    for (const o of g.options) if (!hg.options.includes(o.name)) out.push(`extra ${g.action} · ${g.name}: ${o.name}`);
  }
  // presets: against the catalogue as it will be
  const willStrand = (n: string) => data.catalogue.strands.find((s) => s.name === n);
  const willGroup = (action: string, name: string) => data.catalogue.extraGroups.find((g) => g.action === action && g.name === name);
  for (const p of data.presets) {
    const s = willStrand(p.strand);
    if (!s) { out.push(`preset ${p.name}: strand ${p.strand}`); continue; }
    if (p.step && !s.steps.some((t) => t.code === p.step)) out.push(`preset ${p.name}: step ${p.step}`);
    const pl = parsePresetPayload(p.payload);
    for (const [m, o] of [...pl.options, ...(pl.personOptions ?? []).flat()]) {
      if (!s.modifiers.some((x) => x.name === m && x.options.some((y) => y.name === o))) out.push(`preset ${p.name}: option ${m} · ${o}`);
    }
    if (pl.abuse && !willStrand(pl.abuse.strand)?.steps.some((t) => t.code === pl.abuse!.step)) out.push(`preset ${p.name}: frame ${pl.abuse.strand} ${pl.abuse.step}`);
    for (const [, , site, action, withWhat, extras] of pl.contacts ?? []) {
      if (!have.sites.includes(site)) out.push(`preset ${p.name}: site ${site}`);
      const act = have.actions.find((a) => a.name === action);
      if (!act) out.push(`preset ${p.name}: action ${action}`);
      // what fills an opening is an object; an action that does not fill takes one of its instruments
      else if (withWhat && !(act.fills ? have.objects.includes(withWhat) : act.instruments.includes(withWhat))) out.push(`preset ${p.name}: ${act.fills ? "object" : "instrument"} ${withWhat}`);
      for (const e of extras) {
        const [g, o] = e.split(":");
        if (!willGroup(action, g!)?.options.some((x) => x.name === o)) out.push(`preset ${p.name}: extra ${action} · ${e}`);
      }
    }
  }
  return [...new Set(out)];
}

export async function applySceneCalibration(tx: Tx, data: CalibrationData): Promise<CalibrationReport> {
  const report: CalibrationReport = { changes: [], created: [], presets: { created: [], changed: [], kept: [], unchanged: 0 }, capMoves: [], moves: [], movesBy: {} };
  const [strands, sites, actions, objects] = await Promise.all([
    tx.intensityStrand.findMany({ include: { steps: true, modifiers: { include: { options: true } } } }),
    tx.intensitySite.findMany({ select: { id: true, name: true } }),
    tx.intensityAction.findMany({ include: { extraGroups: { include: { options: true } } } }),
    tx.intensityObject.findMany({ select: { name: true } }),
  ]);
  const missing = missingNames(data, {
    strands: strands.map((s) => ({ name: s.name, steps: s.steps.map((t) => t.code), modifiers: s.modifiers.map((m) => ({ name: m.name, options: m.options.map((o) => o.name) })) })),
    sites: sites.map((s) => s.name),
    actions: actions.map((a) => ({ name: a.name, fills: a.fills, instruments: a.instruments, groups: a.extraGroups.map((g) => ({ name: g.name, options: g.options.map((o) => o.name) })) })),
    objects: objects.map((o) => o.name),
  });
  if (missing.length) throw new Error(`The catalogue lacks what the data names:\n- ${missing.join("\n- ")}`);

  // the values as they are now (the code's rules and cap, the catalogue before), for the report
  const sessions = (await tx.photoAct.findMany({ distinct: ["sessionId"], select: { sessionId: true } })).map((x) => x.sessionId);
  const stored = new Map((await tx.photoActParticipant.findMany({ select: { photoActId: true, contributionId: true, value: true } })).map((x) => [`${x.photoActId}|${x.contributionId}`, x.value]));
  const valuesOf = async () => {
    const m = new Map<string, { value: number; strandId: string; contributionId: string }>();
    for (let i = 0; i < sessions.length; i += 200) {
      for (const rows of (await getSphereValues(sessions.slice(i, i + 200), tx)).values()) for (const row of rows) for (const a of row.acts) m.set(`${a.photoActId}|${row.contributionId}`, { value: a.value, strandId: a.strandId, contributionId: row.contributionId });
    }
    return m;
  };
  const now = await valuesOf();

  const siteId = new Map(sites.map((s) => [s.name, s.id]));
  const textOf = (strand: string, code: string) => data.texts.steps.find((t) => t.strand === strand && t.code === code);
  for (const s of data.catalogue.strands) {
    const db = strands.find((x) => x.name === s.name)!;
    if (s.matrix && !same(db.matrix, s.matrix)) {
      await tx.intensityStrand.update({ where: { id: db.id }, data: { matrix: s.matrix } });
      report.changes.push(`${s.name} · matrix ${fmt(db.matrix)} → ${fmt(s.matrix)}`);
    }
    for (const t of s.steps) {
      const text = textOf(s.name, t.code);
      const want = {
        valueSelf: t.valueSelf, valueReceives: t.valueReceives, valueGives: t.valueGives, manBonus: t.manBonus,
        anusPoints: t.anusPoints, includesSize: t.includesSize, frameSurcharge: t.frameSurcharge, sortOrder: t.sortOrder,
        ...(text && { description: text.description, ...(text.name && { name: text.name }) }),
      };
      const have = db.steps.find((x) => x.code === t.code);
      if (!have) {
        await tx.intensityStep.create({ data: { strandId: db.id, code: t.code, name: text?.name ?? t.name, description: text?.description ?? null, ...want } });
        report.created.push(`step ${s.name} ${t.code} ${text?.name ?? t.name} · self ${fmt(t.valueSelf)} · receives ${fmt(t.valueReceives)} · on top ${fmt(t.frameSurcharge)}`);
        continue;
      }
      const diff = Object.entries(want).filter(([k, v]) => !same((have as Record<string, unknown>)[k], v));
      if (!diff.length) continue;
      await tx.intensityStep.update({ where: { id: have.id }, data: Object.fromEntries(diff) });
      for (const [k, v] of diff) if (k !== "sortOrder") report.changes.push(`${s.name} ${t.code} · ${k} ${fmt((have as Record<string, unknown>)[k])} → ${fmt(v)}`);
    }
    for (const [mi, m] of s.modifiers.entries()) {
      const have = db.modifiers.find((x) => x.name === m.name);
      const hint = data.texts.modifiers.find((x) => x.strand === s.name && x.name === m.name)?.hint ?? null;
      if (!have) {
        await tx.intensityModifier.create({
          data: { strandId: db.id, name: m.name, hint, kind: m.kind, load: m.load, giverOnly: m.giverOnly, perPerson: m.perPerson, sortOrder: 100 + mi,
            options: { create: m.options.map((o, i) => ({ name: o.name, hint, points: o.points, pointsReceiver: o.pointsReceiver, pointsGiver: o.pointsGiver, pointsGiverMan: o.pointsGiverMan, sortOrder: i })) } },
        });
        report.created.push(`option ${s.name} · ${m.name}: ${m.options.map((o) => `${o.name} ${fmt(o.points)}`).join(", ")}`);
        continue;
      }
      for (const o of m.options) {
        const ho = have.options.find((x) => x.name === o.name)!;
        const want = { points: o.points, pointsReceiver: o.pointsReceiver, pointsGiver: o.pointsGiver, pointsGiverMan: o.pointsGiverMan };
        const diff = Object.entries(want).filter(([k, v]) => !same((ho as Record<string, unknown>)[k], v));
        if (!diff.length) continue;
        await tx.intensityModifierOption.update({ where: { id: ho.id }, data: Object.fromEntries(diff) });
        for (const [k, v] of diff) report.changes.push(`${s.name} · ${m.name}: ${o.name} · ${k} ${fmt((ho as Record<string, unknown>)[k])} → ${fmt(v)}`);
      }
    }
  }
  for (const p of data.catalogue.siteActions) {
    const action = actions.find((a) => a.name === p.action)!;
    const where = { siteId_actionId: { siteId: siteId.get(p.site)!, actionId: action.id } };
    const have = await tx.intensitySiteAction.findUnique({ where });
    if (!have) continue; // a pair the catalogue does not offer stays off
    if (have.points === p.points && have.pointsGiver === p.pointsGiver) continue;
    await tx.intensitySiteAction.update({ where, data: { points: p.points, pointsGiver: p.pointsGiver } });
    report.changes.push(`${p.action} at ${p.site} · ${fmt(have.points)}${have.pointsGiver != null ? ` (giver ${fmt(have.pointsGiver)})` : ""} → ${fmt(p.points)}${p.pointsGiver != null ? ` (giver ${fmt(p.pointsGiver)})` : ""}`);
  }
  for (const g of data.catalogue.extraGroups) {
    const action = actions.find((a) => a.name === g.action)!;
    const have = action.extraGroups.find((x) => x.name === g.name);
    if (!have) {
      await tx.intensityActionExtraGroup.create({
        data: { actionId: action.id, name: g.name, hint: g.hint ?? null, siteIds: g.sites.map((s) => siteId.get(s)!), withWhat: g.withWhat, sortOrder: 100,
          options: { create: g.options.map((o, i) => ({ name: o.name, hint: o.hint ?? null, points: o.points, pointsGiver: o.pointsGiver, sortOrder: i })) } },
      });
      report.created.push(`extra ${g.action} · ${g.name}: ${g.options.map((o) => `${o.name} ${fmt(o.points)}`).join(", ")} (at ${g.sites.join(", ")})`);
      continue;
    }
    // a hint where the extra has none yet; one already written stays
    if (!have.hint && g.hint) { await tx.intensityActionExtraGroup.update({ where: { id: have.id }, data: { hint: g.hint } }); report.changes.push(`${g.action} · ${g.name} · + hint`); }
    for (const o of g.options) {
      const ho = have.options.find((x) => x.name === o.name)!;
      if (!ho.hint && o.hint) { await tx.intensityActionExtraOption.update({ where: { id: ho.id }, data: { hint: o.hint } }); report.changes.push(`${g.action} · ${g.name}: ${o.name} · + hint`); }
      if (ho.points === o.points && ho.pointsGiver === o.pointsGiver) continue;
      await tx.intensityActionExtraOption.update({ where: { id: ho.id }, data: { points: o.points, pointsGiver: o.pointsGiver } });
      report.changes.push(`${g.action} · ${g.name}: ${o.name} · ${fmt(ho.points)} → ${fmt(o.points)}`);
    }
  }
  const scaleRow = await tx.setting.findUnique({ where: { key: OBJECT_SCALE_KEY } });
  const scale = parseObjectScale(scaleRow?.value);
  const nextScale = { ...scale, classes: data.catalogue.objectScale.classes, weirdPoints: data.catalogue.objectScale.weirdPoints };
  if (!same(scale, nextScale)) {
    await tx.setting.upsert({ where: { key: OBJECT_SCALE_KEY }, create: { key: OBJECT_SCALE_KEY, value: JSON.stringify(nextScale) }, update: { value: JSON.stringify(nextScale) } });
    if (!same(scale.classes, nextScale.classes)) report.changes.push(`object load classes ${scale.classes.map((c) => `${c.label} ${fmt(c.points)}`).join(", ")} → ${nextScale.classes.map((c) => `${c.label} ${fmt(c.points)}`).join(", ")}`);
    if (!same(scale.weirdPoints, nextScale.weirdPoints)) report.changes.push(`weird points ${fmt(scale.weirdPoints)} → ${fmt(nextScale.weirdPoints)}`);
  }
  const bonusRow = await tx.setting.findUnique({ where: { key: CONNECTION_BONUS_KEY } });
  const bonus = parseConnectionBonus(bonusRow?.value);
  if (!same(bonus, data.catalogue.bonus)) {
    await tx.setting.upsert({ where: { key: CONNECTION_BONUS_KEY }, create: { key: CONNECTION_BONUS_KEY, value: JSON.stringify(data.catalogue.bonus) }, update: { value: JSON.stringify(data.catalogue.bonus) } });
    report.changes.push(`connection bonus ${fmt(bonus)} → ${fmt(data.catalogue.bonus)}`);
  }

  // presets by name — the catalogue as it is now (new steps included)
  const after = await tx.intensityStrand.findMany({ select: { id: true, name: true, steps: { select: { id: true, code: true } } } });
  for (const rn of data.renames ?? []) {
    const from = await tx.intensityPreset.findUnique({ where: { name: rn.from } });
    if (!from || (await tx.intensityPreset.findUnique({ where: { name: rn.to } }))) continue;
    await tx.intensityPreset.update({ where: { id: from.id }, data: { name: rn.to } });
    report.presets.changed.push(`${rn.from}: renamed → ${rn.to}`);
  }
  const existing = new Map((await tx.intensityPreset.findMany()).map((p) => [p.name, p]));
  for (const [i, p] of data.presets.entries()) {
    const s = after.find((x) => x.name === p.strand)!;
    const payload = parsePresetPayload(p.payload);
    const stepId = p.step ? (s.steps.find((t) => t.code === p.step)?.id ?? null) : null;
    const have = existing.get(p.name);
    if (!have) {
      await tx.intensityPreset.create({
        data: {
          name: p.name, aliases: p.aliases, description: p.description ?? null, strandId: s.id, stepId, payload: payload as unknown as Prisma.InputJsonValue, sortOrder: 1000 + i,
          minMen: p.limits.minMen ?? null, minWomen: p.limits.minWomen ?? null, exactWomen: p.limits.exactWomen ?? null, minOthers: p.limits.minOthers ?? null, maxOthers: p.limits.maxOthers ?? null,
        },
      });
      report.presets.created.push(`${p.name} (${p.strand}${p.step ? ` ${p.step}` : ""}) → ${fmt(p.expected)}`);
      continue;
    }
    // an existing preset keeps its limits and step; its aliases are merged; only its combination follows the
    // calibration — and only where it differs in substance
    const old = parsePresetPayload(have.payload);
    const aliases = [...have.aliases, ...p.aliases.filter((a) => !have.aliases.some((b) => b.toLowerCase() === a.toLowerCase()))];
    const keys = [...new Set([...Object.keys(old), ...Object.keys(payload)])] as (keyof typeof payload)[];
    const differsAll = keys.filter((k) => !same(canon(old[k]), canon(payload[k])));
    const corrects = data.correct.includes(p.name);
    const differs = corrects ? differsAll : [];
    if (!corrects && differsAll.length) report.presets.kept.push(`${p.name}: ${differsAll.map((k) => `${k} yours ${fmt(canon(old[k]))} · research ${fmt(canon(payload[k]))}`).join(" · ")}`);
    const strandMoves = corrects && have.strandId !== s.id;
    // a description where the preset has none yet; one already written stays
    const description = !have.description && p.description ? p.description : null;
    if (!differs.length && aliases.length === have.aliases.length && !strandMoves && !description) { report.presets.unchanged++; continue; }
    await tx.intensityPreset.update({
      where: { id: have.id },
      data: { aliases, ...(description && { description }), ...(differs.length && { payload: payload as unknown as Prisma.InputJsonValue }), ...(strandMoves && { strandId: s.id, stepId }) },
    });
    const what = [
      ...differs.map((k) => `${k} ${fmt(canon(old[k]))} → ${fmt(canon(payload[k]))}`),
      ...(aliases.length > have.aliases.length ? [`+ aliases ${aliases.slice(have.aliases.length).join(", ")}`] : []),
      ...(strandMoves ? [`strand → ${p.strand}`] : []),
      ...(description ? ["+ description"] : []),
    ];
    report.presets.changed.push(`${p.name} (→ ${fmt(p.expected)}): ${what.join(" · ")}`);
  }

  // the value moves
  const later = await valuesOf();
  const people = new Map((await tx.sessionContribution.findMany({ where: { sessionId: { in: sessions } }, select: { id: true, person: { select: { icgId: true, aliases: { where: { isCommon: true }, select: { name: true }, take: 1 } } } } }))
    .map((c) => [c.id, `${c.person.aliases[0]?.name ?? "?"} (${c.person.icgId})`]));
  const strandName = new Map(strands.map((s) => [s.id, s.name]));
  for (const [key, v] of now) {
    const old = stored.get(key) ?? null;
    if (old !== null && old !== v.value) report.capMoves.push(`${people.get(v.contributionId) ?? v.contributionId} · ${strandName.get(v.strandId)}: ${fmt(old)} → ${fmt(v.value)}`);
    const nv = later.get(key)?.value;
    if (nv === undefined || nv === v.value) continue;
    report.moves.push({ d: Math.abs(nv - v.value), line: `${people.get(v.contributionId) ?? v.contributionId} · ${strandName.get(v.strandId)} · act ${key.split("|")[0]!.slice(-6)}: ${fmt(v.value)} → ${fmt(nv)}` });
    const by = `${fmt(v.value)}→${fmt(nv)}`;
    report.movesBy[by] = (report.movesBy[by] ?? 0) + 1;
  }
  report.moves.sort((a, b) => b.d - a.d);
  return report;
}
