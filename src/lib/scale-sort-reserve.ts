// Scale calibration — the reserve of the sort workspace (2026-12-31, agreed with the user): the photos still to sort on
// one axis, in the order the user picks from. First "begun, open here" — photos with anything set elsewhere but not
// this axis (they complete a profile); then the untouched photos, grouped by woman · set (the user chooses by eye, so
// photos of one set stay together). Photos already sorted on this axis leave the reserve (they lie in their bucket);
// with `includeSorted` they stay in their woman · set group. Pure.

export type ReservePhoto = {
  id: string;
  /** chosen = anything set by the user (a level of their own or Details) */
  chosen: boolean;
  /** this axis' value, undefined = not sorted here */
  value: number | undefined;
  woman: string;
  sessionId: string | null;
  sessionName: string | null;
};

export type ReserveGroup = { key: string; label: string; ids: string[] };
export type Reserve = { begun: string[]; groups: ReserveGroup[]; untouched: number };

export function reserveOf(photos: readonly ReservePhoto[], includeSorted = false): Reserve {
  const begun = photos.filter((p) => p.chosen && p.value === undefined).map((p) => p.id);
  const begunSet = new Set(begun);
  const rest = photos.filter((p) => !begunSet.has(p.id) && (includeSorted || (!p.chosen && p.value === undefined)));
  const groups = new Map<string, ReserveGroup>();
  for (const p of rest) {
    const key = `${p.woman}\u0000${p.sessionId ?? ""}`;
    const g = groups.get(key) ?? { key, label: p.sessionName ? `${p.woman} · ${p.sessionName}` : p.woman, ids: [] };
    g.ids.push(p.id);
    groups.set(key, g);
  }
  return {
    begun,
    groups: [...groups.values()].sort((a, b) => a.label.localeCompare(b.label)),
    untouched: rest.filter((p) => !p.chosen && p.value === undefined).length,
  };
}

/** the reserve as one walk (←/→), collapsed groups left out */
export function reserveOrder(reserve: Reserve, collapsed: ReadonlySet<string> = new Set()): string[] {
  return [...reserve.begun, ...reserve.groups.flatMap((g) => (collapsed.has(g.key) ? [] : g.ids))];
}

/** the photo to choose after `id` left the walk: the next one, else the one before, else none */
export function nextAfter(order: readonly string[], id: string): string | null {
  const at = order.indexOf(id);
  if (at < 0) return order[0] ?? null;
  return order[at + 1] ?? order[at - 1] ?? null;
}
