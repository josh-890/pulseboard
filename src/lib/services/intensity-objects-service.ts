import { prisma } from "@/lib/db";
import { OBJECT_KINDS, OBJECT_SCALE_KEY, parseObjectScale, type ObjectKind, type ObjectScale } from "@/lib/intensity-objects";
import { OPENINGS, type Opening } from "@/lib/intensity-spheres";
import { renameInPresets, withImpact, type EditResult } from "@/lib/services/intensity-spheres-editor-service";

// The object catalogue (ADR-0036 amendment 2026-12-07): objects with their load index, the picker groups and the
// scale. A change that moves values runs through withImpact (recompute + what moved); a pure label change does not.

export type ObjectInput = {
  name: string;
  kind: ObjectKind;
  groupId: string | null;
  diameterCm: number;
  lengthCm?: number | null;
  form: number;
  texture: number;
  weird: number;
  openings?: Opening[];
  aliases?: string[];
  hint?: string | null;
  isGeneric?: boolean;
};
export type ObjectPatch = Partial<ObjectInput>;

const grade = (v: number, lo: number, hi: number, what: string) => {
  if (!Number.isInteger(v) || v < lo || v > hi) throw new Error(`${what} is ${lo}–${hi}`);
  return v;
};
function checked(p: ObjectPatch): ObjectPatch {
  const out: ObjectPatch = { ...p };
  if (p.name !== undefined) { const t = p.name.trim(); if (!t) throw new Error("A name is required"); out.name = t; }
  if (p.kind !== undefined && !(OBJECT_KINDS as readonly string[]).includes(p.kind)) throw new Error("Unknown kind");
  if (p.diameterCm !== undefined && !(p.diameterCm > 0 && p.diameterCm <= 40)) throw new Error("The diameter is in cm, above 0");
  if (p.lengthCm != null && !(p.lengthCm > 0)) throw new Error("The length is in cm, above 0");
  if (p.form !== undefined) grade(p.form, 1, 5, "Form");
  if (p.texture !== undefined) grade(p.texture, 1, 5, "Texture");
  if (p.weird !== undefined) grade(p.weird, 0, 3, "Weird");
  if (p.openings !== undefined) {
    if (!p.openings.length || !p.openings.every((o) => (OPENINGS as readonly string[]).includes(o))) throw new Error("At least one opening");
  }
  if (p.aliases !== undefined) out.aliases = [...new Set(p.aliases.map((a) => a.trim()).filter(Boolean))];
  if (p.hint !== undefined) out.hint = p.hint?.trim() || null;
  return out;
}

const VALUE_FIELDS = ["diameterCm", "form", "texture", "weird"] as const;

export async function createObject(input: ObjectInput): Promise<{ id: string }> {
  const data = checked(input) as ObjectInput;
  const last = await prisma.intensityObject.aggregate({ where: { groupId: data.groupId }, _max: { sortOrder: true } });
  return prisma.intensityObject.create({
    data: { ...data, openings: data.openings ?? [...OPENINGS], sortOrder: (last._max.sortOrder ?? -1) + 1 },
    select: { id: true },
  });
}

/** A change of the diameter, form, texture or weird moves values; a name is rewritten in the presets */
export async function updateObject(id: string, patch: ObjectPatch): Promise<EditResult | null> {
  const data = checked(patch);
  const before = await prisma.intensityObject.findUniqueOrThrow({ where: { id }, select: { name: true } });
  const renamed = data.name !== undefined && data.name !== before.name;
  const moves = VALUE_FIELDS.some((f) => data[f] !== undefined);
  const write = async (tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0]) => {
    await tx.intensityObject.update({ where: { id }, data });
    if (renamed) await renameObjectInPresets(tx, before.name, data.name!);
  };
  if (moves) return withImpact(write);
  await prisma.$transaction(write);
  return null;
}

export async function getObjectUsage(id: string): Promise<{ acts: number; presets: number }> {
  const o = await prisma.intensityObject.findUniqueOrThrow({ where: { id }, select: { name: true } });
  const [acts, presets] = await Promise.all([
    prisma.photoAct.count({ where: { OR: [{ objectId: id }, { fills: { some: { objectId: id } } }] } }),
    prisma.intensityPreset.findMany({ select: { payload: true } }),
  ]);
  const key = JSON.stringify(o.name);
  return { acts, presets: presets.filter((p) => JSON.stringify(p.payload ?? {}).includes(key)).length };
}

/** Deletes an object; its acts and presets move to another first (or the act loses its object when none is chosen
 * and nothing uses it) */
export async function deleteObject(id: string, moveToId: string | null): Promise<EditResult> {
  const o = await prisma.intensityObject.findUniqueOrThrow({ where: { id }, select: { name: true } });
  const usage = await getObjectUsage(id);
  if ((usage.acts || usage.presets) && !moveToId) throw new Error(`${usage.acts} acts and ${usage.presets} presets use it — choose where they go`);
  const target = moveToId ? await prisma.intensityObject.findUnique({ where: { id: moveToId }, select: { name: true } }) : null;
  if (moveToId && (!target || moveToId === id)) throw new Error("Move them to another object");
  return withImpact(async (tx) => {
    if (target) {
      await tx.photoAct.updateMany({ where: { objectId: id }, data: { objectId: moveToId } });
      await tx.photoActFill.updateMany({ where: { objectId: id }, data: { objectId: moveToId } });
      await renameObjectInPresets(tx, o.name, target.name);
    }
    await tx.intensityObject.delete({ where: { id } });
  });
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
async function renameObjectInPresets(tx: Tx, from: string, to: string) {
  await renameInPresets(tx, (p) => ({
    ...p,
    fills: p.fills.map(([op, x]) => [op, x === from ? to : x]),
    ...(p.object === from && { object: to }),
  }));
}

// ── Groups ────────────────────────────────────────────────────────────────────
export async function createObjectGroup(name: string): Promise<{ id: string }> {
  const t = name.trim();
  if (!t) throw new Error("A name is required");
  const last = await prisma.intensityObjectGroup.aggregate({ _max: { sortOrder: true } });
  return prisma.intensityObjectGroup.create({ data: { name: t, sortOrder: (last._max.sortOrder ?? -1) + 1 }, select: { id: true } });
}
export async function renameObjectGroup(id: string, name: string): Promise<void> {
  const t = name.trim();
  if (!t) throw new Error("A name is required");
  await prisma.intensityObjectGroup.update({ where: { id }, data: { name: t } });
}
export async function moveObjectGroup(id: string, dir: -1 | 1): Promise<void> {
  const all = await prisma.intensityObjectGroup.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true } });
  const i = all.findIndex((g) => g.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= all.length) return;
  [all[i], all[j]] = [all[j]!, all[i]!];
  await prisma.$transaction(all.map((g, k) => prisma.intensityObjectGroup.update({ where: { id: g.id }, data: { sortOrder: k } })));
}
/** Its objects stay, without a group */
export async function deleteObjectGroup(id: string): Promise<void> {
  await prisma.intensityObjectGroup.delete({ where: { id } });
}

// ── The scale ─────────────────────────────────────────────────────────────────
export async function getObjectScale(): Promise<ObjectScale> {
  const row = await prisma.setting.findUnique({ where: { key: OBJECT_SCALE_KEY } });
  return parseObjectScale(row?.value);
}

/** Checks and stores the scale; every value is written again */
export async function updateObjectScale(scale: ObjectScale): Promise<EditResult> {
  for (const op of OPENINGS) {
    const t = scale.dTables[op];
    if (t.length !== 9 || t.some((v, i) => !(v > 0) || (i > 0 && v <= t[i - 1]!))) throw new Error(`The ${op.toLowerCase()} table rises in 9 steps`);
  }
  if (!scale.classes.length || scale.classes.some((c, i) => !c.label.trim() || (i > 0 && c.upTo <= scale.classes[i - 1]!.upTo))) throw new Error("The classes rise, each with a label");
  if (scale.weirdPoints.length !== 4) throw new Error("Weird has four grades");
  const clean = parseObjectScale(JSON.stringify(scale));
  return withImpact(async (tx) => {
    await tx.setting.upsert({ where: { key: OBJECT_SCALE_KEY }, create: { key: OBJECT_SCALE_KEY, value: JSON.stringify(clean) }, update: { value: JSON.stringify(clean) } });
  });
}
