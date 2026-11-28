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

export type Boundary = PersonIntensityData["boundaries"][number];

/** An act in its band — the photos it holds on the wall (each photo once, under its highest act) */
export type BandAct = { entry: ActEntry; owned: ActEntry["photos"] };

/** One level of the ladder */
export type Band = {
  level: number;
  /** The scale step's title at this level, if it has one */
  title: string | null;
  acts: BandAct[];
  /** Photos in the band, each once */
  photos: number;
  /** The boundary whose zone starts with this band — shown as the divider above it */
  boundaryAbove: Boundary | null;
};

// The ladder (2026-11-28): the acts reached or shown, banded by level, highest
// first — like days under their months in a photo library, the bands fall into
// zones between the boundaries; a boundary heads the highest band of its zone
// (levels from it up to the next boundary), a boundary with nothing in its zone
// is left out. Acts without photos stay in their band.
export function ladder(entries: ActEntry[], scale: PersonIntensityData["scale"], boundaries: Boundary[]): Band[] {
  const seen = new Set<string>();
  const bands: Band[] = [];
  for (const e of [...entries].sort((x, y) => y.level - x.level)) {
    const owned = e.photos.filter((p) => !seen.has(p.id));
    for (const p of owned) seen.add(p.id);
    let band = bands.find((b) => b.level === e.level);
    if (!band) {
      band = { level: e.level, title: scale.find((s) => s.value === e.level)?.title ?? null, acts: [], photos: 0, boundaryAbove: null };
      bands.push(band);
    }
    band.acts.push({ entry: e, owned });
    band.photos += owned.length;
  }
  const asc = [...boundaries].sort((x, y) => x.value - y.value);
  asc.forEach((b, i) => {
    const ceiling = asc[i + 1]?.value ?? Infinity;
    const top = bands.find((band) => band.level >= b.value && band.level < ceiling);
    if (top) top.boundaryAbove = b;
  });
  return bands;
}
