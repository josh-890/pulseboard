import { prisma } from "@/lib/db";
import { PHOTO_WHERE } from "@/lib/media-role";
import { buildPhotoUrls } from "@/lib/media-url";
import { parsePhotoVariants } from "@/lib/types";
import { cropFromBox, type Box, type Crop } from "@/lib/tag-example";

// An intensity object's examples (2026-12-08): the user's own photos with a crop, as the Tag examples (ADR-0042) —
// up to three, the first is the object's picture in the catalogue. Proposals are photos whose act carries the object.

export const MAX_OBJECT_EXAMPLES = 3;
/** Examples are square: a box around the object, filling most of the tile */
const TILE_ASPECT = 1;
const FRAMING = { fill: 0.9 };

type VariantRow = { variants: unknown; fileRef: string | null };
function urlsOf(m: VariantRow) {
  const u = buildPhotoUrls(parsePhotoVariants(m.variants) ?? {}, m.fileRef);
  return {
    thumbUrl: u.gallery_512 ?? u.view_1200 ?? (u.original || null),
    viewUrl: u.view_1200 ?? u.full_2400 ?? (u.original || null),
  };
}
const cropOf = (e: { cropX: number; cropY: number; cropW: number; cropH: number }): Crop => ({ x: e.cropX, y: e.cropY, w: e.cropW, h: e.cropH });

export type ObjectExample = {
  id: string;
  mediaItemId: string;
  thumbUrl: string;
  viewUrl: string;
  crop: Crop;
  box: Box | null;
  width: number;
  height: number;
};
export type ObjectExampleProposal = { mediaItemId: string; thumbUrl: string; viewUrl: string; width: number; height: number };
export type ObjectExamples = { examples: ObjectExample[]; proposals: ObjectExampleProposal[] };

/** object id → its first example (the catalogue's picture) */
export async function getObjectTitleExamples(): Promise<Record<string, { url: string; crop: Crop }>> {
  const rows = await prisma.intensityObjectExample.findMany({
    orderBy: [{ objectId: "asc" }, { sortOrder: "asc" }],
    select: { objectId: true, cropX: true, cropY: true, cropW: true, cropH: true, mediaItem: { select: { variants: true, fileRef: true } } },
  });
  const out: Record<string, { url: string; crop: Crop }> = {};
  for (const r of rows) {
    if (out[r.objectId]) continue;
    const { thumbUrl } = urlsOf(r.mediaItem);
    if (thumbUrl) out[r.objectId] = { url: thumbUrl, crop: cropOf(r) };
  }
  return out;
}

/** An object's examples, and — while there is room — photos whose act carries it */
export async function getObjectExamples(objectId: string): Promise<ObjectExamples> {
  const rows = await prisma.intensityObjectExample.findMany({
    where: { objectId },
    orderBy: { sortOrder: "asc" },
    include: { mediaItem: { select: { variants: true, fileRef: true, originalWidth: true, originalHeight: true } } },
  });
  const examples = rows.flatMap((e): ObjectExample[] => {
    const { thumbUrl, viewUrl } = urlsOf(e.mediaItem);
    if (!thumbUrl || !viewUrl) return [];
    const box = e.boxX != null && e.boxY != null && e.boxW != null && e.boxH != null ? { x: e.boxX, y: e.boxY, w: e.boxW, h: e.boxH } : null;
    return [{ id: e.id, mediaItemId: e.mediaItemId, thumbUrl, viewUrl, crop: cropOf(e), box, width: e.mediaItem.originalWidth, height: e.mediaItem.originalHeight }];
  });
  let proposals: ObjectExampleProposal[] = [];
  if (examples.length < MAX_OBJECT_EXAMPLES) {
    const media = await prisma.mediaItem.findMany({
      where: {
        mediaType: "PHOTO",
        ...PHOTO_WHERE,
        photoActs: { some: { OR: [{ objectId }, { fills: { some: { objectId } } }] } },
        objectExamples: { none: { objectId } },
      },
      orderBy: [{ isFavorite: "desc" }, { createdAt: "desc" }],
      take: 12,
      select: { id: true, variants: true, fileRef: true, originalWidth: true, originalHeight: true },
    });
    proposals = media.flatMap((m) => {
      const { thumbUrl, viewUrl } = urlsOf(m);
      return thumbUrl && viewUrl ? [{ mediaItemId: m.id, thumbUrl, viewUrl, width: m.originalWidth, height: m.originalHeight }] : [];
    });
  }
  return { examples, proposals };
}

const validBox = (b: Box) =>
  [b.x, b.y, b.w, b.h].every((v) => Number.isFinite(v)) && b.w >= 0.01 && b.h >= 0.01 && b.x >= 0 && b.y >= 0 && b.x + b.w <= 1.0001 && b.y + b.h <= 1.0001;

/** Add a photo as an example from a box around the object — or re-frame it if it is one already. At most three. */
export async function addObjectExample(objectId: string, mediaItemId: string, box: Box): Promise<void> {
  if (!validBox(box)) throw new Error("Draw a box around the object inside the photo");
  const photo = await prisma.mediaItem.findUniqueOrThrow({ where: { id: mediaItemId }, select: { originalWidth: true, originalHeight: true } });
  const crop = cropFromBox(box, photo.originalWidth / Math.max(1, photo.originalHeight), TILE_ASPECT, FRAMING);
  const data = { cropX: crop.x, cropY: crop.y, cropW: crop.w, cropH: crop.h, boxX: box.x, boxY: box.y, boxW: box.w, boxH: box.h };
  await prisma.$transaction(async (tx) => {
    const existing = await tx.intensityObjectExample.findUnique({ where: { objectId_mediaItemId: { objectId, mediaItemId } } });
    if (existing) return void (await tx.intensityObjectExample.update({ where: { id: existing.id }, data }));
    const count = await tx.intensityObjectExample.count({ where: { objectId } });
    if (count >= MAX_OBJECT_EXAMPLES) throw new Error(`An object has at most ${MAX_OBJECT_EXAMPLES} examples — remove one first`);
    await tx.intensityObjectExample.create({ data: { objectId, mediaItemId, ...data, sortOrder: count } });
  });
}

/** Moves an example one place (−1 earlier, +1 later); the first is the object's picture */
export async function moveObjectExample(id: string, dir: -1 | 1): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const e = await tx.intensityObjectExample.findUniqueOrThrow({ where: { id }, select: { objectId: true } });
    const list = await tx.intensityObjectExample.findMany({ where: { objectId: e.objectId }, orderBy: { sortOrder: "asc" }, select: { id: true } });
    const i = list.findIndex((x) => x.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
    for (const [k, x] of list.entries()) await tx.intensityObjectExample.update({ where: { id: x.id }, data: { sortOrder: k } });
  });
}

export async function removeObjectExample(id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const e = await tx.intensityObjectExample.delete({ where: { id }, select: { objectId: true } });
    const rest = await tx.intensityObjectExample.findMany({ where: { objectId: e.objectId }, orderBy: { sortOrder: "asc" }, select: { id: true } });
    for (const [k, x] of rest.entries()) await tx.intensityObjectExample.update({ where: { id: x.id }, data: { sortOrder: k } });
  });
}
