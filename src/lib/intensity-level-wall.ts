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
  actlets: { id: string; name: string; points: number }[];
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
