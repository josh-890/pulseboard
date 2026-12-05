import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { buildPhotoUrls } from "@/lib/media-url";
import { parsePhotoVariants } from "@/lib/types";
import { parsePoseFigure, poseFigureSchema, type PoseFigure } from "@/lib/pose-figure";

// The pose sketch library (2026-12-05, ADR-0043 amendment): standard pictograms traced on
// photos, linked to the pose / posture tags they illustrate — like a flag illustrates a
// nationality. Many-to-many; per tag one primary (its tile). Grouped by a Base posture
// value (null = Unsorted). The source photo is provenance only.

type Db = Prisma.TransactionClient | typeof prisma;

export type PoseSketchSource = { mediaItemId: string; url: string; thumbUrl: string; width: number; height: number };

export type PoseSketchRow = {
  id: string;
  name: string | null;
  note: string | null;
  figure: PoseFigure;
  baseTagId: string | null;
  source: PoseSketchSource | null;
  tags: { id: string; name: string; isPrimary: boolean }[];
  updatedAt: Date;
};

const SELECT = {
  id: true,
  name: true,
  note: true,
  figure: true,
  baseTagId: true,
  updatedAt: true,
  sourceMediaItem: { select: { id: true, variants: true, fileRef: true, originalWidth: true, originalHeight: true } },
  tags: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], select: { isPrimary: true, tag: { select: { id: true, name: true } } } },
} satisfies Prisma.PoseSketchSelect;

type Row = Prisma.PoseSketchGetPayload<{ select: typeof SELECT }>;

function toRow(r: Row): PoseSketchRow | null {
  const figure = parsePoseFigure(r.figure);
  if (!figure) return null;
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
    figure,
    baseTagId: r.baseTagId,
    source,
    tags: r.tags.map((t) => ({ id: t.tag.id, name: t.tag.name, isPrimary: t.isPrimary })),
    updatedAt: r.updatedAt,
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
};

function cleanText(s: string | null | undefined): string | null {
  const t = s?.trim();
  return t ? t.slice(0, 200) : null;
}

function parseFigure(figure: unknown): PoseFigure {
  const parsed = poseFigureSchema.safeParse(figure);
  if (!parsed.success) throw new Error("Not a pose figure");
  // The source lives on the sketch, not in the figure
  const { mediaItemId: _drop, ...rest } = parsed.data;
  return rest;
}

/** A new sketch; linking tags makes it primary for every tag that has none yet */
export async function createPoseSketch(input: PoseSketchInput): Promise<string> {
  const figure = parseFigure(input.figure);
  return prisma.$transaction(async (tx) => {
    const s = await tx.poseSketch.create({
      data: {
        figure,
        name: cleanText(input.name),
        note: cleanText(input.note),
        baseTagId: input.baseTagId || null,
        sourceMediaItemId: input.sourceMediaItemId || null,
      },
    });
    if (input.tagIds?.length) await setLinks(tx, s.id, input.tagIds);
    return s.id;
  });
}

/** Change a sketch's figure, title, note, group or links (only the fields given) */
export async function updatePoseSketch(id: string, input: Partial<PoseSketchInput>): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.poseSketch.update({
      where: { id },
      data: {
        ...(input.figure !== undefined ? { figure: parseFigure(input.figure) } : {}),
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
    const links = await tx.poseSketchTag.findMany({ where: { sketchId: id, isPrimary: true }, select: { tagId: true } });
    await tx.poseSketch.delete({ where: { id } });
    for (const l of links) await promoteNext(tx, l.tagId);
  });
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

/** tag id → its primary sketch's figure (the tiles) */
export async function getPrimaryFigures(tagIds?: string[]): Promise<Record<string, PoseFigure>> {
  const rows = await prisma.poseSketchTag.findMany({
    where: { isPrimary: true, ...(tagIds ? { tagId: { in: tagIds } } : {}) },
    select: { tagId: true, sketch: { select: { figure: true } } },
  });
  const out: Record<string, PoseFigure> = {};
  for (const r of rows) {
    const f = parsePoseFigure(r.sketch.figure);
    if (f) out[r.tagId] = f;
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
