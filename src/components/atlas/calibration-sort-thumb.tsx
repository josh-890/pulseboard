"use client";

import type { DragEvent } from "react";
import { cn } from "@/lib/utils";

export const SORT_DRAG = "application/x-pulseboard-calibration-photo";

/** reads a dragged calibration photo's id, null when the drag is something else */
export function draggedId(e: DragEvent): string | null {
  return e.dataTransfer.getData(SORT_DRAG) || e.dataTransfer.getData("text/plain") || null;
}

export function acceptsSortDrag(e: DragEvent): boolean {
  return e.dataTransfer.types.includes(SORT_DRAG) || e.dataTransfer.types.includes("text/plain");
}

export type CalibrationSortThumbProps = {
  id: string;
  thumb: string | null;
  selected: boolean;
  /** set by a rule on this axis — dashed sky frame */
  rule?: boolean;
  /** a small level badge (the reserve with sorted photos shown) */
  badge?: string | null;
  /** a hint to check this photo (Z with an act at an opening, 2026-12-31) — amber "Z?" corner */
  check?: string | null;
  /** tailwind height class of the box; the photo keeps its aspect (never cropped) */
  height?: string;
  onSelect: (id: string) => void;
  onView?: (id: string) => void;
  testid?: string;
};

// One photo of the sort workspace (2026-12-31): uncropped in its box (object-contain — the region must not fall out of a
// square crop), draggable into a bucket, click chooses, double-click views full screen.
export function CalibrationSortThumb({ id, thumb, selected, rule, badge, check, height = "h-24", onSelect, onView, testid }: CalibrationSortThumbProps) {
  return (
    <div role="button" tabIndex={0} draggable aria-pressed={selected} data-testid={testid ?? `axis-sort-photo-${id}`} data-rule={rule ? "1" : undefined}
      aria-label={rule ? "Photo — level set by a rule" : "Photo"}
      title={rule ? "Set by a rule — put it into a bucket to set it yourself" : "Click to choose · double-click to view · drag into a bucket"}
      onDragStart={(e) => { e.dataTransfer.setData(SORT_DRAG, id); e.dataTransfer.setData("text/plain", id); e.dataTransfer.effectAllowed = "move"; }}
      onClick={() => onSelect(id)} onDoubleClick={() => onView?.(id)}
      onKeyDown={(e) => { if (e.key === " ") { e.preventDefault(); onSelect(id); } }}
      className={cn("relative flex shrink-0 cursor-grab items-center justify-center overflow-hidden rounded-md border-2 bg-black/20 transition-[box-shadow,opacity] duration-150 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none motion-reduce:transition-none",
        height, rule ? "border-dashed border-sky-400 opacity-75" : "border-transparent", selected && "ring-2 ring-rose-400 ring-offset-1 ring-offset-transparent")}>
      {thumb
        // eslint-disable-next-line @next/next/no-img-element -- local media, already sized variants
        ? <img src={thumb} alt="" loading="lazy" draggable={false} className="h-full w-full object-contain" />
        : <span className="bg-muted block h-full w-full" />}
      {rule && <span className="absolute right-0 bottom-0 rounded-tl bg-sky-500/90 px-1 text-[9px] leading-tight font-medium text-white">rule</span>}
      {check && <span className="absolute top-0 right-0 rounded-bl bg-amber-500/90 px-1 text-[9px] leading-tight font-semibold text-white" title={check} data-testid="axis-sort-address-check">Z?</span>}
      {badge && <span className="absolute top-0 left-0 rounded-br bg-black/70 px-1 font-mono text-[10px] leading-tight text-white">{badge}</span>}
    </div>
  );
}
