import { prisma } from "@/lib/db";
import { parseConditions, withoutOptions, type ModifierCondition } from "@/lib/modifier-conditions";
import { Prisma } from "@/generated/prisma/client";
import type { Sphere } from "@/lib/intensity-spheres";
import { diffValues, moveId, type CatalogImpact } from "@/lib/intensity-spheres-editor";
import { recomputeSphereValues } from "@/lib/services/photo-act-value-service";

// The spheres catalogue editor (ADR-0036 round 6, S4 — grilled 2026-12-07): fully structural. Every change runs in
// one transaction, then the value cache is written again and the change's impact (which women's acts moved) comes
// back for the toast. Something in use is deleted only by moving its acts to another of its kind first.

type Tx = Prisma.TransactionClient;
export type EditResult = { impact: CatalogImpact };

async function snapshot(): Promise<Map<string, number | null>> {
  const rows = await prisma.photoActParticipant.findMany({ select: { photoActId: true, contributionId: true, value: true } });
  return new Map(rows.map((r) => [`${r.photoActId}|${r.contributionId}`, r.value]));
}

/** Runs a change in a transaction and recomputes every value, returning what moved */
export async function withImpact(change: (tx: Tx) => Promise<void>, opts: { timeout?: number } = {}): Promise<EditResult> {
  const before = await snapshot();
  await prisma.$transaction(change, { timeout: opts.timeout ?? 15_000, maxWait: 10_000 });
  await recomputeSphereValues();
  return { impact: diffValues(before, await snapshot()) };
}

const clean = (s: string | null | undefined) => {
  const t = s?.trim();
  return t ? t : null;
};
const required = (s: string | undefined, what: string) => {
  const t = s?.trim();
  if (!t) throw new Error(`${what} is required`);
  return t;
};

// ── Strands ───────────────────────────────────────────────────────────────────
export type StrandPatch = Partial<{
  sphere: Sphere;
  name: string;
  hint: string | null;
  kind: "STEPS" | "OPENINGS" | "PLACES";
  minWomen: number | null;
  maxWomen: number | null;
  minMen: number | null;
  minOthers: number | null;
  /** The means is a catalogue object */
  objectPicker: boolean;
  /** A filled anus (Penetration); null = 1.5 */
  anusPoints: number | null;
  /** The strand reads contacts (2026-12-09) */
  usesContacts: boolean;
}>;

export async function createStrand(input: { sphere: Sphere; name: string; kind: "STEPS" | "OPENINGS" | "PLACES" }): Promise<{ id: string }> {
  const last = await prisma.intensityStrand.aggregate({ where: { sphere: input.sphere }, _max: { sortOrder: true } });
  const all = await prisma.intensityStrand.aggregate({ _max: { sortOrder: true } });
  // after the sphere's last strand; the strands after it move one down
  const at = (last._max.sortOrder ?? all._max.sortOrder ?? -1) + 1;
  return prisma.$transaction(async (tx) => {
    await tx.intensityStrand.updateMany({ where: { sortOrder: { gte: at } }, data: { sortOrder: { increment: 1 } } });
    return tx.intensityStrand.create({
      data: { sphere: input.sphere, name: required(input.name, "A name"), kind: input.kind, sortOrder: at, matrix: input.sphere === "ABUSE" ? undefined : EMPTY_MATRIX },
      select: { id: true },
    });
  });
}
const EMPTY_MATRIX = [0, 1, 2, 3].map(() => [0, 0, 0, 0, 0, 0, 0]);

export async function updateStrand(id: string, patch: StrandPatch): Promise<EditResult> {
  if (patch.kind) {
    const s = await prisma.intensityStrand.findUniqueOrThrow({ where: { id }, select: { kind: true, _count: { select: { photoActs: true } } } });
    if (s.kind !== patch.kind && s._count.photoActs) throw new Error(`Its kind cannot change while ${s._count.photoActs} acts use it`);
  }
  for (const k of ["minWomen", "maxWomen", "minMen", "minOthers"] as const) {
    const v = patch[k];
    if (v != null && (!Number.isInteger(v) || v < 0 || v > 9)) throw new Error("A limit is a whole number from 0 to 9");
  }
  if (patch.anusPoints != null && !(Math.abs(patch.anusPoints * 10 - Math.round(patch.anusPoints * 10)) < 1e-9 && Math.abs(patch.anusPoints) <= 10)) throw new Error("Anus points go in steps of 0.1");
  return withImpact(async (tx) => {
    await tx.intensityStrand.update({
      where: { id },
      data: {
        ...patch,
        ...(patch.name !== undefined && { name: required(patch.name, "A name") }),
        ...(patch.hint !== undefined && { hint: clean(patch.hint) }),
      },
    });
  });
}

/** Up or down within its sphere */
export async function moveStrand(id: string, dir: -1 | 1): Promise<void> {
  const s = await prisma.intensityStrand.findUniqueOrThrow({ where: { id }, select: { sphere: true } });
  const list = await prisma.intensityStrand.findMany({ where: { sphere: s.sphere }, orderBy: { sortOrder: "asc" }, select: { id: true, sortOrder: true } });
  const i = list.findIndex((x) => x.id === id);
  const other = list[i + dir];
  if (!other) return;
  await prisma.$transaction([
    prisma.intensityStrand.update({ where: { id }, data: { sortOrder: other.sortOrder } }),
    prisma.intensityStrand.update({ where: { id: other.id }, data: { sortOrder: list[i]!.sortOrder } }),
  ]);
}

export async function deleteStrand(id: string): Promise<void> {
  const n = await prisma.photoAct.count({ where: { strandId: id } });
  if (n) throw new Error(`${n} acts use this strand — move or delete them first`);
  await prisma.intensityStrand.delete({ where: { id } });
}

// ── Steps ─────────────────────────────────────────────────────────────────────
export type StepPatch = Partial<{
  code: string;
  name: string;
  description: string | null;
  valueSelf: number | null;
  valueReceives: number | null;
  valueGives: number | null;
  manBonus: number;
  bothAllowed: boolean;
  needsOthers: boolean;
  anusPoints: number | null;
  includesSize: boolean;
  frameSurcharge: number;
  boundaryId: string | null;
}>;

/** Re-numbers the strand's steps in this order and carries the modifiers' ranges along */
async function reorderSteps(tx: Tx, strandId: string, before: string[], after: string[]): Promise<void> {
  for (const [i, id] of after.entries()) await tx.intensityStep.update({ where: { id }, data: { sortOrder: i } });
  // modifiers name their steps by id (2026-12-08): a step that is gone leaves their sets
  const gone = before.filter((id) => !after.includes(id));
  if (gone.length) {
    const mods = await tx.intensityModifier.findMany({ where: { strandId, stepIds: { hasSome: gone } }, select: { id: true, stepIds: true } });
    for (const m of mods) await tx.intensityModifier.update({ where: { id: m.id }, data: { stepIds: m.stepIds.filter((x) => !gone.includes(x)) } });
  }
}
const stepIds = async (tx: Tx, strandId: string) =>
  (await tx.intensityStep.findMany({ where: { strandId }, orderBy: { sortOrder: "asc" }, select: { id: true } })).map((s) => s.id);

export async function createStep(strandId: string, input: { code: string; name: string }): Promise<{ id: string }> {
  return prisma.$transaction(async (tx) => {
    const n = await tx.intensityStep.count({ where: { strandId } });
    return tx.intensityStep.create({
      data: { strandId, code: required(input.code, "A code"), name: required(input.name, "A name"), sortOrder: n },
      select: { id: true },
    });
  });
}

export async function updateStep(id: string, patch: StepPatch): Promise<EditResult> {
  if (patch.frameSurcharge !== undefined && !(Number.isFinite(patch.frameSurcharge) && patch.frameSurcharge >= 0 && patch.frameSurcharge <= 5 && Math.abs(patch.frameSurcharge * 10 - Math.round(patch.frameSurcharge * 10)) < 1e-9)) throw new Error("A frame surcharge goes from 0 to 5 in steps of 0.1");
  return withImpact(async (tx) => {
    await tx.intensityStep.update({
      where: { id },
      data: {
        ...patch,
        ...(patch.code !== undefined && { code: required(patch.code, "A code") }),
        ...(patch.name !== undefined && { name: required(patch.name, "A name") }),
        ...(patch.description !== undefined && { description: clean(patch.description) }),
      },
    });
  });
}

export async function moveStep(id: string, toIndex: number): Promise<EditResult> {
  const { strandId } = await prisma.intensityStep.findUniqueOrThrow({ where: { id }, select: { strandId: true } });
  return withImpact(async (tx) => {
    const before = await stepIds(tx, strandId);
    await reorderSteps(tx, strandId, before, moveId(before, id, toIndex));
  });
}

export type StepUsage = { acts: number; presets: number };
export async function getStepUsage(id: string): Promise<StepUsage> {
  const [acts, presets] = await Promise.all([
    prisma.photoAct.count({ where: { OR: [{ stepId: id }, { abuseStepId: id }, { participants: { some: { placeStepId: id } } }] } }),
    prisma.intensityPreset.count({ where: { stepId: id } }),
  ]);
  return { acts, presets };
}

/** Deletes a step; its acts (and presets) move to `moveToId` in the same strand first */
export async function deleteStep(id: string, moveToId: string | null): Promise<EditResult> {
  const step = await prisma.intensityStep.findUniqueOrThrow({ where: { id }, select: { strandId: true } });
  const usage = await getStepUsage(id);
  if (usage.acts && !moveToId) throw new Error(`${usage.acts} acts use this step — choose where they go`);
  if (moveToId) {
    const target = await prisma.intensityStep.findUnique({ where: { id: moveToId }, select: { strandId: true } });
    if (!target || target.strandId !== step.strandId || moveToId === id) throw new Error("Move them to another step of this strand");
  }
  return withImpact(async (tx) => {
    if (moveToId) {
      await tx.photoAct.updateMany({ where: { stepId: id }, data: { stepId: moveToId } });
      await tx.photoAct.updateMany({ where: { abuseStepId: id }, data: { abuseStepId: moveToId } });
      await tx.photoActParticipant.updateMany({ where: { placeStepId: id }, data: { placeStepId: moveToId } });
      await tx.intensityPreset.updateMany({ where: { stepId: id }, data: { stepId: moveToId } });
    }
    const before = await stepIds(tx, step.strandId);
    await tx.intensityStep.delete({ where: { id } });
    await reorderSteps(tx, step.strandId, before, before.filter((x) => x !== id));
  });
}

// ── Boundaries ────────────────────────────────────────────────────────────────
export async function createBoundary(input: { sphere: Sphere; value: number; title: string }): Promise<void> {
  await prisma.intensitySphereBoundary.create({ data: { sphere: input.sphere, value: input.value, title: required(input.title, "A title") } });
}
export async function updateBoundary(id: string, patch: Partial<{ value: number; title: string; description: string | null }>): Promise<void> {
  await prisma.intensitySphereBoundary.update({
    where: { id },
    data: {
      ...patch,
      ...(patch.title !== undefined && { title: required(patch.title, "A title") }),
      ...(patch.description !== undefined && { description: clean(patch.description) }),
    },
  });
}
export async function deleteBoundary(id: string): Promise<void> {
  await prisma.intensitySphereBoundary.delete({ where: { id } });
}

// ── Fillings ──────────────────────────────────────────────────────────────────
export async function createFilling(input: { name: string; loadPoints: number }): Promise<void> {
  const n = await prisma.intensityFilling.count();
  await prisma.intensityFilling.create({ data: { name: required(input.name, "A name"), loadPoints: input.loadPoints, sortOrder: n } });
}

/** A rename rewrites the presets that name the filling */
export async function updateFilling(id: string, patch: Partial<{ name: string; loadPoints: number }>): Promise<EditResult> {
  const old = await prisma.intensityFilling.findUniqueOrThrow({ where: { id }, select: { name: true } });
  return withImpact(async (tx) => {
    const name = patch.name !== undefined ? required(patch.name, "A name") : undefined;
    await tx.intensityFilling.update({ where: { id }, data: { ...patch, ...(name && { name }) } });
    if (name && name !== old.name) await renameInPresets(tx, (p) => ({ ...p, fills: p.fills.map(([o, f]) => [o, f === old.name ? name : f]) }));
  });
}

export async function moveFilling(id: string, dir: -1 | 1): Promise<void> {
  const list = await prisma.intensityFilling.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true } });
  const ids = list.map((f) => f.id);
  const i = ids.indexOf(id);
  if (i < 0 || !ids[i + dir]) return;
  const next = moveId(ids, id, i + dir);
  await prisma.$transaction(next.map((fid, n) => prisma.intensityFilling.update({ where: { id: fid }, data: { sortOrder: n } })));
}

export async function getFillingUsage(id: string): Promise<StepUsage> {
  const f = await prisma.intensityFilling.findUniqueOrThrow({ where: { id }, select: { name: true } });
  const [acts, presets] = await Promise.all([
    prisma.photoAct.count({ where: { fills: { some: { fillingId: id } } } }),
    prisma.intensityPreset.findMany({ select: { payload: true } }),
  ]);
  return { acts, presets: presets.filter((p) => JSON.stringify((p.payload as { fills?: unknown }).fills ?? []).includes(JSON.stringify(f.name))).length };
}

export async function deleteFilling(id: string, moveToId: string | null): Promise<EditResult> {
  const f = await prisma.intensityFilling.findUniqueOrThrow({ where: { id }, select: { name: true } });
  const usage = await getFillingUsage(id);
  if ((usage.acts || usage.presets) && !moveToId) throw new Error(`${usage.acts} acts and ${usage.presets} presets use it — choose where they go`);
  const target = moveToId ? await prisma.intensityFilling.findUnique({ where: { id: moveToId }, select: { name: true } }) : null;
  if (moveToId && (!target || moveToId === id)) throw new Error("Move them to another filling");
  return withImpact(async (tx) => {
    if (target) {
      await tx.photoActFill.updateMany({ where: { fillingId: id }, data: { fillingId: moveToId } });
      await renameInPresets(tx, (p) => ({ ...p, fills: p.fills.map(([o, x]) => [o, x === f.name ? target.name : x]) }));
    }
    await tx.intensityFilling.delete({ where: { id } });
  });
}

// ── Presets (rewrites) ────────────────────────────────────────────────────────
type Payload = {
  options: [string, string][];
  roles: string[];
  fills: [string, number | string][];
  mouthDeep: boolean;
  personOptions?: [string, string][][];
  [key: string]: unknown;
};

/**
 * Rewrites every preset's payload (of one strand, when given) through `fn`; only the changed ones are written. The
 * fields `fn` does not touch stay (exposure, details, abuse, places); a rewrite of the option pairs applies to each
 * woman's own options too.
 */
export async function renameInPresets(tx: Tx, fn: (p: Payload) => Payload, strandId?: string): Promise<void> {
  const presets = await tx.intensityPreset.findMany({ where: strandId ? { strandId } : undefined, select: { id: true, payload: true } });
  for (const pr of presets) {
    const raw = (pr.payload ?? {}) as Partial<Payload>;
    const p: Payload = { ...raw, options: raw.options ?? [], roles: raw.roles ?? [], fills: raw.fills ?? [], mouthDeep: raw.mouthDeep === true };
    const next = fn(p);
    if (p.personOptions) next.personOptions = p.personOptions.map((list) => fn({ ...p, options: list }).options);
    if (JSON.stringify(next) !== JSON.stringify(p)) await tx.intensityPreset.update({ where: { id: pr.id }, data: { payload: next as Prisma.InputJsonValue } });
  }
}

/** How many acts each strand has — its kind is fixed and it cannot be deleted while it has any */
export async function getStrandUsage(): Promise<Record<string, number>> {
  const rows = await prisma.photoAct.groupBy({ by: ["strandId"], _count: { _all: true } });
  return Object.fromEntries(rows.map((r) => [r.strandId, r._count._all]));
}

// ── Modifiers (S4b) ───────────────────────────────────────────────────────────
export type ModifierKind = "TOGGLE" | "ONE" | "MULTI";
export type ModifierPatch = Partial<{
  name: string;
  hint: string | null;
  kind: ModifierKind;
  load: boolean;
  giverOnly: boolean;
  perPerson: boolean;
  /** The steps it applies on; empty = all */
  stepIds: string[];
  /** When it is offered — all must hold */
  conditions: ModifierCondition[];
  required: boolean;
  isTbd: boolean;
}>;

/** Acts that carry two or more options of the modifier — they forbid "one of" */
async function actsWithSeveral(modifierId: string): Promise<number> {
  const [row] = await prisma.$queryRaw<{ n: bigint }[]>`
    SELECT count(*) n FROM (
      SELECT x."photoActId" FROM (
        SELECT "photoActId", NULL::text AS "contributionId", "optionId" FROM "PhotoActOption"
        UNION ALL SELECT "photoActId", "contributionId", "optionId" FROM "PhotoActParticipantOption"
      ) x JOIN "IntensityModifierOption" o ON o.id = x."optionId"
      WHERE o."modifierId" = ${modifierId}
      GROUP BY x."photoActId", x."contributionId" HAVING count(*) > 1
    ) t`;
  return Number(row?.n ?? 0);
}

export async function createModifier(strandId: string, input: { name: string; kind: ModifierKind }): Promise<{ id: string }> {
  const n = await prisma.intensityModifier.count({ where: { strandId } });
  const name = required(input.name, "A name");
  return prisma.intensityModifier.create({
    // a toggle is its one option, named like it
    data: { strandId, name, kind: input.kind, sortOrder: n, ...(input.kind === "TOGGLE" && { options: { create: { name, points: 0 } } }) },
    select: { id: true },
  });
}

export async function updateModifier(id: string, patch: ModifierPatch): Promise<EditResult> {
  const old = await prisma.intensityModifier.findUniqueOrThrow({ where: { id }, select: { name: true, kind: true, strandId: true, options: { select: { id: true } } } });
  if (patch.kind && patch.kind !== "MULTI" && old.kind === "MULTI") {
    const n = await actsWithSeveral(id);
    if (n) throw new Error(`${n} acts carry several of its options — it stays “several”`);
  }
  if (patch.stepIds) {
    const n = await prisma.intensityStep.count({ where: { strandId: old.strandId, id: { in: patch.stepIds } } });
    if (n !== new Set(patch.stepIds).size) throw new Error("A step is not of this strand");
  }
  if (patch.conditions) {
    const others = await prisma.intensityModifier.findMany({ where: { strandId: old.strandId, id: { not: id } }, select: { id: true, options: { select: { id: true } } } });
    for (const c of patch.conditions) {
      if (c.kind !== "option") continue;
      const m = others.find((x) => x.id === c.modifierId);
      if (!m) throw new Error(c.modifierId === id ? "It cannot depend on its own options" : "The condition names a modifier of another strand");
      if (!c.optionIds.length || c.optionIds.some((o) => !m.options.some((x) => x.id === o))) throw new Error("Choose at least one option of that modifier");
    }
  }
  return withImpact(async (tx) => {
    const name = patch.name !== undefined ? required(patch.name, "A name") : undefined;
    const { conditions, ...rest } = patch;
    await tx.intensityModifier.update({
      where: { id },
      data: {
        ...rest,
        ...(conditions && { conditions: conditions as unknown as Prisma.InputJsonValue }),
        ...(name && { name }),
        ...(patch.hint !== undefined && { hint: clean(patch.hint) }),
      },
    });
    if (name && name !== old.name) {
      await renameInPresets(tx, (p) => ({ ...p, options: p.options.map(([m, o]) => [m === old.name ? name : m, o]) }), old.strandId);
    }
  });
}

export async function moveModifier(id: string, dir: -1 | 1): Promise<void> {
  const { strandId } = await prisma.intensityModifier.findUniqueOrThrow({ where: { id }, select: { strandId: true } });
  const ids = (await prisma.intensityModifier.findMany({ where: { strandId }, orderBy: { sortOrder: "asc" }, select: { id: true } })).map((m) => m.id);
  const i = ids.indexOf(id);
  if (!ids[i + dir]) return;
  await prisma.$transaction(moveId(ids, id, i + dir).map((mid, n) => prisma.intensityModifier.update({ where: { id: mid }, data: { sortOrder: n } })));
}

async function optionUsage(optionIds: string[]): Promise<number> {
  if (!optionIds.length) return 0;
  const [row] = await prisma.$queryRaw<{ n: bigint }[]>`
    SELECT count(DISTINCT "photoActId") n FROM (
      SELECT "photoActId" FROM "PhotoActOption" WHERE "optionId" = ANY(${optionIds}::text[])
      UNION ALL SELECT "photoActId" FROM "PhotoActParticipantOption" WHERE "optionId" = ANY(${optionIds}::text[])
    ) x`;
  return Number(row?.n ?? 0);
}
async function presetsNaming(strandId: string, modifier: string, option?: string): Promise<number> {
  const presets = await prisma.intensityPreset.findMany({ where: { strandId }, select: { payload: true } });
  return presets.filter((p) => ((p.payload as { options?: [string, string][] }).options ?? []).some(([m, o]) => m === modifier && (option === undefined || o === option))).length;
}

export async function getModifierUsage(id: string): Promise<StepUsage> {
  const m = await prisma.intensityModifier.findUniqueOrThrow({ where: { id }, select: { name: true, strandId: true, options: { select: { id: true } } } });
  return { acts: await optionUsage(m.options.map((o) => o.id)), presets: await presetsNaming(m.strandId, m.name) };
}

/** Deletes a modifier; the acts and presets that carry one of its options lose it */
export async function deleteModifier(id: string): Promise<EditResult> {
  const m = await prisma.intensityModifier.findUniqueOrThrow({ where: { id }, select: { name: true, strandId: true, options: { select: { id: true } } } });
  const optionIds = m.options.map((o) => o.id);
  return withImpact(async (tx) => {
    await tx.photoActOption.deleteMany({ where: { optionId: { in: optionIds } } });
    await tx.photoActParticipantOption.deleteMany({ where: { optionId: { in: optionIds } } });
    await rewriteConditions(tx, m.strandId, (c) => withoutOptions(c, new Set(optionIds)).filter((x) => !(x.kind === "option" && x.modifierId === id)));
    await renameInPresets(tx, (p) => ({ ...p, options: p.options.filter(([mod]) => mod !== m.name) }), m.strandId);
    await tx.intensityModifier.delete({ where: { id } });
  });
}

/** Rewrites the conditions of the strand's modifiers (an option deleted or moved, a modifier gone) */
async function rewriteConditions(tx: Tx, strandId: string, fn: (c: ModifierCondition[]) => ModifierCondition[]): Promise<void> {
  const mods = await tx.intensityModifier.findMany({ where: { strandId }, select: { id: true, conditions: true } });
  for (const m of mods) {
    const before = parseConditions(m.conditions);
    const after = fn(before);
    if (JSON.stringify(after) !== JSON.stringify(before)) await tx.intensityModifier.update({ where: { id: m.id }, data: { conditions: after as unknown as Prisma.InputJsonValue } });
  }
}

// ── Options (S4b) ─────────────────────────────────────────────────────────────
export type OptionPatch = Partial<{
  name: string;
  hint: string | null;
  points: number;
  pointsReceiver: number | null;
  pointsGiver: number | null;
  pointsGiverMan: number | null;
  needsMen: boolean;
  isDefault: boolean;
}>;

export async function createOption(modifierId: string, input: { name: string; points: number }): Promise<{ id: string }> {
  const n = await prisma.intensityModifierOption.count({ where: { modifierId } });
  return prisma.intensityModifierOption.create({ data: { modifierId, name: required(input.name, "A name"), points: input.points, sortOrder: n }, select: { id: true } });
}

export async function updateOption(id: string, patch: OptionPatch): Promise<EditResult> {
  const old = await prisma.intensityModifierOption.findUniqueOrThrow({
    where: { id },
    select: { name: true, modifierId: true, modifier: { select: { name: true, kind: true, strandId: true } } },
  });
  return withImpact(async (tx) => {
    const name = patch.name !== undefined ? required(patch.name, "A name") : undefined;
    // "one of" has one default at most
    if (patch.isDefault && old.modifier.kind !== "MULTI") {
      await tx.intensityModifierOption.updateMany({ where: { modifierId: old.modifierId, id: { not: id } }, data: { isDefault: false } });
    }
    await tx.intensityModifierOption.update({ where: { id }, data: { ...patch, ...(name && { name }), ...(patch.hint !== undefined && { hint: clean(patch.hint) }) } });
    if (name && name !== old.name) {
      await renameInPresets(tx, (p) => ({ ...p, options: p.options.map(([m, o]) => [m, m === old.modifier.name && o === old.name ? name : o]) }), old.modifier.strandId);
    }
  });
}

export async function moveOption(id: string, dir: -1 | 1): Promise<void> {
  const { modifierId } = await prisma.intensityModifierOption.findUniqueOrThrow({ where: { id }, select: { modifierId: true } });
  const ids = (await prisma.intensityModifierOption.findMany({ where: { modifierId }, orderBy: { sortOrder: "asc" }, select: { id: true } })).map((o) => o.id);
  const i = ids.indexOf(id);
  if (!ids[i + dir]) return;
  await prisma.$transaction(moveId(ids, id, i + dir).map((oid, n) => prisma.intensityModifierOption.update({ where: { id: oid }, data: { sortOrder: n } })));
}

export async function getOptionUsage(id: string): Promise<StepUsage> {
  const o = await prisma.intensityModifierOption.findUniqueOrThrow({ where: { id }, select: { name: true, modifier: { select: { name: true, strandId: true } } } });
  return { acts: await optionUsage([id]), presets: await presetsNaming(o.modifier.strandId, o.modifier.name, o.name) };
}

/** Deletes an option; its acts and presets move to `moveToId` (same modifier) or lose it (null) */
export async function deleteOption(id: string, moveToId: string | null): Promise<EditResult> {
  const o = await prisma.intensityModifierOption.findUniqueOrThrow({ where: { id }, select: { name: true, modifierId: true, modifier: { select: { name: true, strandId: true } } } });
  const target = moveToId ? await prisma.intensityModifierOption.findUnique({ where: { id: moveToId }, select: { name: true, modifierId: true } }) : null;
  if (moveToId && (!target || target.modifierId !== o.modifierId || moveToId === id)) throw new Error("Move them to another option of this modifier");
  return withImpact(async (tx) => {
    if (target) {
      await tx.$executeRaw`INSERT INTO "PhotoActOption" ("photoActId", "optionId") SELECT "photoActId", ${moveToId} FROM "PhotoActOption" WHERE "optionId" = ${id} ON CONFLICT DO NOTHING`;
      await tx.$executeRaw`INSERT INTO "PhotoActParticipantOption" ("photoActId", "contributionId", "optionId") SELECT "photoActId", "contributionId", ${moveToId} FROM "PhotoActParticipantOption" WHERE "optionId" = ${id} ON CONFLICT DO NOTHING`;
    }
    await tx.photoActOption.deleteMany({ where: { optionId: id } });
    await tx.photoActParticipantOption.deleteMany({ where: { optionId: id } });
    await rewriteConditions(tx, o.modifier.strandId, (c) => withoutOptions(c, new Set([id]), target ? { from: id, to: moveToId! } : undefined));
    await renameInPresets(
      tx,
      (p) => ({
        ...p,
        options: p.options.flatMap(([m, x]): [string, string][] => (m === o.modifier.name && x === o.name ? (target ? [[m, target.name]] : []) : [[m, x]])),
      }),
      o.modifier.strandId,
    );
    await tx.intensityModifierOption.delete({ where: { id } });
  });
}

// ── Presets (S4c) — shortcuts, no value depends on them ───────────────────────
export type PresetInput = {
  name: string;
  aliases: string[];
  /** What it means, in words; empty clears it */
  description?: string | null;
  strandId: string;
  stepId: string | null;
  payload: Payload;
  limits: { minMen: number | null; minWomen: number | null; exactWomen: number | null; minOthers: number | null; maxOthers: number | null };
};

function presetData(input: Partial<PresetInput>) {
  for (const v of Object.values(input.limits ?? {})) {
    if (v != null && (!Number.isInteger(v) || v < 0 || v > 9)) throw new Error("A limit is a whole number from 0 to 9");
  }
  return {
    ...(input.name !== undefined && { name: required(input.name, "A name") }),
    ...(input.aliases !== undefined && { aliases: [...new Set(input.aliases.map((a) => a.trim()).filter(Boolean))] }),
    ...(input.description !== undefined && { description: clean(input.description) }),
    ...(input.strandId !== undefined && { strandId: input.strandId }),
    ...(input.stepId !== undefined && { stepId: input.stepId }),
    ...(input.payload !== undefined && { payload: input.payload as Prisma.InputJsonValue }),
    ...(input.limits ?? {}),
  };
}

export async function createPreset(input: PresetInput): Promise<{ id: string }> {
  const last = await prisma.intensityPreset.aggregate({ _max: { sortOrder: true } });
  const data = presetData(input);
  return prisma.intensityPreset.create({
    data: { ...data, name: data.name!, strandId: input.strandId, sortOrder: (last._max.sortOrder ?? -1) + 1 },
    select: { id: true },
  });
}

export async function updatePreset(id: string, patch: Partial<PresetInput>): Promise<void> {
  await prisma.intensityPreset.update({ where: { id }, data: presetData(patch) });
}

/** Up or down among the strand's presets */
export async function movePreset(id: string, dir: -1 | 1): Promise<void> {
  const { strandId } = await prisma.intensityPreset.findUniqueOrThrow({ where: { id }, select: { strandId: true } });
  const list = await prisma.intensityPreset.findMany({ where: { strandId }, orderBy: { sortOrder: "asc" }, select: { id: true, sortOrder: true } });
  const i = list.findIndex((p) => p.id === id);
  const other = list[i + dir];
  if (!other) return;
  await prisma.$transaction([
    prisma.intensityPreset.update({ where: { id }, data: { sortOrder: other.sortOrder } }),
    prisma.intensityPreset.update({ where: { id: other.id }, data: { sortOrder: list[i]!.sortOrder } }),
  ]);
}

export async function deletePreset(id: string): Promise<void> {
  await prisma.intensityPreset.delete({ where: { id } });
}

// ── Matrix (S4c) ──────────────────────────────────────────────────────────────
/** The strand's Exposure × Details points (4 × 7 half steps); null = no presentation here */
export async function updateStrandMatrix(id: string, matrix: number[][] | null): Promise<EditResult> {
  if (matrix) {
    const ok = matrix.length === 4 && matrix.every((r) => r.length === 7 && r.every((v) => Number.isFinite(v) && Math.abs(Math.round(v * 10) - v * 10) < 1e-9 && Math.abs(v) <= 10));
    if (!ok) throw new Error("The matrix is 4 × 7 values in tenths");
  }
  return withImpact(async (tx) => {
    await tx.intensityStrand.update({ where: { id }, data: { matrix: matrix ?? Prisma.JsonNull } });
  });
}

/** The pair an act that names none gets — every such act moves with it */
export async function updateStrandMatrixDefault(id: string, exposure: number, details: number): Promise<EditResult> {
  if (!(Number.isInteger(exposure) && exposure >= 0 && exposure <= 3 && Number.isInteger(details) && details >= 0 && details <= 6)) {
    throw new Error("The default is an Exposure 0–3 and a Details 0–6");
  }
  return withImpact(async (tx) => {
    await tx.intensityStrand.update({ where: { id }, data: { defaultExposure: exposure, defaultDetails: details } });
  });
}

/** What each Exposure grade means on this strand — four texts */
export async function updateStrandAnchors(id: string, anchors: string[]): Promise<void> {
  if (anchors.length !== 4) throw new Error("Four Exposure texts");
  const clean4 = anchors.map((a) => a.trim());
  await prisma.intensityStrand.update({ where: { id }, data: { exposureAnchors: clean4.some(Boolean) ? clean4 : Prisma.JsonNull } });
}
