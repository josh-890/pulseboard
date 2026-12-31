// Tag relations on the Tags page (2026-12-31, with the user — the Danbooru / Hydrus way): the tree shows one relation,
// "is a kind of" — a tag under its parent of the same group. What a tree cannot show is listed at the tag: a parent in
// another group (bikini-bottoms in Outfit → bikini in Swimwear) and the further parents of a combination (bikini-lift
// implies bikini besides clothes-lift). "Implied by" lists every tag under it, any group. Pure.

export type RelTag = { id: string; groupId: string; parentId: string | null; extraParentIds: readonly string[] };

/** The parents the indentation does not show: the own parent when it lives in another group, and every further parent */
export function unshownParents(tag: RelTag, byId: ReadonlyMap<string, RelTag>): string[] {
  const out: string[] = [];
  if (tag.parentId) {
    const p = byId.get(tag.parentId);
    if (!p || p.groupId !== tag.groupId) out.push(tag.parentId);
  }
  for (const id of tag.extraParentIds) if (id !== tag.parentId && !out.includes(id)) out.push(id);
  return out;
}

/** Every tag right under this one — its own parent or a further parent — any group */
export function impliedBy<T extends Pick<RelTag, "id" | "parentId" | "extraParentIds">>(tagId: string, all: readonly T[]): T[] {
  return all.filter((t) => t.id !== tagId && (t.parentId === tagId || t.extraParentIds.includes(tagId)));
}

/** For the clean-up filter: a tag with a parent the tree does not show */
export function hasUnshownParents(tag: RelTag, byId: ReadonlyMap<string, RelTag>): boolean {
  return unshownParents(tag, byId).length > 0;
}

/** The further parents after adding one (no duplicate, never the own parent) */
export function withExtraParent(tag: RelTag, parentId: string): string[] {
  if (parentId === tag.id || parentId === tag.parentId || tag.extraParentIds.includes(parentId)) return [...tag.extraParentIds];
  return [...tag.extraParentIds, parentId];
}
