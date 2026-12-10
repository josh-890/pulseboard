import { describeAct, fromRow } from "@/components/intensity/rating-card/rating-card-model";
import type { SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import type { PhotoActRow } from "@/lib/services/photo-act-service";

export type SphereActGroup = { key: string; label: string; value: number; mediaIds: string[]; photoless: number; /** the acts on those photos (2026-12-10: changed together) */ actIds: string[] };
export type SpherePeak = { value: number; label: string; mediaId: string | null };

/** Acts that count here: on a set only those on its photos, or on no photo (`inScope` decides by photo) */
export function actsInScope(acts: PhotoActRow[], inScope: (mediaId: string) => boolean): PhotoActRow[] {
  return acts.filter((a) => !a.mediaItemId || inScope(a.mediaItemId));
}

/** Her acts, the same act on several photos as one row (highest value first) */
export function groupForWoman(cat: SpheresCatalog, acts: PhotoActRow[], contributionId: string): SphereActGroup[] {
  const groups = new Map<string, SphereActGroup>();
  for (const a of acts) {
    const me = a.participants.find((p) => p.contributionId === contributionId);
    if (!me) continue;
    const label = describeAct(cat, fromRow(a));
    const value = me.value ?? 0;
    const key = `${label}|${value}`;
    const g = groups.get(key) ?? { key, label, value, mediaIds: [], photoless: 0, actIds: [] };
    if (a.mediaItemId) { g.mediaIds.push(a.mediaItemId); g.actIds.push(a.id); }
    else g.photoless++;
    groups.set(key, g);
  }
  return [...groups.values()].sort((x, y) => y.value - x.value || y.mediaIds.length - x.mediaIds.length);
}

/** Her peak here: the highest cached value, its act and photo */
export function peakForWoman(cat: SpheresCatalog, acts: PhotoActRow[], contributionId: string): SpherePeak | null {
  let best: SpherePeak | null = null;
  for (const a of acts) {
    const v = a.participants.find((p) => p.contributionId === contributionId)?.value;
    if (v == null || (best && v <= best.value)) continue;
    best = { value: v, label: describeAct(cat, fromRow(a)), mediaId: a.mediaItemId };
  }
  return best;
}
