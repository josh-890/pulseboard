"use client";

import { DETAILS } from "@/lib/scale-coverage";
import { categoryStats, type CategoryPhoto } from "@/lib/scale-categories";
import { cn } from "@/lib/utils";

export type CalibrationCategoriesProps = {
  categories: { id: string; name: string; boundaryId: string | null }[];
  photos: CategoryPhoto[];
  /** the ruler's landmarks (boundaries at their fitted value) */
  landmarks: { label: string; value: number }[];
  /** live boundary id → its label in this version */
  boundaries: { id: string; label: string }[];
  onPick: (profileId: string) => void;
  onLink: (categoryId: string, boundaryId: string | null) => void;
};

const pct = (v: number) => `${Math.max(0, Math.min(100, v * 10))}%`;

// The cross-check of the example categories (2026-12-21): per category its placed photos on a 0–10 track with the
// boundaries — (a) do the photos of one category lie together (spread, and which axes / Details differ inside it), (b) do
// the categories keep their order among each other and against the boundaries; a category linked to a boundary shows
// that boundary's position as a diamond. Raw values — the zoom-normalised ones come with the fit.
export function CalibrationCategories({ categories, photos, landmarks, boundaries, onPick, onLink }: CalibrationCategoriesProps) {
  const stats = categoryStats(categories, photos);
  if (!stats.length) {
    return <p className="text-muted-foreground text-sm" data-testid="calibration-categories-empty">No category yet — give a photo a category on its card (“a perfect example for …”).</p>;
  }
  const landmarkOf = (boundaryId: string | null) => {
    const label = boundaries.find((b) => b.id === boundaryId)?.label;
    return label ? landmarks.find((l) => l.label === label) ?? null : null;
  };
  return (
    <section aria-label="Categories" className="space-y-2" data-testid="calibration-categories">
      <p className="text-muted-foreground text-xs">Sorted by the median of their placed photos. Dots: photos (click opens one) · ◆ the boundary the category exemplifies · faint ticks: all boundaries. Raw values — normalised for Details after the fit.</p>
      <ul className="space-y-2">
        {stats.map((s) => {
          const own = landmarkOf(s.boundaryId);
          const off = own && s.median != null ? s.median - own.value : null;
          return (
            <li key={s.id} className="rounded-xl border border-white/15 p-2.5" data-testid="calibration-category-row">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">{s.name} <span className="text-muted-foreground text-xs tabular-nums">· {s.placed}/{s.n} placed</span></span>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {s.median != null ? <>median {s.median.toFixed(1)} · {s.min!.toFixed(1)}–{s.max!.toFixed(1)} · spread <span className={cn(s.max! - s.min! > 1.5 && "text-amber-300")}>{(s.max! - s.min!).toFixed(1)}</span></> : "not placed yet"}
                  {off != null && <> · <span className={cn(Math.abs(off) > 1 && "text-amber-300")}>{off >= 0 ? "+" : ""}{off.toFixed(1)} vs {own!.label}</span></>}
                </span>
              </div>
              <div className="relative mt-2 h-6 rounded bg-white/5" aria-hidden="true">
                {landmarks.map((l) => <span key={l.label} title={l.label} className="absolute top-0 h-full w-px bg-white/15" style={{ left: pct(l.value) }} />)}
                {own && <span className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-sky-400" style={{ left: pct(own.value) }} />}
              </div>
              <div className="relative -mt-6 h-6">
                {s.photos.filter((p) => p.value != null).map((p) => (
                  <button key={p.profileId} type="button" onClick={() => onPick(p.profileId)}
                    aria-label={`Open the photo at ${p.value!.toFixed(1)}${p.details != null ? `, Details ${DETAILS[p.details]}` : ""}`}
                    title={`${p.value!.toFixed(1)} · ${p.short}${p.details != null ? ` · ${DETAILS[p.details]}` : ""}`}
                    className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/40 bg-rose-400 transition-transform hover:scale-150 focus-visible:ring-2 focus-visible:ring-rose-300 focus-visible:outline-none motion-reduce:transition-none"
                    style={{ left: pct(p.value!) }} />
                ))}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">
                  {s.differ.length ? <>differ inside: <span className="text-foreground font-mono">{s.differ.join(" ")}</span></> : s.n > 1 ? "same levels" : ""}
                  {s.detailsSpread && <> · Details {s.detailsSpread}</>}
                </span>
                <label className="text-muted-foreground flex items-center gap-1.5">
                  exemplifies
                  <select value={s.boundaryId ?? ""} onChange={(e) => onLink(s.id, e.target.value || null)} aria-label={`Boundary ${s.name} exemplifies`}
                    className="bg-card rounded-md border border-white/20 px-1.5 py-0.5 text-xs focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
                    <option value="">no boundary</option>
                    {boundaries.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
                  </select>
                </label>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
