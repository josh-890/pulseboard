// Scale calibration — the value belongs to the category (2026-12-21). Pure.
//
// A placement is a judgment about a category seen through one photo, its reference photo; a photo without a category is
// its own single category (valued by its own placement). Every photo of a category takes the category's value, moved
// by the difference of its Details from the reference photo's (start deltas until the fit measures them). Rules:
// - a category's value = its latest placement; when that placement's photo has left the category, the category is to
//   be placed again (the old value shown greyed) — the judgment went with the photo;
// - a photo's own placement (its latest, whatever category it valued then) stays as evidence beside the category value;
// - repeats (test-retest) never value a category.
// The fit takes one data point per placed unit (the reference photo's profile + value); the other photos check it.

import { DETAILS } from "@/lib/scale-coverage";
import type { ScaleRatingView } from "@/lib/scale-calibration";

/** the start deltas of the Details grades XXS … XXL on the photo value (until the fit measures them) */
export const DETAILS_DELTA = [-0.5, -0.3, 0, 0, 0.3, 0.6, 1.0] as const;
const delta = (d: number | null) => (d == null ? 0 : DETAILS_DELTA[d] ?? 0);
const round2 = (v: number) => Math.round(v * 100) / 100;

export type UnitPhoto = { profileId: string; categoryId: string | null; details: number | null };
/** a category, or a single photo without one ("p:<profileId>") */
export type PlacementUnit = {
  key: string;
  categoryId: string | null;
  members: string[];
  /** the current value and the placement it comes from (null = not placed, or to place again) */
  value: number | null;
  ratingId: string | null;
  referenceId: string | null;
  /** the latest placement when its photo has left the category — to place again */
  stale: { value: number; ratingId: string; referenceId: string } | null;
};
export type PhotoPlacement = {
  unitKey: string;
  /** the photo's value: the unit's, moved by its Details against the reference photo's (null = not placed) */
  value: number | null;
  /** the photo's own latest placement — evidence beside the category value */
  own: number | null;
  isReference: boolean;
};
export type PlacementState = { units: Map<string, PlacementUnit>; photos: Map<string, PhotoPlacement> };

export const unitKeyOf = (p: { profileId: string; categoryId: string | null }) => p.categoryId ?? `p:${p.profileId}`;

export function placementState(photos: UnitPhoto[], ratings: ScaleRatingView[]): PlacementState {
  const firsts = ratings.filter((r) => !r.repeatOfId);
  const photoBy = new Map(photos.map((p) => [p.profileId, p]));
  const own = new Map<string, ScaleRatingView>();
  for (const r of firsts) own.set(r.profileId, r);
  const latestFor = new Map<string, ScaleRatingView>();
  for (const r of firsts) if (r.categoryId) latestFor.set(r.categoryId, r);

  const units = new Map<string, PlacementUnit>();
  for (const p of photos) {
    const key = unitKeyOf(p);
    const u = units.get(key);
    if (u) { u.members.push(p.profileId); continue; }
    units.set(key, { key, categoryId: p.categoryId, members: [p.profileId], value: null, ratingId: null, referenceId: null, stale: null });
  }
  for (const u of units.values()) {
    const r = u.categoryId ? latestFor.get(u.categoryId) : own.get(u.members[0]!);
    if (!r) continue;
    if (!u.categoryId || photoBy.get(r.profileId)?.categoryId === u.categoryId) Object.assign(u, { value: r.value, ratingId: r.id, referenceId: r.profileId });
    else u.stale = { value: r.value, ratingId: r.id, referenceId: r.profileId };
  }
  const out = new Map<string, PhotoPlacement>();
  for (const p of photos) {
    const u = units.get(unitKeyOf(p))!;
    const ref = u.referenceId ? photoBy.get(u.referenceId) : undefined;
    const value = u.value == null ? null : round2(Math.max(0, Math.min(10, u.value + delta(p.details) - delta(ref?.details ?? null))));
    out.set(p.profileId, { unitKey: u.key, value, own: own.get(p.profileId)?.value ?? null, isReference: u.referenceId === p.profileId });
  }
  return { units, photos: out };
}

/** round 4's view of the state: the photos with a value, one current placement per placed unit */
export function round4State(state: PlacementState, ratings: ScaleRatingView[]) {
  const byId = new Map(ratings.map((r) => [r.id, r]));
  return {
    placed: new Set([...state.photos].flatMap(([id, p]) => (p.value != null ? [id] : []))),
    units: [...state.units.values()].flatMap((u) => (u.ratingId && byId.has(u.ratingId) ? [byId.get(u.ratingId)!] : [])),
  };
}

/** the fit's data points: one per placed unit — the reference photo with the unit's value */
export function fitPoints(state: PlacementState): { profileId: string; value: number; ratingId: string }[] {
  return [...state.units.values()].flatMap((u) => (u.value != null && u.referenceId && u.ratingId ? [{ profileId: u.referenceId, value: u.value, ratingId: u.ratingId }] : []));
}

/** Joining category X: when X has no valid value and the photo has its own placement, that value becomes X's (written
 * as X's first placement through this photo) — null when nothing is to be written */
export function adoptOnJoin(photos: UnitPhoto[], ratings: ScaleRatingView[], profileId: string, categoryId: string): number | null {
  const next = photos.map((p) => (p.profileId === profileId ? { ...p, categoryId } : p));
  const s = placementState(next, ratings);
  if (s.units.get(categoryId)?.value != null) return null;
  return s.photos.get(profileId)?.own ?? null;
}

// ── the ladder: every unit with its photos, sorted by value, the boundaries between ──

export type LadderPhoto = UnitPhoto & { levels: Record<string, number>; short: string };
export type LadderRow = {
  unit: PlacementUnit;
  /** the photos' own placements (evidence): range, when two or more */
  evidence: { min: number; max: number } | null;
  /** the axes whose level is not the same on every photo of the unit */
  differ: string[];
  /** "M–XL" when the photos' Details differ, else null */
  detailsSpread: string | null;
};

export function ladderRows(state: PlacementState, photos: LadderPhoto[]): { placed: LadderRow[]; again: LadderRow[]; open: LadderRow[] } {
  const by = new Map(photos.map((p) => [p.profileId, p]));
  const rows = [...state.units.values()].map((unit): LadderRow => {
    const ps = unit.members.map((id) => by.get(id)!).filter(Boolean);
    const owns = unit.members.flatMap((id) => { const o = state.photos.get(id)?.own; return o != null ? [o] : []; });
    const keys = [...new Set(ps.flatMap((p) => Object.keys(p.levels)))].sort();
    const differ = ps.length > 1 ? keys.filter((k) => new Set(ps.map((p) => p.levels[k] ?? 0)).size > 1) : [];
    const ds = ps.flatMap((p) => (p.details != null ? [p.details] : []));
    const detailsSpread = ds.length > 1 && Math.min(...ds) !== Math.max(...ds) ? `${DETAILS[Math.min(...ds)]}–${DETAILS[Math.max(...ds)]}` : null;
    return { unit, evidence: unit.categoryId && owns.length > 1 ? { min: Math.min(...owns), max: Math.max(...owns) } : null, differ, detailsSpread };
  });
  const byValue = (a: LadderRow, b: LadderRow) => (a.unit.value ?? a.unit.stale?.value ?? 0) - (b.unit.value ?? b.unit.stale?.value ?? 0) || a.unit.key.localeCompare(b.unit.key);
  return {
    placed: rows.filter((r) => r.unit.value != null).sort(byValue),
    again: rows.filter((r) => r.unit.value == null && r.unit.stale).sort(byValue),
    open: rows.filter((r) => r.unit.value == null && !r.unit.stale).sort((a, b) => Number(!a.unit.categoryId) - Number(!b.unit.categoryId) || a.unit.key.localeCompare(b.unit.key)),
  };
}

// ── compare (2026-12-22): photo against photo, inside a category and between two ──

export type AxisChange = "up" | "down" | "same" | "other";
export type AxisDiff = { key: string; from: number; to: number; change: AxisChange };

/** The axes of two photos side by side, in the given order: only the axes set on either photo (every axis with `all`);
 * "other" = a nominal axis whose category differs (no up or down) */
export function axisDiff(a: Record<string, number>, b: Record<string, number>, keys: string[], nominal: ReadonlySet<string> = new Set(), all = false): AxisDiff[] {
  return keys.flatMap((key) => {
    const from = a[key] ?? 0;
    const to = b[key] ?? 0;
    if (!from && !to && !all) return [];
    const change: AxisChange = from === to ? "same" : nominal.has(key) ? "other" : to > from ? "up" : "down";
    return [{ key, from, to, change }];
  });
}

/** Per axis the lowest and highest level among the photos (missing = 0) */
export function axisRanges(members: string[], levelsOf: (id: string) => Record<string, number>, keys: string[]): Record<string, { min: number; max: number }> {
  return Object.fromEntries(keys.map((k) => {
    const vs = members.map((id) => levelsOf(id)[k] ?? 0);
    return [k, { min: vs.length ? Math.min(...vs) : 0, max: vs.length ? Math.max(...vs) : 0 }];
  }));
}

/** How well a photo's levels fit a category (2026-12-23, the card's category strip): per axis 0 when the photo's level lies
 * within the range of the category's photos, else the steps to the nearer end; a nominal axis 1 when no photo of the
 * category has the same. null = the category has no photo to compare with. */
export function categoryFit(levels: Record<string, number>, members: Record<string, number>[], keys: string[], nominal: ReadonlySet<string> = new Set()): { distance: number; differs: string[] } | null {
  if (!members.length) return null;
  let distance = 0;
  const differs: string[] = [];
  for (const k of keys) {
    const x = levels[k] ?? 0;
    const vs = members.map((m) => m[k] ?? 0);
    const d = nominal.has(k) ? (vs.includes(x) ? 0 : 1) : x < Math.min(...vs) ? Math.min(...vs) - x : x > Math.max(...vs) ? x - Math.max(...vs) : 0;
    if (d > 0) { distance += d; differs.push(k); }
  }
  return { distance, differs };
}

/** The placement that sets a placed unit to `value` (through its reference photo, clamped to 0 … 10, 0.1 steps) */
export function valuePlacement(u: PlacementUnit, value: number): { profileId: string; value: number } | null {
  if (!u.referenceId || !Number.isFinite(value)) return null;
  const v = Math.round(Math.max(0, Math.min(10, value)) * 10) / 10;
  return v === u.value ? null : { profileId: u.referenceId, value: v };
}

/** The placed units by value, low to high (the line-up) */
export function lineup(state: PlacementState): PlacementUnit[] {
  return [...state.units.values()].filter((u) => u.value != null).sort((a, b) => a.value! - b.value! || a.key.localeCompare(b.key));
}

/** A unit's photos with its reference photo first */
export function membersByReference(unit: PlacementUnit): string[] {
  return unit.referenceId ? [unit.referenceId, ...unit.members.filter((id) => id !== unit.referenceId)] : [...unit.members];
}

/** The placements that swap the values of two placed units — each through its own reference photo */
export function swapPlacements(a: PlacementUnit, b: PlacementUnit): { profileId: string; value: number }[] {
  if (a.value == null || b.value == null || !a.referenceId || !b.referenceId) return [];
  return [{ profileId: a.referenceId, value: b.value }, { profileId: b.referenceId, value: a.value }];
}

/** The placement that moves a placed unit by `by` (through its reference photo, clamped to 0 … 10, 0.1 steps) */
export function nudgePlacement(u: PlacementUnit, by: number): { profileId: string; value: number } | null {
  if (u.value == null || !u.referenceId) return null;
  const value = Math.round(Math.max(0, Math.min(10, u.value + by)) * 10) / 10;
  return value === u.value ? null : { profileId: u.referenceId, value };
}

/** Merging category `from` into `to` (2026-12-22): the target keeps its value; an unplaced target takes the source's —
 * written as the target's placement through the source's reference photo (which joins it). null = nothing to write */
export function mergeAdopt(state: PlacementState, from: string, to: string): { profileId: string; value: number } | null {
  const target = state.units.get(to);
  if (target?.value != null) return null;
  const source = state.units.get(from);
  return source?.value != null && source.referenceId ? { profileId: source.referenceId, value: source.value } : null;
}

// ── removing photos from the calibration (2026-12-23) ──

export type RemovalPhoto = UnitPhoto & { levels: Record<string, number>; note: string | null };
export type RemovalKind = "untouched" | "worked" | "protected";
export type RemovalCheck = { profileId: string; kind: RemovalKind; losses: string[]; reason: string | null };

/** What removing a photo from the calibration costs: untouched (nothing hangs on it) · worked (levels, note, Details,
 * a category, its own placements or an anchor example would go — needs a confirmation) · protected (the reference
 * photo of a placed category: its value hangs on this photo's placement — move the reference first) */
export function removalChecks(
  photos: RemovalPhoto[], ratings: ScaleRatingView[], examples: { profileId: string; attributeKey: string; ordinal: number; anchor: string }[],
  ids: string[], names: { category: (id: string) => string; anchor: (attributeKey: string, anchor: string) => string },
): RemovalCheck[] {
  const state = placementState(photos, ratings);
  const by = new Map(photos.map((p) => [p.profileId, p]));
  return ids.flatMap((id): RemovalCheck[] => {
    const p = by.get(id);
    if (!p) return [];
    const unit = state.units.get(unitKeyOf(p));
    if (p.categoryId && unit?.referenceId === id && unit.value != null)
      return [{ profileId: id, kind: "protected" as const, losses: [], reason: `the reference photo of “${names.category(p.categoryId)}” (${unit.value.toFixed(1)}) — make another photo its reference first` }];
    const losses: string[] = [];
    const set = Object.entries(p.levels).filter(([, o]) => o > 0).map(([k, o]) => `${k} ${o}`);
    if (set.length) losses.push(`levels ${set.join(" · ")}`);
    if (p.details != null) losses.push(`Details ${DETAILS[p.details] ?? p.details}`);
    if (p.note?.trim()) losses.push("its note");
    if (p.categoryId) losses.push(`leaves “${names.category(p.categoryId)}” (its value stays)`);
    const own = ratings.filter((r) => r.profileId === id && !r.repeatOfId);
    if (own.length) losses.push(`its own value ${own[own.length - 1]!.value.toFixed(1)}${own.length > 1 ? ` (${own.length} placements)` : ""}`);
    for (const u of state.units.values()) if (u.stale?.referenceId === id && u.categoryId) losses.push(`the earlier value ${u.stale.value.toFixed(1)} of “${names.category(u.categoryId)}”`);
    for (const e of examples.filter((x) => x.profileId === id)) losses.push(`example ${e.attributeKey} ${e.ordinal} · ${names.anchor(e.attributeKey, e.anchor)}`);
    return [{ profileId: id, kind: losses.length ? ("worked" as const) : ("untouched" as const), losses, reason: null }];
  });
}
