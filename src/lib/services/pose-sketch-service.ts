import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { buildPhotoUrls } from "@/lib/media-url";
import { parsePhotoVariants } from "@/lib/types";
import { parsePoseFigure, type PoseFigure, type PoseView } from "@/lib/pose-figure";
import { composeVariant, emphasisForSection, parseEmphasis, parsePoseVariant, type BodyPart, type PoseVariant } from "@/lib/pose-variant";

// The pose sketch library (2026-12-05, ADR-0043 amendment): standard pictograms traced on
// photos, linked to the pose / posture tags they illustrate — like a flag illustrates a
// nationality. Many-to-many; per tag one primary (its tile). Grouped by a Base posture
// value (null = Unsorted). The source photo is provenance only.

type Db = Prisma.TransactionClient | typeof prisma;

export type PoseSketchSource = { mediaItemId: string; url: string; thumbUrl: string; width: number; height: number };

export type PoseSketchKind = "free" | "base" | "variant";

export type PoseSketchRow = {
  id: string;
  name: string | null;
  note: string | null;
  /** The figure drawn — a variant's composed with its base sketch */
  figure: PoseFigure;
  baseTagId: string | null;
  source: PoseSketchSource | null;
  tags: { id: string; name: string; isPrimary: boolean; emphasisManual: boolean; emphasis: BodyPart[] }[];
  updatedAt: Date;
  /** Pose sketch sets (2026-12-06): free, a base sketch (one per base × view) or a variant of one */
  kind: PoseSketchKind;
  view: PoseView | null;
  parentId: string | null;
  /** A variant's own overrides; its base sketch's figure */
  variant: PoseVariant | null;
  parentFigure: PoseFigure | null;
};

const SELECT = {
  id: true,
  name: true,
  note: true,
  figure: true,
  baseTagId: true,
  updatedAt: true,
  kind: true,
  view: true,
  parentId: true,
  parent: { select: { figure: true } },
  sourceMediaItem: { select: { id: true, variants: true, fileRef: true, originalWidth: true, originalHeight: true } },
  tags: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], select: { isPrimary: true, emphasis: true, emphasisManual: true, tag: { select: { id: true, name: true } } } },
} satisfies Prisma.PoseSketchSelect;

type Row = Prisma.PoseSketchGetPayload<{ select: typeof SELECT }>;

export const asKind = (k: string): PoseSketchKind => (k === "base" || k === "variant" ? k : "free");
const asView = (v: string | null): PoseView | null => (v === "front" || v === "side" ? v : null);

/** The figure a stored sketch draws: a variant composed with its base sketch */
export function figureOf(kind: PoseSketchKind, stored: unknown, parentStored: unknown): { figure: PoseFigure; variant: PoseVariant | null; parentFigure: PoseFigure | null } | null {
  if (kind !== "variant") {
    const figure = parsePoseFigure(stored);
    return figure ? { figure, variant: null, parentFigure: null } : null;
  }
  const variant = parsePoseVariant(stored);
  const parentFigure = parsePoseFigure(parentStored);
  if (!variant || !parentFigure) return null;
  return { figure: composeVariant(parentFigure, variant), variant, parentFigure };
}

function toRow(r: Row): PoseSketchRow | null {
  const kind = asKind(r.kind);
  const f = figureOf(kind, r.figure, r.parent?.figure);
  if (!f) return null;
  const m = r.sourceMediaItem;
  let source: PoseSketchSource | null = null;
  if (m) {
    const u = buildPhotoUrls(parsePhotoVariants(m.variants) ?? {}, m.fileRef);
    const url = u.view_1200 ?? u.full_2400 ?? (u.original || null);
    if (url) source = { mediaItemId: m.id, url, thumbUrl: u.gallery_512 ?? url, width: m.originalWidth, height: m.originalHeight };
  }
  return {
    id: r.id,
    name: r.name,
    note: r.note,
    figure: f.figure,
    baseTagId: r.baseTagId,
    source,
    tags: r.tags.map((t) => ({ id: t.tag.id, name: t.tag.name, isPrimary: t.isPrimary, emphasisManual: t.emphasisManual, emphasis: parseEmphasis(t.emphasis) })),
    updatedAt: r.updatedAt,
    kind,
    view: asView(r.view),
    parentId: r.parentId,
    variant: f.variant,
    parentFigure: f.parentFigure,
  };
}

/** The whole library, newest first; filter by a linked tag */
export async function listPoseSketches(opts: { tagId?: string } = {}): Promise<PoseSketchRow[]> {
  const rows = await prisma.poseSketch.findMany({
    where: opts.tagId ? { tags: { some: { tagId: opts.tagId } } } : undefined,
    orderBy: { updatedAt: "desc" },
    select: SELECT,
  });
  return rows.flatMap((r) => toRow(r) ?? []);
}

/** The base sketch of a Base posture in a view, if drawn */
export async function getBaseSketch(baseTagId: string, view: PoseView): Promise<PoseSketchRow | null> {
  const r = await prisma.poseSketch.findFirst({ where: { kind: "base", baseTagId, view }, select: SELECT });
  return r ? toRow(r) : null;
}

export async function getPoseSketch(id: string): Promise<PoseSketchRow | null> {
  const r = await prisma.poseSketch.findUnique({ where: { id }, select: SELECT });
  return r ? toRow(r) : null;
}

export type PoseSketchInput = {
  figure: unknown;
  name?: string | null;
  note?: string | null;
  baseTagId?: string | null;
  sourceMediaItemId?: string | null;
  tagIds?: string[];
  /** A base sketch (needs baseTagId + view) or a variant (needs parentId; figure = its overrides) */
  kind?: PoseSketchKind;
  view?: PoseView | null;
  parentId?: string | null;
};

function cleanText(s: string | null | undefined): string | null {
  const t = s?.trim();
  return t ? t.slice(0, 200) : null;
}

function parseFigure(figure: unknown): PoseFigure {
  // Version 1 is upgraded; unknown keys (an old photo id) are dropped — the source lives on the sketch
  const parsed = parsePoseFigure(figure);
  if (!parsed) throw new Error("Not a pose figure");
  return parsed;
}

function parseVariant(value: unknown): PoseVariant {
  const v = parsePoseVariant(value);
  if (!v) throw new Error("Not a pose variant");
  return v;
}

/** A base sketch's slot: its Base posture and view, both required */
function needSlot(baseTagId: string | null | undefined, view: PoseView | null | undefined): { baseTagId: string; view: PoseView } {
  if (!baseTagId) throw new Error("A base sketch needs a Base posture");
  if (view !== "front" && view !== "side") throw new Error("A base sketch needs a view (front or side)");
  return { baseTagId, view };
}

/** A new sketch; linking tags makes it primary for every tag that has none yet */
export async function createPoseSketch(input: PoseSketchInput): Promise<string> {
  const kind = input.kind ?? "free";
  return prisma.$transaction(async (tx) => {
    let slot: { baseTagId: string | null; view: PoseView | null; parentId: string | null } = { baseTagId: input.baseTagId || null, view: null, parentId: null };
    let figure: PoseFigure | PoseVariant;
    if (kind === "variant") {
      if (!input.parentId) throw new Error("A variant needs its base sketch");
      const parent = await tx.poseSketch.findUnique({ where: { id: input.parentId }, select: { kind: true, baseTagId: true, view: true } });
      if (!parent || parent.kind !== "base") throw new Error("A variant is derived from a base sketch");
      figure = parseVariant(input.figure);
      slot = { baseTagId: parent.baseTagId, view: asView(parent.view), parentId: input.parentId };
    } else {
      figure = parseFigure(input.figure);
      if (kind === "base") slot = { ...needSlot(input.baseTagId, input.view), parentId: null };
    }
    if (kind === "base") await refuseTakenSlot(tx, slot.baseTagId as string, slot.view as PoseView);
    const s = await tx.poseSketch.create({
      data: {
        figure,
        name: cleanText(input.name),
        note: cleanText(input.note),
        baseTagId: slot.baseTagId,
        sourceMediaItemId: input.sourceMediaItemId || null,
        kind,
        view: slot.view,
        parentId: slot.parentId,
      },
    });
    if (input.tagIds?.length) await setLinks(tx, s.id, input.tagIds);
    return s.id;
  });
}

/** Change a sketch's figure, title, note, group or links (only the fields given) */
export async function updatePoseSketch(id: string, input: Partial<PoseSketchInput>): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const cur = await tx.poseSketch.findUniqueOrThrow({ where: { id }, select: { kind: true, _count: { select: { variants: true } } } });
    const kind = asKind(cur.kind);
    // A base sketch and its variants keep their slot: the group follows the base sketch
    if (input.baseTagId !== undefined && kind === "variant") throw new Error("A variant's group is its base sketch's");
    if (input.baseTagId !== undefined && kind === "base")
      throw new Error(cur._count.variants > 0 ? "Detach the variants before moving this base sketch" : "Make it a free sketch before moving it to another group");
    await tx.poseSketch.update({
      where: { id },
      data: {
        ...(input.figure !== undefined ? { figure: kind === "variant" ? parseVariant(input.figure) : parseFigure(input.figure) } : {}),
        ...(input.name !== undefined ? { name: cleanText(input.name) } : {}),
        ...(input.note !== undefined ? { note: cleanText(input.note) } : {}),
        ...(input.baseTagId !== undefined ? { baseTagId: input.baseTagId || null } : {}),
      },
    });
    if (input.tagIds) await setLinks(tx, id, input.tagIds);
  });
}

export async function deletePoseSketch(id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const n = await tx.poseSketch.count({ where: { parentId: id } });
    if (n > 0) throw new Error(`This base sketch has ${n} variant${n === 1 ? "" : "s"} — detach them first`);
    const links = await tx.poseSketchTag.findMany({ where: { sketchId: id, isPrimary: true }, select: { tagId: true } });
    await tx.poseSketch.delete({ where: { id } });
    for (const l of links) await promoteNext(tx, l.tagId);
  });
}

async function refuseTakenSlot(tx: Db, baseTagId: string, view: PoseView, except?: string): Promise<void> {
  const taken = await tx.poseSketch.findFirst({ where: { kind: "base", baseTagId, view, ...(except ? { id: { not: except } } : {}) }, select: { id: true } });
  if (taken) throw new Error(`There already is a ${view} base sketch for this posture`);
}

/** A free sketch becomes the base sketch of its group in a view */
export async function promoteToBaseSketch(id: string, view: PoseView): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const s = await tx.poseSketch.findUniqueOrThrow({ where: { id }, select: { kind: true, baseTagId: true } });
    if (asKind(s.kind) !== "free") throw new Error("Only a free sketch can become a base sketch");
    const slot = needSlot(s.baseTagId, view);
    await refuseTakenSlot(tx, slot.baseTagId, slot.view, id);
    await tx.poseSketch.update({ where: { id }, data: { kind: "base", view: slot.view } });
  });
}

/** A base sketch without variants becomes a free sketch again */
export async function demoteBaseSketch(id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const n = await tx.poseSketch.count({ where: { parentId: id } });
    if (n > 0) throw new Error("Detach its variants first");
    await tx.poseSketch.update({ where: { id }, data: { kind: "free", view: null } });
  });
}

/** Every variant of a base sketch becomes a free sketch with its whole figure (composed now) */
export async function detachVariants(baseId: string): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const base = await tx.poseSketch.findUniqueOrThrow({ where: { id: baseId }, select: { figure: true } });
    const baseFig = parsePoseFigure(base.figure);
    if (!baseFig) throw new Error("The base sketch has no figure");
    const variants = await tx.poseSketch.findMany({ where: { parentId: baseId }, select: { id: true, figure: true } });
    for (const v of variants) {
      const ov = parsePoseVariant(v.figure);
      await tx.poseSketch.update({ where: { id: v.id }, data: { kind: "free", parentId: null, view: null, figure: ov ? composeVariant(baseFig, ov) : baseFig } });
    }
    return variants.length;
  });
}

/** The parts a tag's tile stresses with this sketch: set by hand, or (manual = false) from the section */
export async function setPoseSketchEmphasis(sketchId: string, tagId: string, manual: boolean, parts: string[]): Promise<void> {
  await prisma.poseSketchTag.update({
    where: { sketchId_tagId: { sketchId, tagId } },
    data: { emphasisManual: manual, emphasis: manual ? parseEmphasis(parts) : [] },
  });
}

/** "Doesn't fit": no variant of this value under this Base posture — its placeholder goes */
export async function dismissPoseVariant(baseTagId: string, tagId: string): Promise<void> {
  await prisma.poseSketchDismissal.upsert({ where: { baseTagId_tagId: { baseTagId, tagId } }, create: { baseTagId, tagId }, update: {} });
}

export async function undismissPoseVariant(baseTagId: string, tagId: string): Promise<void> {
  await prisma.poseSketchDismissal.deleteMany({ where: { baseTagId, tagId } });
}

/** Base posture id → the values dismissed under it */
export async function listPoseDismissals(): Promise<Record<string, string[]>> {
  const rows = await prisma.poseSketchDismissal.findMany({ select: { baseTagId: true, tagId: true } });
  const out: Record<string, string[]> = {};
  for (const r of rows) (out[r.baseTagId] ??= []).push(r.tagId);
  return out;
}

/** The tags a sketch illustrates, replaced as a whole */
async function setLinks(tx: Db, sketchId: string, tagIds: string[]): Promise<void> {
  const want = [...new Set(tagIds)];
  const have = await tx.poseSketchTag.findMany({ where: { sketchId }, select: { tagId: true, isPrimary: true } });
  const gone = have.filter((h) => !want.includes(h.tagId));
  if (gone.length) await tx.poseSketchTag.deleteMany({ where: { sketchId, tagId: { in: gone.map((g) => g.tagId) } } });
  for (const g of gone) if (g.isPrimary) await promoteNext(tx, g.tagId);
  const existing = new Set(have.map((h) => h.tagId));
  for (const tagId of want.filter((t) => !existing.has(t))) await link(tx, sketchId, tagId);
}

/** Link one sketch to one tag — primary when the tag has none yet; at the end of the tag's list */
async function link(tx: Db, sketchId: string, tagId: string): Promise<void> {
  const [primary, last] = await Promise.all([
    tx.poseSketchTag.findFirst({ where: { tagId, isPrimary: true }, select: { sketchId: true } }),
    tx.poseSketchTag.aggregate({ where: { tagId }, _max: { sortOrder: true } }),
  ]);
  await tx.poseSketchTag.create({ data: { sketchId, tagId, isPrimary: !primary, sortOrder: (last._max.sortOrder ?? -1) + 1 } });
}

/** The primary went: the tag's next sketch takes it */
async function promoteNext(tx: Db, tagId: string): Promise<void> {
  if (await tx.poseSketchTag.findFirst({ where: { tagId, isPrimary: true } })) return;
  const next = await tx.poseSketchTag.findFirst({ where: { tagId }, orderBy: { sortOrder: "asc" }, select: { sketchId: true } });
  if (next) await tx.poseSketchTag.update({ where: { sketchId_tagId: { sketchId: next.sketchId, tagId } }, data: { isPrimary: true } });
}

/** From the tag's side: link an existing sketch */
export async function linkPoseSketch(sketchId: string, tagId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    if (await tx.poseSketchTag.findUnique({ where: { sketchId_tagId: { sketchId, tagId } } })) return;
    await link(tx, sketchId, tagId);
  });
}

export async function unlinkPoseSketch(sketchId: string, tagId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const l = await tx.poseSketchTag.findUnique({ where: { sketchId_tagId: { sketchId, tagId } } });
    if (!l) return;
    await tx.poseSketchTag.delete({ where: { sketchId_tagId: { sketchId, tagId } } });
    if (l.isPrimary) await promoteNext(tx, tagId);
  });
}

/** ★ — this sketch is the one on the tag's tile */
export async function setPrimaryPoseSketch(tagId: string, sketchId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    if (!(await tx.poseSketchTag.findUnique({ where: { sketchId_tagId: { sketchId, tagId } } }))) throw new Error("The sketch is not linked to this tag");
    await tx.poseSketchTag.updateMany({ where: { tagId, isPrimary: true }, data: { isPrimary: false } });
    await tx.poseSketchTag.update({ where: { sketchId_tagId: { sketchId, tagId } }, data: { isPrimary: true } });
  });
}

export type TileFigure = { figure: PoseFigure; emphasis: BodyPart[] };
/** A tag's tile figures: its ★, and per Base posture the sketch drawn when that posture is chosen */
export type TagTileFigures = { primary: TileFigure | null; byBase: Record<string, TileFigure> };

/**
 * The tiles' figures (2026-12-06): per tag its ★, plus — the tile follows the chosen Base
 * posture — per posture the tag's linked sketch grouped under it (★ first, then by order).
 * Emphasis: the link's own when set by hand, else from the tag's Composer section.
 */
export async function getTileFigures(tagIds?: string[]): Promise<Record<string, TagTileFigures>> {
  const rows = await prisma.poseSketchTag.findMany({
    where: tagIds ? { tagId: { in: tagIds } } : undefined,
    orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
    select: {
      tagId: true,
      isPrimary: true,
      emphasis: true,
      emphasisManual: true,
      tag: { select: { groupId: true, group: { select: { name: true } } } },
      sketch: { select: { kind: true, figure: true, baseTagId: true, parent: { select: { figure: true } } } },
    },
  });
  const groupIds = [...new Set(rows.flatMap((r) => (r.tag.groupId ? [r.tag.groupId] : [])))];
  const sections = groupIds.length
    ? await prisma.composerSectionGroup.findMany({ where: { groupId: { in: groupIds } }, select: { groupId: true, section: { select: { name: true } } } })
    : [];
  const sectionOf = new Map(sections.map((s) => [s.groupId, s.section.name]));
  const out: Record<string, TagTileFigures> = {};
  for (const r of rows) {
    const f = figureOf(asKind(r.sketch.kind), r.sketch.figure, r.sketch.parent?.figure);
    if (!f) continue;
    // From the facet's name (Knees, Leg position …), else the section's (Legs)
    const byFacet = emphasisForSection(r.tag.group?.name);
    const emphasis = r.emphasisManual
      ? parseEmphasis(r.emphasis)
      : byFacet.length
        ? byFacet
        : emphasisForSection(r.tag.groupId ? sectionOf.get(r.tag.groupId) : null);
    const tile: TileFigure = { figure: f.figure, emphasis };
    const t = (out[r.tagId] ??= { primary: null, byBase: {} });
    if (r.isPrimary) t.primary = tile;
    if (r.sketch.baseTagId && !t.byBase[r.sketch.baseTagId]) t.byBase[r.sketch.baseTagId] = tile;
  }
  return out;
}

/** A tag merge: the source's links move to the target (a sketch linked to both keeps one link) */
export async function movePoseSketchLinks(tx: Db, fromTagId: string, toTagId: string): Promise<void> {
  const links = await tx.poseSketchTag.findMany({ where: { tagId: fromTagId } });
  await tx.poseSketchTag.deleteMany({ where: { tagId: fromTagId } });
  for (const l of links) {
    if (await tx.poseSketchTag.findUnique({ where: { sketchId_tagId: { sketchId: l.sketchId, tagId: toTagId } } })) continue;
    await link(tx, l.sketchId, toTagId);
  }
}
