"use client";

import { useOpenPhoto } from "@/components/atlas/calibration-photo-viewer";
import type { PlacementUnit } from "@/lib/scale-categories";
import { cn } from "@/lib/utils";

export type CalibrationLineupProps = {
  units: PlacementUnit[];
  thumbOf: (profileId: string) => string | null;
  nameOf: (unit: PlacementUnit) => string;
  left: string | null;
  right: string | null;
  onPick: (unitKey: string) => void;
};

// The line-up (2026-12-22, card sorting): every placed category in order of value, one photo each (its reference), the
// pair being compared marked L and R. Clicking a tile puts it in the pair in place of the one chosen longer ago.
export function CalibrationLineup({ units, thumbOf, nameOf, left, right, onPick }: CalibrationLineupProps) {
  const openPhoto = useOpenPhoto();
  return (
    <ol className="flex gap-1.5 overflow-x-auto pb-1" aria-label="Line-up — the categories by value" data-testid="calibration-lineup">
      {units.map((u) => {
        const side = u.key === left ? "L" : u.key === right ? "R" : null;
        const thumb = u.referenceId ? thumbOf(u.referenceId) : null;
        return (
          <li key={u.key} className="shrink-0">
            <button type="button" onClick={() => onPick(u.key)} onDoubleClick={() => { if (u.referenceId) openPhoto(u.referenceId, { ids: units.flatMap((x) => (x.referenceId ? [x.referenceId] : [])), label: "line-up" }); }} aria-pressed={side != null} data-testid="calibration-lineup-item" data-unit={u.key} data-side={side ?? undefined}
              title={`${nameOf(u)} · ${u.value!.toFixed(1)}`}
              className={cn("relative flex w-16 flex-col items-stretch gap-0.5 rounded-lg border p-1 text-left transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none",
                side ? "border-rose-400/70 bg-rose-500/10" : "border-border hover:bg-muted")}>
              <span className="block h-12 w-full overflow-hidden rounded bg-muted/50">
                {thumb
                  // eslint-disable-next-line @next/next/no-img-element -- local media thumbnails
                  ? <img src={thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
                  : <span className="text-muted-foreground block p-0.5 text-[9px] leading-tight">{nameOf(u)}</span>}
              </span>
              <span className="text-[11px] font-medium tabular-nums">{u.value!.toFixed(1)}</span>
              <span className={cn("truncate text-[10px]", u.categoryId ? "" : "text-muted-foreground italic")}>{nameOf(u)}</span>
              {side && <span className="absolute top-0.5 left-0.5 rounded bg-rose-500 px-1 text-[10px] leading-tight font-medium text-white">{side}</span>}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
