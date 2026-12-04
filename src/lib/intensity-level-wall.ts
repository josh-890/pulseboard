// The Level wall (2026-11-29): the catalog's calibration seen in photos — a
// row per level, a column per scenario, each act and act · actlet combination
// rated at its level with its anchors (or a few recent photos standing in).
// Down a column: are the steps within a scenario right? Across a row: is the
// same level as intense in another scenario? Pure: the entries and the rows.

import { atlasBands, type AtlasLink } from "@/lib/intensity-atlas";
import { INTENSITY_STEP } from "@/lib/intensity";

/** Photos an entry shows */
export const WALL_PHOTOS = 3;

export type WallAct = {
  id: string;
  name: string;
  level: number;
  scenarioId: string;
  actlets: { id: string; name: string; points: number; group?: { isRegion: boolean } | null }[];
};

export type WallEntry = {
  /** `actId:comboKey` */
  key: string;
  actId: string;
  actName: string;
  scenarioId: string;
  /** The band's key — `""` for the act alone */
  comboKey: string;
  /** "Pose" or "Pose · Arched" */
  name: string;
  /** The combination's actlets (id, name, points), in the act's order */
  actlets: { id: string; name: string; points: number }[];
  /** What the actlets add to the act's level */
  step: number;
  level: number;
  photos: number;
  people: number;
  /** Up to three: the anchors, else the most recent photos (`sample`) */
  shown: { mediaItemId: string; sample: boolean }[];
  /** An act of the catalog with no photo yet — only when gaps are asked for */
  gap: boolean;
};

/**
 * The entries of the wall: every band rated (an act with exactly a set of
 * actlets), and — with `gaps` — every act with no photo at all, empty, at its
 * level. Links keep their order (newest first), so samples are the latest.
 */
export function levelWallEntries(
  acts: WallAct[],
  links: (AtlasLink & { actId: string })[],
  gaps: boolean,
): WallEntry[] {
  const byAct = new Map<string, AtlasLink[]>();
  for (const l of links) byAct.set(l.actId, [...(byAct.get(l.actId) ?? []), l]);
  const entries: WallEntry[] = [];
  for (const act of acts) {
    const own = byAct.get(act.id) ?? [];
    if (own.length === 0) {
      if (gaps)
        entries.push({
          key: `${act.id}:`,
          actId: act.id,
          actName: act.name,
          scenarioId: act.scenarioId,
          comboKey: "",
          name: act.name,
          actlets: [],
          step: 0,
          level: act.level,
          photos: 0,
          people: 0,
          shown: [],
          gap: true,
        });
      continue;
    }
    const order = new Map(act.actlets.map((a, i) => [a.id, i]));
    for (const band of atlasBands(act, act.actlets, own)) {
      const ids = band.key ? band.key.split("+") : [];
      const actlets = act.actlets
        .filter((a) => ids.includes(a.id))
        .sort((x, y) => order.get(x.id)! - order.get(y.id)!);
      const anchors = band.tiles.filter((t) => t.isAnchor);
      const shown = (anchors.length ? anchors : band.tiles)
        .slice(0, WALL_PHOTOS)
        .map((t) => ({ mediaItemId: t.mediaItemId, sample: anchors.length === 0 }));
      entries.push({
        key: `${act.id}:${band.key}`,
        actId: act.id,
        actName: act.name,
        scenarioId: act.scenarioId,
        comboKey: band.key,
        name: band.name,
        actlets,
        step: band.level - act.level,
        level: band.level,
        photos: band.tiles.length,
        people: new Set(band.tiles.flatMap((t) => t.personIds)).size,
        shown,
        gap: false,
      });
    }
  }
  return entries;
}

/**
 * The rows: every half step from the lowest entry to the highest — empty ones
 * too, so the distance between two levels reads true.
 */
export function levelWallRows(entries: { level: number }[]): number[] {
  if (entries.length === 0) return [];
  const levels = entries.map((e) => e.level);
  const lo = Math.min(...levels);
  const hi = Math.max(...levels);
  const rows: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += INTENSITY_STEP) rows.push(Math.round(v * 2) / 2);
  return rows;
}

/** How many entries a change moves: the act's level moves its whole family; an actlet's points the entries holding it */
export function entriesMoved(
  entries: WallEntry[],
  change: { actId: string } | { actletId: string },
): number {
  return "actId" in change
    ? entries.filter((e) => e.actId === change.actId).length
    :entries.filter((e) => e.actlets.some((a) => a.id === change.actletId)).length;
}

// ─── Compare stage (2026-11-29) ─────────────────────────────────────────────
// Two to four entries large, side by side. What to compare comes from a
// preset — the act's steps, the same level elsewhere, the neighbours — or
// from the tray.

/** The act's family: the act alone and every combination of it, by level */
export function familyOf(entries: WallEntry[], key: string): WallEntry[] {
  const e = entries.find((x) => x.key === key);
  if (!e) return [];
  return byLevel(entries.filter((x) => !x.gap && x.actId === e.actId));
}

/** The same level in every scenario */
export function rowOf(entries: WallEntry[], key: string): WallEntry[] {
  const e = entries.find((x) => x.key === key);
  if (!e) return [];
  return byLevel(entries.filter((x) => !x.gap && x.level === e.level));
}

/**
 * The entry with its neighbours in its scenario: every entry at the nearest
 * level below and above (not its own level — that is `rowOf`'s business,
 * across scenarios)
 */
export function neighboursOf(entries: WallEntry[], key: string): WallEntry[] {
  const e = entries.find((x) => x.key === key);
  if (!e) return [];
  const own = entries.filter((x) => !x.gap && x.scenarioId === e.scenarioId);
  const below = Math.max(...own.filter((x) => x.level < e.level).map((x) => x.level));
  const above = Math.min(...own.filter((x) => x.level > e.level).map((x) => x.level));
  return byLevel([e, ...own.filter((x) => x.level === below || x.level === above)]);
}

const byLevel = (entries: WallEntry[]) =>
  [...entries].sort((x, y) => x.level - y.level || x.name.localeCompare(y.name));

/** Entries in a compare link, at most this many */
export const COMPARE_MAX = 8;

/** The compare stage's link: `?e=act:combo,act:combo` (a combo key holds `+`, kept readable) */
export function compareHref(keys: string[]): string {
  return `/atlas/intensity/compare?e=${keys.slice(0, COMPARE_MAX).map((k) => encodeURIComponent(k).replace(/%3A/g, ":").replace(/%2B/g, "+")).join(",")}`;
}

/** The keys a compare link names — distinct, well-formed, at most COMPARE_MAX */
export function parseCompareKeys(param: string | string[] | undefined): { actId: string; comboKey: string; key: string }[] {
  const raw = (Array.isArray(param) ? param.join(",") : (param ?? "")).split(",");
  const seen = new Set<string>();
  const out: { actId: string; comboKey: string; key: string }[] = [];
  for (const k of raw) {
    const i = k.indexOf(":");
    if (i <= 0) continue;
    const actId = k.slice(0, i);
    const comboKey = k
      .slice(i + 1)
      // A query string reads "+" as a space
      .split(/[+ ]/)
      .filter(Boolean)
      .sort()
      .join("+");
    const key = `${actId}:${comboKey}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ actId, comboKey, key });
    if (out.length === COMPARE_MAX) break;
  }
  return out;
}
