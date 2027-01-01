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

export type DeleteBridge = {
  /** a tag that stays */
  id: string;
  /** the deleted tags it implied or was a kind of */
  via: string[];
  /** the further parents it gains so the chain holds (the deleted tag's own parents) */
  gains: string[];
};

/**
 * What deleting `doomedIds` (one after the other, as the service does) does to the tags that stay (2027-01-01): a
 * sub-tag moves up to the deleted tag's parent and takes its further parents; a tag that implied it implies the
 * deleted tag's parents directly — so a filter on an ancestor still finds it. No duplicate, never itself or its own
 * parent. Only tags whose further parents change are listed.
 */
export function bridgeOnDelete(doomedIds: readonly string[], all: readonly RelTag[]): DeleteBridge[] {
  const rel = new Map(all.map((t) => [t.id, { parentId: t.parentId, extra: [...t.extraParentIds] }]));
  const via = new Map<string, string[]>();
  const note = (id: string, x: string) => via.set(id, [...(via.get(id) ?? []), x]);
  for (const x of doomedIds) {
    const d = rel.get(x);
    if (!d) continue;
    const up = [...(d.parentId ? [d.parentId] : []), ...d.extra];
    for (const [id, t] of rel) {
      if (id === x) continue;
      if (t.extra.includes(x)) {
        t.extra = [...t.extra.filter((p) => p !== x), ...up];
        note(id, x);
      }
      if (t.parentId === x) {
        t.parentId = d.parentId;
        if (d.extra.length > 0) note(id, x);
        t.extra = [...t.extra, ...d.extra];
      }
      t.extra = t.extra.filter((p, i, a) => p !== id && p !== t.parentId && a.indexOf(p) === i);
    }
    rel.delete(x);
  }
  const doomed = new Set(doomedIds);
  const out: DeleteBridge[] = [];
  for (const t of all) {
    if (doomed.has(t.id) || !via.has(t.id)) continue;
    const gains = (rel.get(t.id)?.extra ?? []).filter((p) => !t.extraParentIds.includes(p));
    if (gains.length > 0) out.push({ id: t.id, via: via.get(t.id) ?? [], gains });
  }
  return out;
}
