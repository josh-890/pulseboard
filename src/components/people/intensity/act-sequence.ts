import type { PersonIntensityData } from "./types";

// The person's acts in the order the Intensity tab shows them (2026-11-28):
// highest level first, then more photos, then name — and the one sequence the
// viewer walks, whether the cards group by act or by level: each act's photos
// oldest session first, a photo showing several acts placed once, under its
// highest.

export type ActEntry = {
  id: string;
  name: string;
  description: string | null;
  level: number;
  scenarioId: string;
  scenarioName: string;
  photos: PersonIntensityData["evidence"][string];
  reached: PersonIntensityData["summary"]["reached"][string] | undefined;
};

/** Acts reached or with photos, highest first */
export function actEntries(data: PersonIntensityData): ActEntry[] {
  return data.scenarios
    .flatMap((sc) =>
      sc.acts
        .filter((a) => data.summary.reached[a.id] || (data.evidence[a.id]?.length ?? 0) > 0)
        .map((a) => ({
          ...a,
          scenarioId: sc.id,
          scenarioName: sc.name,
          photos: data.evidence[a.id] ?? [],
          reached: data.summary.reached[a.id],
        })),
    )
    .sort((x, y) => y.level - x.level || y.photos.length - x.photos.length || x.name.localeCompare(y.name));
}

/** The viewer's walk: photo ids in order, and each photo's acts (the first is the one it stands under) */
export function viewerSequence(entries: ActEntry[]): { ids: string[]; actsOf: Map<string, ActEntry[]> } {
  const ids: string[] = [];
  const actsOf = new Map<string, ActEntry[]>();
  for (const e of entries) {
    for (const p of e.photos) {
      const acts = actsOf.get(p.id);
      if (acts) acts.push(e);
      else {
        actsOf.set(p.id, [e]);
        ids.push(p.id);
      }
    }
  }
  return { ids, actsOf };
}

/** Acts with photos grouped by level, highest first */
export function levelGroups(entries: ActEntry[]): { level: number; acts: ActEntry[] }[] {
  const out: { level: number; acts: ActEntry[] }[] = [];
  for (const e of entries.filter((x) => x.photos.length > 0)) {
    const g = out.find((x) => x.level === e.level);
    if (g) g.acts.push(e);
    else out.push({ level: e.level, acts: [e] });
  }
  return out;
}
