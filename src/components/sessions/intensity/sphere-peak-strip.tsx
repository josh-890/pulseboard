"use client";

import { Crosshair } from "lucide-react";
import { IntensityValue } from "@/components/intensity/intensity-value";
import type { GalleryItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { actsInScope, peakForWoman } from "./sphere-acts-grouped";
import type { SessionSphereActs } from "./use-session-sphere-acts";

export type SpherePeakStripProps = {
  people: { id: string; name: string; icgId: string | null; personId?: string }[];
  data: SessionSphereActs | null;
  max: number;
  photoById: Map<string, GalleryItem> | null;
  onSelectPhoto: (id: string) => void;
  /** The gallery's focus (2026-12-15, as in the acts model): her photos with acts stand out, the others dim */
  focusPersonId?: string | null;
  onFocus?: (personId: string | null) => void;
};

const thumbOf = (it: GalleryItem) => it.urls.gallery_512 ?? it.urls.original;

// The spheres model (S5b): each woman's peak here from her photo acts — value, act, the photo it is on (a click selects
// it in the gallery). On a set only acts on its photos (or on no photo) count.
export function SpherePeakStrip({ people, data, max, photoById, onSelectPhoto, focusPersonId, onFocus }: SpherePeakStripProps) {
  const acts = data ? actsInScope(data.acts, (id) => !photoById || photoById.has(id)) : [];
  return (
    <ul className="space-y-1" aria-label="Peak per person" data-testid="peak-strip">
      {people.map((c) => {
        const peak = data ? peakForWoman(data.catalog, acts, c.id) : null;
        const photo = peak?.mediaId ? photoById?.get(peak.mediaId) : undefined;
        return (
          <li key={c.id} data-testid="peak-row" className="flex items-center gap-2 rounded-lg border border-white/10 px-1.5 py-1">
            <div className="min-w-0 flex-1 text-xs">
              <span className="font-medium">{c.name}</span> <span className="text-muted-foreground">({c.icgId})</span>
              <span className="block truncate text-[11px] text-muted-foreground">{peak ? peak.label : data ? "Not rated yet" : "Loading…"}</span>
            </div>
            <span aria-label={peak ? `peak ${peak.value}` : "no value"}>
              <IntensityValue value={peak?.value ?? null} max={max} />
            </span>
            {peak &&
              (photo ? (
                <button
                  type="button"
                  onClick={() => onSelectPhoto(photo.id)}
                  aria-label={`The peak photo of ${c.name} — select it in the gallery`}
                  title="Her peak photo — select it in the gallery"
                  className="h-9 w-9 shrink-0 overflow-hidden rounded border border-white/15 transition-colors duration-150 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- MinIO URL */}
                  <img src={thumbOf(photo)} alt="" className="h-full w-full object-cover" />
                </button>
              ) : (
                <span className={cn("w-9 shrink-0 text-center text-[9px] leading-tight text-amber-600 dark:text-amber-400")} title="Her peak act has no photo here">
                  no photo
                </span>
              ))}
            {onFocus && c.personId && (
              <button
                type="button"
                aria-pressed={focusPersonId === c.personId}
                onClick={() => onFocus(focusPersonId === c.personId ? null : c.personId!)}
                aria-label={`Focus the gallery on ${c.name}`}
                title="Focus: her photos with acts stand out, the others dim"
                className={cn("shrink-0 rounded p-1 transition-colors duration-150 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", focusPersonId === c.personId ? "text-primary" : "text-muted-foreground")}
              >
                <Crosshair size={13} aria-hidden />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
