import { createHash } from "crypto";
import { prisma } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import {
  parseSpheresFile,
  planSpheresImport,
  SPHERES_FILE_KIND,
  SPHERES_FILE_VERSION,
  type FileCondition,
  type SpheresFile,
  type SpheresPlan,
} from "@/lib/intensity-spheres-transfer";
import type { ModifierCondition } from "@/lib/modifier-conditions";
import { getSpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { withImpact, type EditResult } from "@/lib/services/intensity-spheres-editor-service";
import { OBJECT_SCALE_KEY } from "@/lib/intensity-objects";
import { CONNECTION_BONUS_KEY } from "@/lib/contact-value";

// Export / import of the spheres catalogue (ADR-0036 round 6, S4d): a JSON file by names. The import is previewed
// (what it adds and changes, and what blocks it) and applied in one transaction only if the catalogue is still the
// one previewed (the fingerprint); it never deletes. Then every value is written again.

export async function exportSpheres(): Promise<SpheresFile> {
  const cat = await getSpheresCatalog();
  const boundaries = await prisma.intensitySphereBoundary.findMany({ orderBy: [{ sphere: "asc" }, { value: "asc" }] });
  return {
    kind: SPHERES_FILE_KIND,
    version: SPHERES_FILE_VERSION,
    boundaries: boundaries.map((b) => ({ sphere: b.sphere, value: b.value, title: b.title, description: b.description })),
    fillings: cat.fillings.map((f) => ({ name: f.name, loadPoints: f.loadPoints })),
    strands: cat.strands.map((s) => {
      const optionName = new Map(s.modifiers.flatMap((m) => m.options.map((o) => [o.id, [m.name, o.name] as [string, string]])));
      return {
        sphere: s.sphere,
        name: s.name,
        hint: s.hint,
        kind: s.kind,
        matrix: s.matrix,
        exposureAnchors: s.exposureAnchors,
        limits: s.limits,
        objectPicker: s.objectPicker,
        anusPoints: s.anusPoints,
        matrixDefault: [s.matrixDefault.exposure, s.matrixDefault.details] as [number, number],
        usesContacts: s.usesContacts,
        steps: s.steps.map((t) => ({
          code: t.code, name: t.name, description: t.description,
          valueSelf: t.valueSelf, valueReceives: t.valueReceives, valueGives: t.valueGives,
          manBonus: t.manBonus, bothAllowed: t.bothAllowed, needsOthers: t.needsOthers,
          anusPoints: t.anusPoints, includesSize: t.includesSize, frameSurcharge: t.frameSurcharge,
          boundary: t.boundary?.value ?? null,
        })),
        modifiers: s.modifiers.map((m) => ({
          name: m.name, hint: m.hint, kind: m.kind, load: m.load, giverOnly: m.giverOnly, perPerson: m.perPerson, required: m.required, isTbd: m.isTbd,
          steps: m.stepIds.flatMap((id) => { const st = s.steps.find((x) => x.id === id); return st ? [st.code] : []; }),
          when: m.conditions.flatMap((c): FileCondition[] => {
            if (c.kind === "man") return [{ man: true }];
            if (c.kind === "opening") return [{ opening: c.openings }];
            if (c.kind === "site") return [{ site: c.siteIds.flatMap((id) => { const n = cat.contacts.sites.find((x) => x.id === id)?.name; return n ? [n] : []; }) }];
            const names = c.optionIds.flatMap((id) => { const n = optionName.get(id); return n ? [n] : []; });
            return names.length ? [{ option: names[0]![0], of: names.map((n) => n[1]) }] : [];
          }),
          options: m.options.map((o) => ({
            name: o.name, hint: o.hint, points: o.points, pointsReceiver: o.pointsReceiver, pointsGiver: o.pointsGiver, pointsGiverMan: o.pointsGiverMan,
            needsMen: o.needsMen, isDefault: o.isDefault,
          })),
        })),
        presets: cat.presets.filter((p) => p.strandId === s.id).map((p) => ({
          name: p.name, aliases: p.aliases, description: p.description,
          step: s.kind === "OPENINGS" ? null : (s.steps.find((t) => t.id === p.stepId)?.code ?? null),
          payload: p.payload, limits: p.limits,
        })),
      };
    }),
    objectGroups: cat.objectGroups.map((g) => g.name),
    objectGroupParents: cat.objectGroups.flatMap((g): [string, string][] => {
      const parent = g.parentId ? cat.objectGroups.find((x) => x.id === g.parentId)?.name : null;
      return parent ? [[g.name, parent]] : [];
    }),
    objects: cat.objects.map((o) => ({
      name: o.name, aliases: o.aliases, kind: o.kind, group: cat.objectGroups.find((g) => g.id === o.groupId)?.name ?? null,
      diameterCm: o.diameterCm, lengthCm: o.lengthCm, form: o.form, texture: o.texture, weird: o.weird,
      openings: o.openings, isGeneric: o.isGeneric, hint: o.hint,
    })),
    objectScale: cat.objectScale,
    contacts: (() => {
      const siteName = new Map(cat.contacts.sites.map((x) => [x.id, x.name]));
      return {
        sites: cat.contacts.sites.map((x) => ({
          name: x.name, owner: x.owner, opening: x.opening, area: x.area, description: x.description, closeness: x.closeness, depthReach: x.depthReach, fluids: x.fluids,
          focusPoints: x.focusPoints, depthPoints: x.depthPoints, depthAnchor: x.depthAnchor, side: x.side,
        })),
        families: cat.contacts.families.map((f) => ({ name: f.name, description: f.description, rule: f.rule, details: f.details })),
        sentenceNames: cat.contacts.sentenceNames.map((n) => ({
          name: n.name, aliases: n.aliases, action: cat.contacts.actions.find((x) => x.id === n.actionId)?.name ?? "?",
          with: n.fromSiteIds.flatMap((id) => { const x = siteName.get(id); return x ? [x] : []; }), sizes: n.sizes, object: n.object,
          at: n.toSiteIds.flatMap((id) => { const x = siteName.get(id); return x ? [x] : []; }), leads: n.leads, otherPerson: n.otherPerson, depth: n.depth, description: n.description,
          ...(() => {
            const st = cat.strands.find((x) => x.steps.some((y) => n.gradeStepIds.includes(y.id)));
            return st ? { grades: { strand: st.name, codes: st.steps.filter((y) => n.gradeStepIds.includes(y.id)).map((y) => y.code) } } : {};
          })(),
        })),
        poses: cat.contacts.poses.map((p) => ({
          name: p.name, aliases: p.aliases, description: p.description,
          tags: p.tagIds.flatMap((id) => { const t = cat.contacts.poseTags.find((x) => x.id === id); return t ? [`${t.groupName} · ${t.name}`] : []; }),
        })),
        playedRoles: cat.contacts.playedRoles.map((r) => ({ sideA: r.sideA, sideB: r.sideB, leads: r.leads, description: r.description })),
        moods: cat.contacts.moods.map((m) => ({
          name: m.name, description: m.description,
          points: m.points.flatMap((p) => {
            const st = cat.strands.find((x) => x.id === p.strandId);
            return st ? [{ strand: st.name, points: p.points, steps: p.stepIds.flatMap((id) => { const t = st.steps.find((y) => y.id === id); return t ? [t.code] : []; }) }] : [];
          }),
        })),
        actions: cat.contacts.actions.map((a) => ({
          name: a.name, description: a.description, fills: a.fills, instruments: a.instruments,
          family: cat.contacts.families.find((f) => f.id === a.familyId)?.name ?? null, manners: a.manners,
          inverseOf: cat.contacts.actions.find((x) => x.id === a.inverseOfId)?.name ?? null,
          inverseAt: a.inverseAtSiteIds.flatMap((id) => { const n = siteName.get(id); return n ? [n] : []; }), inverseDepth: a.inverseDepth,
          detailsOn: a.detailsOn, detailsOff: a.detailsOff,
          means: cat.contacts.sites.flatMap((x) => {
            const m = cat.contacts.means.find((y) => y.actionId === a.id && y.siteId === x.id);
            return m ? [{ site: x.name, sizes: m.sizes }] : [];
          }),
          sites: cat.contacts.sites.flatMap((x) => {
            const p = cat.contacts.siteActions.find((y) => y.actionId === a.id && y.siteId === x.id);
            return p ? [{ site: x.name, points: p.points, pointsGiver: p.pointsGiver }] : [];
          }),
          extras: a.extraGroups.map((g) => ({
            name: g.name, hint: g.hint, sites: g.siteIds.flatMap((id) => { const n = siteName.get(id); return n ? [n] : []; }), withWhat: g.withWhat,
            ...(() => {
              const st = cat.strands.find((x) => x.steps.some((y) => g.stepIds.includes(y.id)));
              return st ? { steps: { strand: st.name, codes: st.steps.filter((y) => g.stepIds.includes(y.id)).map((y) => y.code) } } : {};
            })(),
            options: g.options.map((o) => ({ name: o.name, hint: o.hint, points: o.points, pointsGiver: o.pointsGiver })),
          })),
        })),
        bonus: cat.contacts.bonus,
      };
    })(),
  };
}

const fingerprintOf = (f: SpheresFile) => createHash("sha256").update(JSON.stringify(f)).digest("hex").slice(0, 16);

export type SpheresImportPreview = SpheresPlan & { fingerprint: string; problems: string[] };

/** What would block the import: a kind change on a strand that acts use, "several" → one with acts on two options */
async function problemsOf(current: SpheresFile, incoming: SpheresFile): Promise<string[]> {
  const problems: string[] = [];
  if (incoming.contacts) {
    const used = await prisma.intensityAction.findMany({ select: { name: true, fills: true, _count: { select: { contacts: true } } } });
    for (const a of incoming.contacts.actions) {
      const cur = used.find((x) => x.name === a.name);
      if (cur && cur.fills !== a.fills && cur._count.contacts) problems.push(`${a.name}: “fills” cannot change while ${cur._count.contacts} sentences use it`);
    }
  }
  const strands = await prisma.intensityStrand.findMany({ select: { id: true, sphere: true, name: true, kind: true, _count: { select: { photoActs: true } } } });
  for (const s of incoming.strands) {
    const cur = strands.find((x) => x.sphere === s.sphere && x.name === s.name);
    if (cur && cur.kind !== s.kind && cur._count.photoActs) problems.push(`${s.name}: its kind cannot change while ${cur._count.photoActs} acts use it`);
    const curFile = current.strands.find((x) => x.sphere === s.sphere && x.name === s.name);
    for (const m of s.modifiers) {
      const cm = curFile?.modifiers.find((x) => x.name === m.name);
      if (!cur || !cm || cm.kind !== "MULTI" || m.kind === "MULTI") continue;
      const [row] = await prisma.$queryRaw<{ n: bigint }[]>`
        SELECT count(*) n FROM (
          SELECT x."photoActId" FROM (
            SELECT "photoActId", NULL::text AS c, "optionId" FROM "PhotoActOption"
            UNION ALL SELECT "photoActId", "contributionId", "optionId" FROM "PhotoActParticipantOption"
          ) x JOIN "IntensityModifierOption" o ON o.id = x."optionId" JOIN "IntensityModifier" md ON md.id = o."modifierId"
          WHERE md."strandId" = ${cur.id} AND md.name = ${m.name}
          GROUP BY x."photoActId", x.c HAVING count(*) > 1
        ) t`;
      const n = Number(row?.n ?? 0);
      if (n) problems.push(`${s.name} · ${m.name}: ${n} acts carry several of its options — it stays “several”`);
    }
  }
  return problems;
}

export async function previewSpheresImport(raw: unknown): Promise<SpheresImportPreview> {
  const incoming = parseSpheresFile(raw);
  const current = await exportSpheres();
  return { ...planSpheresImport(current, incoming), fingerprint: fingerprintOf(current), problems: await problemsOf(current, incoming) };
}

const json = (v: unknown) => (v == null ? Prisma.JsonNull : (v as Prisma.InputJsonValue));

export async function applySpheresImport(raw: unknown, fingerprint: string): Promise<EditResult> {
  const incoming = parseSpheresFile(raw);
  const current = await exportSpheres();
  if (fingerprintOf(current) !== fingerprint) throw new Error("The catalogue changed since the preview — preview the file again");
  const problems = await problemsOf(current, incoming);
  if (problems.length) throw new Error(problems[0]);

  return withImpact(async (tx) => {
    // boundaries by sphere and value
    const boundaryId = new Map<string, string>();
    for (const b of incoming.boundaries) {
      const row = await tx.intensitySphereBoundary.upsert({
        where: { sphere_value: { sphere: b.sphere, value: b.value } },
        create: b,
        update: { title: b.title, description: b.description },
        select: { id: true },
      });
      boundaryId.set(`${b.sphere}|${b.value}`, row.id);
    }
    for (const b of await tx.intensitySphereBoundary.findMany()) if (!boundaryId.has(`${b.sphere}|${b.value}`)) boundaryId.set(`${b.sphere}|${b.value}`, b.id);

    // fillings by name, in the file's order (the others after)
    const fillOrder = incoming.fillings.map((f) => f.name);
    for (const [i, f] of incoming.fillings.entries()) {
      await tx.intensityFilling.upsert({ where: { name: f.name }, create: { ...f, sortOrder: i }, update: { loadPoints: f.loadPoints, sortOrder: i } });
    }
    const otherFills = await tx.intensityFilling.findMany({ where: { name: { notIn: fillOrder } }, orderBy: { sortOrder: "asc" } });
    for (const [i, f] of otherFills.entries()) await tx.intensityFilling.update({ where: { id: f.id }, data: { sortOrder: fillOrder.length + i } });

    // object groups and objects by name, in the file's order (the others after); the scale when the file has one
    const groupId = new Map((await tx.intensityObjectGroup.findMany()).map((g) => [g.name, g.id]));
    if (incoming.objectGroups) {
      for (const [i, name] of incoming.objectGroups.entries()) {
        groupId.set(name, (await tx.intensityObjectGroup.upsert({ where: { name }, create: { name, sortOrder: i }, update: { sortOrder: i }, select: { id: true } })).id);
      }
      const others = await tx.intensityObjectGroup.findMany({ where: { name: { notIn: incoming.objectGroups } }, orderBy: { sortOrder: "asc" } });
      for (const [i, g] of others.entries()) await tx.intensityObjectGroup.update({ where: { id: g.id }, data: { sortOrder: incoming.objectGroups.length + i } });
      if (incoming.objectGroupParents) {
        const parentOf = new Map(incoming.objectGroupParents);
        for (const name of incoming.objectGroups) {
          const p = parentOf.get(name);
          await tx.intensityObjectGroup.update({ where: { id: groupId.get(name)! }, data: { parentId: p ? (groupId.get(p) ?? null) : null } });
        }
      }
    }
    for (const [i, o] of (incoming.objects ?? []).entries()) {
      const { group, ...fields } = o;
      const data = { ...fields, groupId: group ? (groupId.get(group) ?? null) : null, sortOrder: i };
      await tx.intensityObject.upsert({ where: { name: o.name }, create: data, update: data });
    }
    if (incoming.objectScale) {
      const value = JSON.stringify(incoming.objectScale);
      await tx.setting.upsert({ where: { key: OBJECT_SCALE_KEY }, create: { key: OBJECT_SCALE_KEY, value }, update: { value } });
    }

    // the contact model by names, in the file's order; nothing is deleted
    if (incoming.contacts) {
      const sid = new Map<string, string>();
      for (const [i, s] of incoming.contacts.sites.entries()) {
        const data = {
          owner: s.owner, opening: s.opening, area: s.area, description: s.description, sortOrder: i,
          ...(s.closeness && { closeness: s.closeness }), ...(s.depthReach && { depthReach: s.depthReach }), ...(s.fluids && { fluids: s.fluids }),
          ...(s.focusPoints !== undefined && { focusPoints: s.focusPoints }),
          ...(s.depthPoints !== undefined && { depthPoints: s.depthPoints }), ...(s.depthAnchor !== undefined && { depthAnchor: s.depthAnchor }),
          ...(s.side && { side: s.side }),
        };
        sid.set(s.name, (await tx.intensitySite.upsert({ where: { name: s.name }, create: { name: s.name, ...data }, update: data, select: { id: true } })).id);
      }
      const fid = new Map((await tx.intensityActionFamily.findMany({ select: { id: true, name: true } })).map((f) => [f.name, f.id]));
      for (const [i, f] of (incoming.contacts.families ?? []).entries()) {
        const data = { description: f.description, rule: f.rule, sortOrder: i, ...(f.details && { details: f.details }) };
        fid.set(f.name, (await tx.intensityActionFamily.upsert({ where: { name: f.name }, create: { name: f.name, ...data }, update: data, select: { id: true } })).id);
      }
      for (const [i, a] of incoming.contacts.actions.entries()) {
        const data = {
          description: a.description, fills: a.fills, instruments: a.instruments, sortOrder: i,
          ...(a.family !== undefined && { familyId: a.family ? (fid.get(a.family) ?? null) : null }), ...(a.manners && { manners: a.manners }),
        };
        const actionId = (await tx.intensityAction.upsert({ where: { name: a.name }, create: { name: a.name, ...data }, update: data, select: { id: true } })).id;
        for (const m of a.means ?? []) {
          const siteId = sid.get(m.site)!;
          await tx.intensitySiteMeans.upsert({ where: { siteId_actionId: { siteId, actionId } }, create: { siteId, actionId, sizes: m.sizes }, update: { sizes: m.sizes } });
        }
        for (const s of a.sites) {
          const siteId = sid.get(s.site)!;
          await tx.intensitySiteAction.upsert({ where: { siteId_actionId: { siteId, actionId } }, create: { siteId, actionId, points: s.points, pointsGiver: s.pointsGiver }, update: { points: s.points, pointsGiver: s.pointsGiver } });
        }
        for (const [k, e] of a.extras.entries()) {
          const gdata = { siteIds: e.sites.map((n) => sid.get(n)!), withWhat: e.withWhat, sortOrder: k, ...(e.hint !== undefined && { hint: e.hint }) };
          const groupId = (await tx.intensityActionExtraGroup.upsert({ where: { actionId_name: { actionId, name: e.name } }, create: { actionId, name: e.name, ...gdata }, update: gdata, select: { id: true } })).id;
          for (const [n, o] of e.options.entries()) {
            const odata = { points: o.points, pointsGiver: o.pointsGiver, sortOrder: n, ...(o.hint !== undefined && { hint: o.hint }) };
            await tx.intensityActionExtraOption.upsert({ where: { groupId_name: { groupId, name: o.name } }, create: { groupId, name: o.name, ...odata }, update: odata });
          }
        }
      }
      // inverse verbs and names once every action and port exists (S4b)
      const aid = new Map((await tx.intensityAction.findMany({ select: { id: true, name: true } })).map((x) => [x.name, x.id]));
      for (const a of incoming.contacts.actions) {
        if (a.detailsOn || a.detailsOff) await tx.intensityAction.update({ where: { name: a.name }, data: { ...(a.detailsOn && { detailsOn: a.detailsOn }), ...(a.detailsOff && { detailsOff: a.detailsOff }) } });
        if (a.inverseOf === undefined && a.inverseAt === undefined && a.inverseDepth === undefined) continue;
        await tx.intensityAction.update({
          where: { name: a.name },
          data: {
            ...(a.inverseOf !== undefined && { inverseOfId: a.inverseOf ? (aid.get(a.inverseOf) ?? null) : null }),
            ...(a.inverseAt && { inverseAtSiteIds: a.inverseAt.map((n) => sid.get(n)!).filter(Boolean) }),
            ...(a.inverseDepth !== undefined && { inverseDepth: a.inverseDepth }),
          },
        });
      }
      for (const [i, n] of (incoming.contacts.sentenceNames ?? []).entries()) {
        const actionId = aid.get(n.action);
        if (!actionId) continue;
        const data = {
          aliases: n.aliases, actionId, fromSiteIds: n.with.map((x) => sid.get(x)!).filter(Boolean), sizes: n.sizes, object: n.object,
          toSiteIds: n.at.map((x) => sid.get(x)!).filter(Boolean), leads: n.leads, otherPerson: n.otherPerson, depth: n.depth, description: n.description, sortOrder: i,
        };
        await tx.intensitySentenceName.upsert({ where: { name: n.name }, create: { name: n.name, ...data }, update: data });
      }
      for (const [i, r] of (incoming.contacts.playedRoles ?? []).entries()) {
        const data = { leads: r.leads, description: r.description, sortOrder: i };
        await tx.intensityPlayedRole.upsert({ where: { sideA_sideB: { sideA: r.sideA, sideB: r.sideB } }, create: { sideA: r.sideA, sideB: r.sideB, ...data }, update: data });
      }
      const value = JSON.stringify(incoming.contacts.bonus);
      await tx.setting.upsert({ where: { key: CONNECTION_BONUS_KEY }, create: { key: CONNECTION_BONUS_KEY, value }, update: { value } });
    }

    const siteIdByName = new Map((await tx.intensitySite.findMany({ select: { id: true, name: true } })).map((x) => [x.name, x.id]));
    // strands by sphere and name, in the file's order (the others after)
    const strandIds: string[] = [];
    let presetOrder = 0;
    for (const s of incoming.strands) {
      const data = {
        hint: s.hint, kind: s.kind, matrix: json(s.matrix), exposureAnchors: json(s.exposureAnchors),
        minWomen: s.limits.minWomen, maxWomen: s.limits.maxWomen, minMen: s.limits.minMen, minOthers: s.limits.minOthers,
        ...(s.objectPicker !== undefined && { objectPicker: s.objectPicker }),
        ...(s.anusPoints !== undefined && { anusPoints: s.anusPoints }),
        ...(s.matrixDefault !== undefined && { defaultExposure: s.matrixDefault[0], defaultDetails: s.matrixDefault[1] }),
        ...(s.usesContacts !== undefined && { usesContacts: s.usesContacts }),
      };
      const strand = await tx.intensityStrand.upsert({
        where: { sphere_name: { sphere: s.sphere, name: s.name } },
        create: { sphere: s.sphere, name: s.name, ...data },
        update: data,
        select: { id: true },
      });
      strandIds.push(strand.id);

      // steps by code: the file's order, then the strand's own; ranges of its own modifiers follow
      const before = (await tx.intensityStep.findMany({ where: { strandId: strand.id }, orderBy: { sortOrder: "asc" }, select: { id: true, code: true } }));
      const stepId = new Map(before.map((x) => [x.code, x.id]));
      for (const st of s.steps) {
        const { boundary, ...rest } = st;
        const fields = { ...rest, boundaryId: boundary == null ? null : (boundaryId.get(`${s.sphere}|${boundary}`) ?? null) };
        const id = stepId.get(st.code);
        if (id) await tx.intensityStep.update({ where: { id }, data: fields });
        else stepId.set(st.code, (await tx.intensityStep.create({ data: { strandId: strand.id, ...fields }, select: { id: true } })).id);
      }
      const after = [...s.steps.map((x) => stepId.get(x.code)!), ...before.filter((x) => !s.steps.some((y) => y.code === x.code)).map((x) => x.id)];
      for (const [i, id] of after.entries()) await tx.intensityStep.update({ where: { id }, data: { sortOrder: i } });

      // modifiers and options by name; ranges and "only with" once all exist
      const mods = await tx.intensityModifier.findMany({ where: { strandId: strand.id }, include: { options: true } });
      const modId = new Map(mods.map((m) => [m.name, m.id]));
      const optId = new Map(mods.flatMap((m) => m.options.map((o) => [`${m.name}|${o.name}`, o.id])));
      for (const [i, m] of s.modifiers.entries()) {
        const fields = { hint: m.hint, kind: m.kind, load: m.load, giverOnly: m.giverOnly, perPerson: m.perPerson, required: m.required, isTbd: m.isTbd, sortOrder: i };
        let id = modId.get(m.name);
        if (id) await tx.intensityModifier.update({ where: { id }, data: fields });
        else modId.set(m.name, (id = (await tx.intensityModifier.create({ data: { strandId: strand.id, name: m.name, ...fields }, select: { id: true } })).id));
        for (const [k, o] of m.options.entries()) {
          const key = `${m.name}|${o.name}`;
          const oid = optId.get(key);
          if (oid) await tx.intensityModifierOption.update({ where: { id: oid }, data: { ...o, sortOrder: k } });
          else optId.set(key, (await tx.intensityModifierOption.create({ data: { modifierId: id, ...o, sortOrder: k }, select: { id: true } })).id);
        }
        const own = mods.find((x) => x.id === id);
        const others = own ? own.options.filter((o) => !m.options.some((y) => y.name === o.name)) : [];
        for (const [k, o] of others.entries()) await tx.intensityModifierOption.update({ where: { id: o.id }, data: { sortOrder: m.options.length + k } });
      }
      for (const m of s.modifiers) {
        const conditions = m.when.flatMap((c): ModifierCondition[] => {
          if ("man" in c) return [{ kind: "man" }];
          if ("opening" in c) return [{ kind: "opening", openings: c.opening }];
          if ("site" in c) {
            const siteIds = c.site.flatMap((n) => { const x = siteIdByName.get(n); return x ? [x] : []; });
            return siteIds.length ? [{ kind: "site", siteIds }] : [];
          }
          const optionIds = c.of.flatMap((o) => { const x = optId.get(`${c.option}|${o}`); return x ? [x] : []; });
          return optionIds.length ? [{ kind: "option", modifierId: modId.get(c.option)!, optionIds }] : [];
        });
        await tx.intensityModifier.update({
          where: { id: modId.get(m.name)! },
          data: { stepIds: m.steps.flatMap((code) => { const x = stepId.get(code); return x ? [x] : []; }), conditions: conditions as unknown as Prisma.InputJsonValue },
        });
      }
      // modifiers of its own the file does not name: after the file's (their steps are named by id — they stay)
      for (const [k, m] of mods.filter((x) => !s.modifiers.some((y) => y.name === x.name)).entries()) {
        await tx.intensityModifier.update({ where: { id: m.id }, data: { sortOrder: s.modifiers.length + k } });
      }

      // presets by name (a preset may move here from another strand)
      for (const p of s.presets) {
        const fields = {
          strandId: strand.id, aliases: p.aliases, ...(p.description !== undefined && { description: p.description }), stepId: p.step ? (stepId.get(p.step) ?? null) : null,
          payload: p.payload as Prisma.InputJsonValue, ...p.limits, sortOrder: presetOrder++,
        };
        await tx.intensityPreset.upsert({ where: { name: p.name }, create: { name: p.name, ...fields }, update: fields });
      }
    }
    const presetNames = incoming.strands.flatMap((s) => s.presets.map((p) => p.name));
    const otherPresets = await tx.intensityPreset.findMany({ where: { name: { notIn: presetNames } }, orderBy: { sortOrder: "asc" }, select: { id: true } });
    for (const p of otherPresets) await tx.intensityPreset.update({ where: { id: p.id }, data: { sortOrder: presetOrder++ } });
    // what is limited to steps (S2c): once the strands and their steps exist — extras of actions, and the moods
    if (incoming.contacts) {
      const strandRows = await tx.intensityStrand.findMany({ select: { id: true, name: true, steps: { select: { id: true, code: true } } } });
      const stepIdsOf = (strand: string, codes: string[]) => {
        const st = strandRows.find((x) => x.name === strand);
        return st ? codes.flatMap((c) => { const t = st.steps.find((y) => y.code === c); return t ? [t.id] : []; }) : [];
      };
      for (const a of incoming.contacts.actions) {
        const action = await tx.intensityAction.findUnique({ where: { name: a.name }, select: { id: true } });
        if (!action) continue;
        for (const e of a.extras) {
          if (e.steps === undefined) continue;
          await tx.intensityActionExtraGroup.update({ where: { actionId_name: { actionId: action.id, name: e.name } }, data: { stepIds: stepIdsOf(e.steps.strand, e.steps.codes) } });
        }
      }
      for (const n of incoming.contacts.sentenceNames ?? []) {
        if (n.grades) await tx.intensitySentenceName.updateMany({ where: { name: n.name }, data: { gradeStepIds: stepIdsOf(n.grades.strand, n.grades.codes) } });
      }
      if (incoming.contacts.poses) {
        const tagRows = await tx.tagDefinition.findMany({ select: { id: true, name: true, group: { select: { name: true } } } });
        const tagId = new Map(tagRows.map((t) => [`${t.group.name} · ${t.name}`, t.id]));
        for (const [i, p] of incoming.contacts.poses.entries()) {
          const data = { aliases: p.aliases, description: p.description, sortOrder: i, tagIds: p.tags.flatMap((t) => { const x = tagId.get(t); return x ? [x] : []; }) };
          await tx.intensityPose.upsert({ where: { name: p.name }, create: { name: p.name, ...data }, update: data });
        }
      }
      for (const [i, m] of (incoming.contacts.moods ?? []).entries()) {
        const data = { description: m.description, sortOrder: i };
        const moodId = (await tx.intensityMood.upsert({ where: { name: m.name }, create: { name: m.name, ...data }, update: data, select: { id: true } })).id;
        for (const p of m.points) {
          const strandId = strandRows.find((x) => x.name === p.strand)?.id;
          if (!strandId) continue;
          const pdata = { points: p.points, stepIds: stepIdsOf(p.strand, p.steps) };
          await tx.intensityMoodPoints.upsert({ where: { moodId_strandId: { moodId, strandId } }, create: { moodId, strandId, ...pdata }, update: pdata });
        }
      }
    }
    const otherStrands = await tx.intensityStrand.findMany({ where: { id: { notIn: strandIds } }, orderBy: { sortOrder: "asc" }, select: { id: true } });
    for (const [i, id] of [...strandIds, ...otherStrands.map((x) => x.id)].entries()) await tx.intensityStrand.update({ where: { id }, data: { sortOrder: i } });
  }, { timeout: 120_000 });
}

export function spheresFileName(tenant: string): string {
  return `intensity-spheres-${tenant}-${new Date().toISOString().slice(0, 10)}.json`;
}
