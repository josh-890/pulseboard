import { prisma } from "@/lib/db";
import type { FramingTag } from "@/lib/framing";
import { addTagsToEntity } from "@/lib/services/entity-tag-service";

// The photo's framing tag and the Framing vocabulary (2026-12-13) — for the rating card's Details ↔ Framing hints.

/** The Framing group's tags in zoom order, and the one this photo carries; no Framing group → none */
export async function getPhotoFraming(mediaItemId: string): Promise<{ tags: FramingTag[]; current: FramingTag | null }> {
  const group = await prisma.tagGroup.findUnique({
    where: { name: "Framing" },
    select: { tags: { select: { id: true, name: true, detailsSize: true, description: true }, orderBy: { sortOrder: "asc" } } },
  });
  if (!group) return { tags: [], current: null };
  const on = await prisma.mediaItemTag.findFirst({ where: { mediaItemId, tagDefinitionId: { in: group.tags.map((t) => t.id) } }, select: { tagDefinitionId: true } });
  return { tags: group.tags, current: group.tags.find((t) => t.id === on?.tagDefinitionId) ?? null };
}

/** Sets the photo's framing tag — the group is exclusive, so it replaces the one there */
export async function setPhotoFraming(mediaItemId: string, tagId: string): Promise<void> {
  const tag = await prisma.tagDefinition.findFirst({ where: { id: tagId, group: { name: "Framing" } }, select: { id: true } });
  if (!tag) throw new Error("Not a framing tag");
  await addTagsToEntity("MEDIA_ITEM", mediaItemId, [tag.id]);
}
