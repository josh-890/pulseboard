"use client";

import type { ReactNode } from "react";
import { useOpenPhoto } from "@/components/atlas/calibration-photo-viewer";
import { cn } from "@/lib/utils";

export type BucketStatus = "new" | "levels" | "placed";
export type BucketFilter = "all" | "open" | "levels" | "placed";
export type BucketItem = { profileId: string; thumb: string | null; status: BucketStatus; value: number | null; short: string; categoryId?: string | null };

export type CalibrationBucketProps = {
  items: BucketItem[];
  activeId: string | null;
  filter: BucketFilter;
  onFilter: (f: BucketFilter) => void;
  onPick: (profileId: string) => void;
  /** a cell of the Wanted photos grid narrowing the strip, with its name */
  cell?: { label: string; onClear: () => void } | null;
  /** the example categories to narrow the strip by ("none" = photos without one) */
  categories?: { id: string; name: string }[];
  category?: string | null;
  onCategory?: (id: string | null) => void;
  /** further controls at the end of the toolbar (Manage …) */
  actions?: ReactNode;
};

const FILTERS: { id: BucketFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "open", label: "Open" },
  { id: "levels", label: "Levels only" },
  { id: "placed", label: "Placed" },
];
const MARK: Record<BucketStatus, { sign: string; label: string; tone: string }> = {
  new: { sign: "○", label: "new — no levels yet", tone: "bg-black/60 text-white" },
  levels: { sign: "◐", label: "levels set, not placed", tone: "bg-amber-500/90 text-black" },
  placed: { sign: "●", label: "placed", tone: "bg-emerald-500/90 text-black" },
};

export const matchesFilter = (s: BucketStatus, f: BucketFilter) => f === "all" || (f === "open" ? s !== "placed" : f === s);

// The bucket of round 4 (2026-12-21): every photo taken from "Kalibrierung", with its state — new, levels set, placed
// (with its value). A click makes it the photo on the card; the chips and a grid cell narrow the strip.
export function CalibrationBucket({ items, activeId, filter, onFilter, onPick, cell, categories = [], category = null, onCategory, actions }: CalibrationBucketProps) {
  const openPhoto = useOpenPhoto();
  const inCategory = (i: BucketItem) => !category || (category === "none" ? !i.categoryId : i.categoryId === category);
  const shown = items.filter((i) => matchesFilter(i.status, filter) && inCategory(i));
  const nameOf = (id?: string | null) => categories.find((c) => c.id === id)?.name;
  const rowLabel = [filter !== "all" ? FILTERS.find((f) => f.id === filter)?.label : null, category === "none" ? "Without category" : nameOf(category), cell?.label].filter(Boolean).join(" · ");
  const row = { ids: shown.map((i) => i.profileId), label: rowLabel };
  const count = (f: BucketFilter) => items.filter((i) => matchesFilter(i.status, f)).length;
  return (
    <section aria-label="Photos of the calibration" className="space-y-2" data-testid="calibration-bucket">
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Show" className="inline-flex rounded-lg border border-white/15 p-0.5">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={filter === f.id}
              onClick={() => onFilter(f.id)}
              data-testid={`calibration-bucket-filter-${f.id}`}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none",
                filter === f.id ? "bg-white/15 text-foreground" : "text-muted-foreground hover:bg-white/10 hover:text-foreground",
              )}
            >
              {f.label} <span className="tabular-nums opacity-70">{count(f.id)}</span>
            </button>
          ))}
        </div>
        {onCategory && categories.length > 0 && (
          <select value={category ?? ""} onChange={(e) => onCategory(e.target.value || null)} aria-label="Category" data-testid="calibration-bucket-category"
            className="bg-card rounded-md border border-white/15 px-1.5 py-1 text-xs focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
            <option value="">All categories</option>
            <option value="none">Without category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        {cell && (
          <button type="button" onClick={cell.onClear} data-testid="calibration-bucket-cell"
            className="rounded-full border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 text-xs transition-colors hover:bg-sky-500/25 focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:outline-none">
            {cell.label} <span aria-hidden="true">×</span><span className="sr-only">clear</span>
          </button>
        )}
        {actions && <span className="ml-auto">{actions}</span>}
      </div>
      {shown.length ? (
        <ul className="flex gap-2 overflow-x-auto pb-1" data-testid="calibration-bucket-strip">
          {shown.map((i) => (
            <li key={i.profileId} className="shrink-0">
              <button
                type="button"
                onClick={() => onPick(i.profileId)}
                onDoubleClick={() => openPhoto(i.profileId, row)}
                aria-current={i.profileId === activeId ? "true" : undefined}
                aria-label={`${MARK[i.status].label}${i.value != null ? ` at ${i.value.toFixed(1)}` : ""}${i.short ? ` · ${i.short}` : ""}${nameOf(i.categoryId) ? ` · ${nameOf(i.categoryId)}` : ""}`}
                title={[nameOf(i.categoryId), i.short || MARK[i.status].label].filter(Boolean).join(" · ")}
                data-testid="calibration-bucket-item"
                data-profile={i.profileId}
                data-status={i.status}
                className={cn(
                  "relative block h-20 w-16 overflow-hidden rounded-lg border transition-[transform,border-color] duration-150 hover:scale-105 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none motion-reduce:transition-none",
                  i.profileId === activeId ? "border-rose-400 ring-2 ring-rose-400/60" : "border-white/15",
                )}
              >
                {i.thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element -- local media, already sized variants
                  <img src={i.thumb} alt="" className="h-full w-full object-cover" />
                ) : <span className="bg-muted text-muted-foreground flex h-full w-full items-center justify-center text-[10px]">vignette</span>}
                <span className={cn("absolute bottom-0.5 left-0.5 rounded px-1 text-[10px] leading-tight tabular-nums", MARK[i.status].tone)}>
                  {MARK[i.status].sign}{i.value != null ? ` ${i.value.toFixed(1)}` : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-xs">No photos here.</p>
      )}
    </section>
  );
}
