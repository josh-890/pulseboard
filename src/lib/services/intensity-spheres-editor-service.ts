import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type { Sphere } from "@/lib/intensity-spheres";
import { diffValues, moveId, remapRange, type CatalogImpact } from "@/lib/intensity-spheres-editor";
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
export async function withImpact(change: (tx: Tx) => Promise<void>): Promise<EditResult> {
  const before = await snapshot();
  await prisma.$transaction(change);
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
  boundaryId: string | null;
}>;

/** Re-numbers the strand's steps in this order and carries the modifiers' ranges along */
async function reorderSteps(tx: Tx, strandId: string, before: string[], after: string[]): Promise<void> {
  for (const [i, id] of after.entries()) await tx.intensityStep.update({ where: { id }, data: { sortOrder: i } });
  const mods = await tx.intensityModifier.findMany({ where: { strandId, OR: [{ fromStep: { not: null } }, { toStep: { not: null } }] } });
  for (const m of mods) {
    const r = remapRange(m, before, after);
    if (r.fromStep !== m.fromStep || r.toStep !== m.toStep) await tx.intensityModifier.update({ where: { id: m.id }, data: r });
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
type Payload = { options: [string, string][]; roles: string[]; fills: [string, number | string][]; mouthDeep: boolean };

/** Rewrites every preset's payload through `fn`; only the changed ones are written */
export async function renameInPresets(tx: Tx, fn: (p: Payload) => Payload): Promise<void> {
  const presets = await tx.intensityPreset.findMany({ select: { id: true, payload: true } });
  for (const pr of presets) {
    const raw = (pr.payload ?? {}) as Partial<Payload>;
    const p: Payload = { options: raw.options ?? [], roles: raw.roles ?? [], fills: raw.fills ?? [], mouthDeep: raw.mouthDeep === true };
    const next = fn(p);
    if (JSON.stringify(next) !== JSON.stringify(p)) await tx.intensityPreset.update({ where: { id: pr.id }, data: { payload: next } });
  }
}

/** How many acts each strand has — its kind is fixed and it cannot be deleted while it has any */
export async function getStrandUsage(): Promise<Record<string, number>> {
  const rows = await prisma.photoAct.groupBy({ by: ["strandId"], _count: { _all: true } });
  return Object.fromEntries(rows.map((r) => [r.strandId, r._count._all]));
}
