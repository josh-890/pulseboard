import type { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { getSphereValues } from "@/lib/services/photo-act-value-service";
import { CONVERTED_STRANDS, REPLACED, translateAct, type NamedContact, type OldAct, type Ref } from "@/lib/contact-migration";
import { parseConditions, type ModifierCondition } from "@/lib/modifier-conditions";
import { parsePresetPayload, type PresetContact } from "@/lib/intensity-spheres";
import { objectLoad, OBJECT_SCALE_KEY, parseObjectScale } from "@/lib/intensity-objects";

// The contact model, slice 3 (2026-12-09): turns the converted strands to sentences — their acts and presets
// translated (src/lib/contact-migration.ts), the replaced options, objects and fills taken off, the Anal focus
// conditions moved from "Region Anus" to "a sentence at the anus". Runs in the caller's transaction; the dry run
// rolls it back and reports every act whose value moves.

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

export type ContactsReport = {
  strands: string[];
  acts: number;
  contacts: number;
  presets: string[];
  conditions: string[];
  /** Sentences left out (an action the site does not take, an object not in the catalogue …) */
  problems: string[];
  /** Every act whose value changes: "Person · strand · act: 6 → 6.5" — biggest moves first */
  changes: string[];
  moved: number;
};

export async function migrateContacts(tx: Tx): Promise<ContactsReport> {
  const r: ContactsReport = { strands: [], acts: 0, contacts: 0, presets: [], conditions: [], problems: [], changes: [], moved: 0 };
  const before = new Map((await tx.photoActParticipant.findMany({ select: { photoActId: true, contributionId: true, value: true } })).map((x) => [`${x.photoActId}|${x.contributionId}`, x.value]));

  const [sites, actions, siteActions, objects] = await Promise.all([
    tx.intensitySite.findMany({ select: { id: true, name: true } }),
    tx.intensityAction.findMany({ select: { id: true, name: true, fills: true, extraGroups: { select: { name: true, options: { select: { id: true, name: true } } } } } }),
    tx.intensitySiteAction.findMany({ select: { siteId: true, actionId: true } }),
    tx.intensityObject.findMany({ select: { id: true, name: true, diameterCm: true, form: true, texture: true, weird: true } }),
  ]);
  const scale = parseObjectScale((await tx.setting.findUnique({ where: { key: OBJECT_SCALE_KEY } }))?.value);
  const OPENING: Record<string, "PUSSY" | "ANUS" | "MOUTH"> = { Pussy: "PUSSY", Anus: "ANUS", Mouth: "MOUTH" };
  const loadOf = (object: string, site: string) => {
    const o = objects.find((x) => x.name === object), op = OPENING[site];
    return o && op ? objectLoad(o, op, scale).points : 0;
  };
  const siteId = new Map(sites.map((x) => [x.name, x.id]));
  const actionByName = new Map(actions.map((x) => [x.name, x]));
  const allowedSet = new Set(siteActions.map((x) => `${x.siteId}|${x.actionId}`));
  const allowed = (site: string, action: string) => allowedSet.has(`${siteId.get(site)}|${actionByName.get(action)?.id}`);
  const objectId = new Map(objects.map((o) => [o.name, o.id]));
  const extraId = (action: string, e: string) => {
    const [g, o] = e.split(":");
    return actionByName.get(action)?.extraGroups.find((x) => x.name === g)?.options.find((x) => x.name === o)?.id ?? null;
  };

  const strands = await tx.intensityStrand.findMany({
    where: { name: { in: CONVERTED_STRANDS } },
    include: { modifiers: { include: { options: { select: { id: true, name: true, isDefault: true } } } }, steps: { select: { id: true, code: true } } },
  });

  // 1. the strands read sentences; Anal focus follows the anus as a sentence
  for (const s of strands) {
    if (!s.usesContacts) { await tx.intensityStrand.update({ where: { id: s.id }, data: { usesContacts: true } }); r.strands.push(s.name); }
    const optName = new Map(s.modifiers.flatMap((m) => m.options.map((o) => [o.id, { mod: m.name, opt: o.name }] as const)));
    for (const m of s.modifiers) {
      const conds = parseConditions(m.conditions);
      const next = conds.map((c): ModifierCondition => {
        if (c.kind !== "option") return c;
        const names = c.optionIds.map((id) => optName.get(id));
        if (!names.every((n) => n && REPLACED.has(n.mod))) return c;
        const ids = names.flatMap((n) => { const x = n ? siteId.get(n.opt) : undefined; return x ? [x] : []; });
        // Showing herself: Delta stands for pussy and anus (decided 2026-12-09) — the anus seen in a Delta view counts too
        const anus = siteId.get("Anus"), delta = siteId.get("Delta");
        if (s.name === "Showing herself" && anus && delta && ids.includes(anus) && !ids.includes(delta)) ids.push(delta);
        return ids.length ? { kind: "site", siteIds: ids } : c;
      });
      if (JSON.stringify(next) !== JSON.stringify(conds)) {
        await tx.intensityModifier.update({ where: { id: m.id }, data: { conditions: next as unknown as Prisma.InputJsonValue } });
        r.conditions.push(`${s.name} · ${m.name}: a sentence at ${next.flatMap((c) => (c.kind === "site" ? c.siteIds.map((id) => sites.find((x) => x.id === id)?.name) : [])).join(" or ")}`);
      }
    }
  }
  const strandById = new Map(strands.map((s) => [s.id, s]));
  /** A modifier's options count only on the steps it applies on (Region in Stimulation: St4 only) */
  const appliesAt = (s: (typeof strands)[number], modName: string, stepId: string | null) => {
    const m = s.modifiers.find((x) => x.name === modName);
    return !m || !stepId || !m.stepIds.length || m.stepIds.includes(stepId);
  };

  // 2. the acts
  const acts = await tx.photoAct.findMany({
    where: { strandId: { in: strands.map((s) => s.id) } },
    include: {
      participants: { select: { contributionId: true, role: true } },
      men: { select: { position: true }, orderBy: { position: "asc" } },
      options: { select: { optionId: true } },
      fills: { select: { opening: true, manPosition: true, objectId: true, contributionId: true } },
      contacts: { select: { id: true } },
      step: { select: { code: true } },
    },
  });
  const objectName = new Map(objects.map((o) => [o.id, o.name]));
  for (const a of acts) {
    if (a.contacts.length) continue; // already in sentences
    const s = strandById.get(a.strandId)!;
    const optOf = new Map(s.modifiers.flatMap((m) => m.options.map((o) => [o.id, [m.name, o.name] as [string, string]])));
    const old: OldAct = {
      strand: s.name,
      stepCode: a.step?.code ?? null,
      women: a.participants.map((p) => ({ ref: `W:${p.contributionId}`, role: p.role })),
      men: a.men.map((m) => `M:${m.position}`),
      options: a.options.flatMap((o) => { const x = optOf.get(o.optionId); return x && appliesAt(s, x[0], a.stepId) ? [x] : []; }),
      object: a.objectId ? (objectName.get(a.objectId) ?? null) : null,
      fills: a.fills.map((f) => ({ opening: f.opening, man: f.manPosition != null ? `M:${f.manPosition}` : null, woman: f.contributionId ? `W:${f.contributionId}` : null, object: f.objectId ? (objectName.get(f.objectId) ?? null) : null })),
      mouthDeep: a.mouthDeep,
    };
    const t = translateAct(old, allowed, loadOf);
    for (const n of t.notes) r.problems.push(`${s.name} · act ${a.id.slice(-6)}: ${n}`);
    const rows = t.contacts.flatMap((c, i) => {
      const row = resolve(c, i);
      if (!row) r.problems.push(`${s.name} · act ${a.id.slice(-6)}: ${c.action} at ${c.site} with ${c.with} — not in the catalogue, left out`);
      return row ? [row] : [];
    });
    const replacedIds = a.options.filter((o) => { const x = optOf.get(o.optionId); return x && REPLACED.has(x[0]); }).map((o) => o.optionId);
    if (replacedIds.length) await tx.photoActOption.deleteMany({ where: { photoActId: a.id, optionId: { in: replacedIds } } });
    if (a.fills.length) await tx.photoActFill.deleteMany({ where: { photoActId: a.id } });
    await tx.photoAct.update({ where: { id: a.id }, data: { objectId: null, mouthDeep: false, inTurn: t.inTurn, contacts: { create: rows } } });
    r.acts++;
    r.contacts += rows.length;
  }

  function resolve(c: NamedContact, i: number) {
    const act = actionByName.get(c.action), site = siteId.get(c.site);
    if (!act || !site) return null;
    const person = (ref: Ref) => (ref.startsWith("W:") ? { c: ref.slice(2), m: null } : { c: null, m: Number(ref.slice(2)) });
    const actor = person(c.actor), target = person(c.target);
    const obj = act.fills && c.with ? (objectId.get(c.with) ?? null) : null;
    if (act.fills && !obj) return null;
    return {
      actorContributionId: actor.c, actorManPosition: actor.m, targetContributionId: target.c, targetManPosition: target.m,
      siteId: site, actionId: act.id, objectId: obj, instrument: act.fills ? null : c.with,
      extraOptionIds: c.extras.flatMap((e) => { const x = extraId(c.action, e); return x ? [x] : []; }), sortOrder: i,
    };
  }

  // 3. the presets: their sentences by names, people by place
  const presets = await tx.intensityPreset.findMany({ where: { strandId: { in: strands.map((s) => s.id) } } });
  for (const p of presets) {
    const s = strandById.get(p.strandId)!;
    const pl = parsePresetPayload(p.payload);
    if (pl.contacts?.length) continue;
    const menN = Math.max(p.minMen ?? 0, ...pl.fills.map(([, f]) => (typeof f === "number" ? f + 1 : 0)));
    const womenN = Math.max(1, pl.roles.length, p.exactWomen ?? 0, p.minWomen ?? 0, ...(pl.strapOns ?? []).map(([, wi]) => wi + 1));
    const defaultRole = s.name === "Penetration" ? "RECEIVES" : s.name === "Oral" && menN ? "GIVES" : menN || womenN > 1 ? "RECEIVES" : "SELF";
    const women = Array.from({ length: womenN }, (_, i) => ({ ref: `W${i + 1}`, role: (pl.roles[i] ?? defaultRole) as OldAct["women"][number]["role"] }));
    const old: OldAct = {
      strand: s.name, stepCode: s.steps.find((x) => x.id === p.stepId)?.code ?? null, women,
      men: Array.from({ length: menN }, (_, i) => `M${i + 1}`),
      // a preset leaves out the strand's defaults (Region Pussy …): add them for modifiers it does not name
      options: [
        ...pl.options,
        ...s.modifiers.filter((m) => !pl.options.some(([n]) => n === m.name)).flatMap((m) => m.options.filter((o) => o.isDefault).map((o): [string, string] => [m.name, o.name])),
      ].filter(([m]) => appliesAt(s, m, p.stepId)),
      object: pl.object ?? null, mouthDeep: pl.mouthDeep,
      fills: [
        ...pl.fills.map(([opening, f]) => ({ opening, man: typeof f === "number" ? `M${f + 1}` : null, woman: null, object: typeof f === "string" ? f : null })),
        ...(pl.strapOns ?? []).map(([opening, wi, obj]) => ({ opening, man: null, woman: `W${wi + 1}`, object: obj })),
      ],
    };
    const t = translateAct(old, allowed, loadOf);
    const contacts: PresetContact[] = t.contacts.map((c) => [c.actor, c.target, c.site, c.action, c.with, c.extras]);
    const { strapOns: _s, object: _o, ...rest } = pl;
    const next = { ...rest, options: pl.options.filter(([m]) => !REPLACED.has(m)), fills: [], mouthDeep: false, contacts };
    await tx.intensityPreset.update({ where: { id: p.id }, data: { payload: next as unknown as Prisma.InputJsonValue } });
    r.presets.push(`${s.name} · ${p.name}: ${contacts.map((c) => `${c[0]} ${c[3]} ${c[1]} ${c[2]}${c[4] ? ` · ${c[4]}` : ""}`).join("; ") || "—"}`);
  }

  // 4. the values as they will be
  const sessions = (await tx.photoAct.findMany({ distinct: ["sessionId"], select: { sessionId: true } })).map((x) => x.sessionId);
  const people = new Map((await tx.sessionContribution.findMany({ where: { sessionId: { in: sessions } }, select: { id: true, person: { select: { icgId: true, aliases: { where: { isCommon: true }, select: { name: true }, take: 1 } } } } }))
    .map((c) => [c.id, `${c.person.aliases[0]?.name ?? "?"} (${c.person.icgId})`]));
  const strandName = new Map((await tx.intensityStrand.findMany({ select: { id: true, name: true } })).map((s) => [s.id, s.name]));
  const moves: { d: number; line: string }[] = [];
  for (let i = 0; i < sessions.length; i += 200) {
    const values = await getSphereValues(sessions.slice(i, i + 200), tx);
    for (const rows of values.values()) for (const row of rows) for (const a of row.acts) {
      const old = before.get(`${a.photoActId}|${row.contributionId}`) ?? null;
      if (old === a.value) continue;
      moves.push({ d: Math.abs(a.value - (old ?? 0)), line: `${people.get(row.contributionId) ?? row.contributionId} · ${strandName.get(a.strandId)} · act ${a.photoActId.slice(-6)}: ${old ?? "—"} → ${a.value}  [${a.parts.join(" · ")}]` });
    }
  }
  moves.sort((a, b) => b.d - a.d);
  r.moved = moves.length;
  r.changes = moves.map((m) => m.line);
  return r;
}
