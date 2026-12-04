// The Intensity Atlas (2026-11-29): every evidence photo of one act, across
// people and sets, side by side — the way label QA checks a class: same next
// to same, so a photo that does not belong stands out. Pure: the bands an
// act's links fall into.

import { markedPoints } from "@/lib/intensity";

/** One evidence link: a photo as evidence of the act for one person */
export type AtlasLink = {
  contributionActId: string;
  mediaItemId: string;
  personId: string;
  /** The actlets marked on the photo for this act, sorted */
  actletIds: string[];
  isAnchor: boolean;
};

/** A photo in a band — once, with every person it is evidence for there */
export type AtlasTile = {
  mediaItemId: string;
  links: { contributionActId: string; personId: string }[];
  personIds: string[];
  isAnchor: boolean;
};

/** One combination present: the act alone, or act · actlet(s) at the level they lift it to */
export type AtlasBand = {
  /** `""` for the act alone, else the sorted actlet ids joined by `+` */
  key: string;
  name: string;
  /** The actlets' names, without the act */
  actletNames: string[];
  level: number;
  tiles: AtlasTile[];
};

/** The key of a mark set — the same as the person's ladder uses */
export const comboKey = (actletIds: string[]) =>
  [...actletIds].sort().join("+");

/**
 * The bands of an act: one per combination present, by rising level (see
 * `orderBands`). Links keep their order (the caller sorts them); a photo shows
 * once per band, holding every person it is evidence for with that mark set.
 */
export function atlasBands(
  act: { name: string; level: number },
  actlets: { id: string; name: string; points: number; group?: { isRegion: boolean } | null }[],
  links: AtlasLink[],
): AtlasBand[] {
  const known = new Map(actlets.map((x) => [x.id, x]));
  const bands = new Map<string, AtlasBand>();
  for (const l of links) {
    const key = comboKey(l.actletIds);
    let band = bands.get(key);
    if (!band) {
      const parts = key
        ? key.split("+").flatMap((id) => known.get(id) ?? [])
        : [];
      band = {
        key,
        name: parts.length
          ? `${act.name} · ${parts.map((x) => x.name).join(" + ")}`
          : act.name,
        actletNames: parts.map((x) => x.name),
        // Of the Region's actlets the highest counts (2026-12-04)
        level: act.level + markedPoints(parts.map((x) => x.id), (id) => known.get(id)?.points, (id) => !!known.get(id)?.group?.isRegion),
        tiles: [],
      };
      bands.set(key, band);
    }
    let tile = band.tiles.find((t) => t.mediaItemId === l.mediaItemId);
    if (!tile) {
      tile = {
        mediaItemId: l.mediaItemId,
        links: [],
        personIds: [],
        isAnchor: false,
      };
      band.tiles.push(tile);
    }
    tile.links.push({
      contributionActId: l.contributionActId,
      personId: l.personId,
    });
    if (!tile.personIds.includes(l.personId)) tile.personIds.push(l.personId);
    tile.isAnchor ||= l.isAnchor;
  }
  return orderBands([...bands.values()], "asc");
}

/** Rising (the default) or falling levels */
export type LevelOrder = "asc" | "desc";

/**
 * Bands by level, rising or falling; at the same level the act alone comes
 * first, then by name.
 */
export function orderBands<T extends { key: string; name: string; level: number }>(
  bands: T[],
  order: LevelOrder,
): T[] {
  return [...bands].sort(
    (x, y) =>
      (order === "asc" ? x.level - y.level : y.level - x.level) ||
      (x.key === "" ? -1 : y.key === "" ? 1 : 0) ||
      x.name.localeCompare(y.name),
  );
}

/** The same photos grouped by person instead — a photo of two people shows under each */
export function atlasByPerson(
  bands: AtlasBand[],
  nameOf: (personId: string) => string,
): {
  personId: string;
  name: string;
  tiles: (AtlasTile & { band: AtlasBand })[];
}[] {
  const byPerson = new Map<string, (AtlasTile & { band: AtlasBand })[]>();
  for (const band of bands) {
    for (const t of band.tiles) {
      for (const p of t.personIds)
        byPerson.set(p, [...(byPerson.get(p) ?? []), { ...t, band }]);
    }
  }
  return [...byPerson.entries()]
    .map(([personId, tiles]) => ({ personId, name: nameOf(personId), tiles }))
    .sort((x, y) => x.name.localeCompare(y.name));
}
