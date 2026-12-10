"use client";

import { useState } from "react";
import { Crown } from "lucide-react";
import type { GalleryItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PhotoIntensityBadge } from "./photo-intensity-badge";
import { useRating } from "./rating-context";
import type { PhotoIntensity } from "./use-photo-intensity";

/** Which photos the gallery shows while rating: all, only those with an act, only those without */
export type RatedFilter = "all" | "rated" | "unrated";

export const RATED_FILTERS: { value: RatedFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "rated", label: "Rated" },
  { value: "unrated", label: "Unrated" },
];

// Peak finding in the gallery (2026-12-02, grilling round 3 — U2): each
// person's peak tile wears a crown with her initial; a person in focus keeps
// her photos with acts bright and dims the rest; while the panel is open the
// grid can show only rated or only unrated photos; "Level" sorts rated first.
/** `onOpenRating` (2026-12-10): a click on a tile's value pill opens that photo in the viewer, its rating panel open */
export function useRatingAids(intensity: PhotoIntensity | null, opts: { onOpenRating?: (it: GalleryItem) => void } = {}) {
  const rating = useRating();
  const [filter, setFilter] = useState<RatedFilter>("all");
  const active = !!rating?.active;

  const tileBadge = intensity
    ? (it: GalleryItem) => {
        const crowns = rating?.peakTiles.get(it.id) ?? [];
        return (
          <span className="inline-flex items-center gap-1">
            <PhotoIntensityBadge intensity={intensity} item={it} onOpen={opts.onOpenRating ? () => opts.onOpenRating!(it) : undefined} />
            {crowns.map((lead) => (
              <span
                key={lead.contributionId}
                data-testid="peak-crown"
                title={`Peak of ${lead.label}`}
                aria-label={`Peak of ${lead.label}`}
                className={cn(
                  "inline-flex items-center gap-0.5 rounded-md bg-amber-400/90 px-1 text-[10px] font-semibold leading-4 text-amber-950 shadow",
                  rating?.focusPersonId && rating.focusPersonId !== lead.personId && "opacity-50",
                )}
              >
                <Crown size={10} aria-hidden />
                {lead.label.slice(0, 1)}
              </span>
            ))}
          </span>
        );
      }
    : undefined;

  /** A person in focus: her photos with acts stay bright */
  const focus = rating?.focusPersonId ?? null;
  const tileDim =
    intensity && focus
      ? (it: GalleryItem) => !(intensity.spheres ? intensity.sphereOn(it) : intensity.linkedOn(it)).some((l) => l.lead.personId === focus)
      : undefined;

  return { active, tileBadge, tileDim, filter: active ? filter : ("all" as RatedFilter), setFilter };
}

/** The highest act value on a photo — null when it shows none */
export function photoLevel(intensity: PhotoIntensity | null, it: GalleryItem): number | null {
  if (!intensity) return null;
  const linked = intensity.spheres ? intensity.sphereOn(it) : intensity.linkedOn(it);
  return linked.length ? Math.max(...linked.map((l) => l.value)) : null;
}

/** Only rated or only unrated photos */
export function filterRated<T extends GalleryItem>(items: T[], intensity: PhotoIntensity | null, filter: RatedFilter): T[] {
  if (filter === "all" || !intensity) return items;
  const rated = (it: T) => (intensity.spheres ? intensity.sphereOn(it) : intensity.linkedOn(it)).length > 0;
  return items.filter((it) => rated(it) === (filter === "rated"));
}

/** Rated photos highest first, the unrated after in their order */
export function sortByLevel<T extends GalleryItem>(items: T[], intensity: PhotoIntensity | null): T[] {
  return items
    .map((it, i) => ({ it, i, v: photoLevel(intensity, it) }))
    .sort((a, b) => (a.v === null ? (b.v === null ? a.i - b.i : 1) : b.v === null ? -1 : b.v - a.v || a.i - b.i))
    .map((x) => x.it);
}

export type RatedFilterControlProps = { value: RatedFilter; onChange: (v: RatedFilter) => void };

/** All · Rated · Unrated — a fixed segment, no layout shift */
export function RatedFilterControl({ value, onChange }: RatedFilterControlProps) {
  return (
    <div role="radiogroup" aria-label="Show photos" className="inline-flex overflow-hidden rounded-md border border-white/15 text-xs" data-testid="rated-filter">
      {RATED_FILTERS.map((f) => (
        <button
          key={f.value}
          type="button"
          role="radio"
          aria-checked={value === f.value}
          onClick={() => onChange(f.value)}
          className={cn(
            "px-2 py-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            value === f.value ? "bg-primary/20 text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
          )}
        >
          {f.label}
        </button>
      ))}
    </div>
  );
}
