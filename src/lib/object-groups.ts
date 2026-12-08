// The object groups as a tree (2026-12-08): a group may sit under another, up to three levels (Everyday ›
// Household › Kitchen). Pure — the service checks its changes with it, the catalogue and the card's picker draw
// with it.

export type ObjectGroupNode = { id: string; name: string; parentId: string | null; sortOrder: number };

export const MAX_GROUP_DEPTH = 3;

const bySort = (a: ObjectGroupNode, b: ObjectGroupNode) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);

/** The groups directly under a parent (null = the top), in their order */
export function childrenOf<G extends ObjectGroupNode>(groups: readonly G[], parentId: string | null): G[] {
  return groups.filter((g) => (g.parentId ?? null) === parentId).sort(bySort);
}

/** The group and its ancestors, from the top */
export function ancestry<G extends ObjectGroupNode>(groups: readonly G[], id: string): G[] {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const out: G[] = [];
  let g = byId.get(id);
  while (g && out.length <= groups.length) {
    out.unshift(g);
    g = g.parentId ? byId.get(g.parentId) : undefined;
  }
  return out;
}

/** "Everyday › Household › Kitchen" */
export function groupPath(groups: readonly ObjectGroupNode[], id: string | null): string {
  return id ? ancestry(groups, id).map((g) => g.name).join(" › ") : "";
}

/** The group and every group below it */
export function subtreeIds(groups: readonly ObjectGroupNode[], id: string): string[] {
  const out = [id];
  for (let i = 0; i < out.length; i++) for (const c of groups) if (c.parentId === out[i]) out.push(c.id);
  return out;
}

/** How many levels a group spans downwards (itself = 1) */
export function heightOf(groups: readonly ObjectGroupNode[], id: string): number {
  const kids = groups.filter((g) => g.parentId === id);
  return 1 + (kids.length ? Math.max(...kids.map((k) => heightOf(groups, k.id))) : 0);
}

/** Why a group cannot go under this parent — or null when it can */
export function parentProblem(groups: readonly ObjectGroupNode[], id: string, parentId: string | null): string | null {
  if (!parentId) return null;
  if (subtreeIds(groups, id).includes(parentId)) return "A group cannot go under itself or under one of its own subgroups";
  const depth = ancestry(groups, parentId).length + heightOf(groups, id);
  return depth > MAX_GROUP_DEPTH ? `Groups go ${MAX_GROUP_DEPTH} levels deep at most` : null;
}

/** Every group in tree order with its path and level (0 = top) — for selects */
export function groupOptions<G extends ObjectGroupNode>(groups: readonly G[]): { group: G; path: string; level: number }[] {
  const out: { group: G; path: string; level: number }[] = [];
  const walk = (parentId: string | null, level: number, prefix: string) => {
    for (const g of childrenOf(groups, parentId)) {
      const path = prefix ? `${prefix} › ${g.name}` : g.name;
      out.push({ group: g, path, level });
      walk(g.id, level + 1, path);
    }
  };
  walk(null, 0, "");
  return out;
}
