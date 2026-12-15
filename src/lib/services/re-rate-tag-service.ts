import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

// The "to-re-rate" tag (scene-description S4e, decided 2026-12-14): the switch-day migration tags the photos whose acts
// it dropped; saving a description takes it off. A normal tag — filterable like any other.

export const RE_RATE_GROUP = "Rating";
export const RE_RATE_TAG = "to-re-rate";

type Db = Prisma.TransactionClient | typeof prisma;

/** The tag (its group made when missing) */
export async function ensureReRateTag(db: Db = prisma): Promise<string> {
  const group = (await db.tagGroup.findUnique({ where: { name: RE_RATE_GROUP }, select: { id: true } }))
    ?? (await db.tagGroup.create({ data: { name: RE_RATE_GROUP, slug: "rating", domain: "CONTENT", description: "Workflow marks of the rating" }, select: { id: true } }));
  const tag = await db.tagDefinition.findUnique({ where: { groupId_name: { groupId: group.id, name: RE_RATE_TAG } }, select: { id: true } });
  return tag?.id ?? (await db.tagDefinition.create({
    data: { groupId: group.id, name: RE_RATE_TAG, slug: RE_RATE_TAG, nameNorm: RE_RATE_TAG, description: "Its acts were dropped on the switch day — describe it again" },
    select: { id: true },
  })).id;
}

/** A photo described: the tag comes off (when it has it) */
export async function clearReRate(mediaItemId: string, db: Db = prisma): Promise<void> {
  await db.mediaItemTag.deleteMany({ where: { mediaItemId, tagDefinition: { name: RE_RATE_TAG, group: { name: RE_RATE_GROUP } } } });
}
