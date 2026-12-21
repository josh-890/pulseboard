// Scale calibration — the cross-check of the example categories (2026-12-21). Pure: per category its photos, the
// spread of their current placements, which axes and Details differ inside it; sorted by the median.

import { DETAILS } from "@/lib/scale-coverage";

export type CategoryPhoto = {
  profileId: string;
  categoryId: string | null;
  /** the current placement (latest first placement), null = not placed */
  value: number | null;
  levels: Record<string, number>;
  details: number | null;
  short: string;
};
export type CategoryStats = {
  id: string;
  name: string;
  boundaryId: string | null;
  n: number;
  placed: number;
  median: number | null;
  min: number | null;
  max: number | null;
  /** the axes whose level is not the same on every photo of the category */
  differ: string[];
  /** "M–XL" when the photos' Details differ, else null */
  detailsSpread: string | null;
  photos: CategoryPhoto[];
};

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** the categories with at least one photo, sorted by median (unplaced last, then by name) */
export function categoryStats(categories: { id: string; name: string; boundaryId: string | null }[], photos: CategoryPhoto[]): CategoryStats[] {
  return categories.flatMap((c) => {
    const ps = photos.filter((p) => p.categoryId === c.id);
    if (!ps.length) return [];
    const vs = ps.flatMap((p) => (p.value != null ? [p.value] : []));
    const keys = [...new Set(ps.flatMap((p) => Object.keys(p.levels)))].sort();
    const differ = ps.length > 1 ? keys.filter((k) => new Set(ps.map((p) => p.levels[k] ?? 0)).size > 1) : [];
    const ds = ps.flatMap((p) => (p.details != null ? [p.details] : []));
    const detailsSpread = ds.length > 1 && Math.min(...ds) !== Math.max(...ds) ? `${DETAILS[Math.min(...ds)]}–${DETAILS[Math.max(...ds)]}` : null;
    return [{
      id: c.id, name: c.name, boundaryId: c.boundaryId, n: ps.length, placed: vs.length,
      median: vs.length ? Math.round(median(vs) * 100) / 100 : null,
      min: vs.length ? Math.min(...vs) : null,
      max: vs.length ? Math.max(...vs) : null,
      differ, detailsSpread, photos: ps,
    }];
  }).sort((a, b) => (a.median ?? Infinity) - (b.median ?? Infinity) || a.name.localeCompare(b.name));
}
