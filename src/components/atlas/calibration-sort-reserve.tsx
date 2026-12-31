"use client";

import { useState, type DragEvent } from "react";
import { ChevronDown } from "lucide-react";
import { CalibrationSortThumb, acceptsSortDrag, draggedId } from "@/components/atlas/calibration-sort-thumb";
import type { Reserve } from "@/lib/scale-sort-reserve";
import { cn } from "@/lib/utils";

export type CalibrationSortReserveProps = {
  reserve: Reserve;
  thumbOf: (id: string) => string | null;
  /** this axis' level of a photo shown as a badge (with sorted photos shown) */
  badgeOf: (id: string) => string | null;
  /** this axis' level was set by a rule */
  ruleOf: (id: string) => boolean;
  /** a hint to check the photo, null = none */
  checkOf: (id: string) => string | null;
  selected: string | null;
  onSelect: (id: string) => void;
  onView: (id: string, ids: string[]) => void;
  collapsed: ReadonlySet<string>;
  onToggleGroup: (key: string) => void;
  includeSorted: boolean;
  onIncludeSorted: (on: boolean) => void;
  /** a photo dropped here loses this axis' level */
  onDropBack: (id: string) => void;
};

// The reserve of the sort workspace (2026-12-31): "begun, open here" first, then the untouched photos by woman · set,
// each group collapsible; photos already sorted here are hidden unless "also sorted" is on. Dropping a photo here takes
// its level on this axis away.
export function CalibrationSortReserve({ reserve, thumbOf, badgeOf, ruleOf, checkOf, selected, onSelect, onView, collapsed, onToggleGroup, includeSorted, onIncludeSorted, onDropBack }: CalibrationSortReserveProps) {
  const [over, setOver] = useState(false);
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const id = draggedId(e);
    if (id) onDropBack(id);
  };
  const grid = (ids: string[]) => (
    <div className="grid grid-cols-3 gap-1.5 md:grid-cols-2">
      {ids.map((id) => (
        <CalibrationSortThumb key={id} id={id} thumb={thumbOf(id)} selected={id === selected} badge={badgeOf(id)} rule={ruleOf(id)} check={checkOf(id)}
          onSelect={onSelect} onView={(x) => onView(x, ids)} />
      ))}
    </div>
  );
  return (
    <section aria-label="Reserve" data-testid="axis-sort-reserve"
      onDragOver={(e) => { if (acceptsSortDrag(e)) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDrop={onDrop}
      className={cn("flex min-h-0 flex-col rounded-xl border border-border bg-card/40 transition-colors motion-reduce:transition-none", over && "border-rose-400/60 bg-rose-500/10")}>
      <div className="flex items-center justify-between gap-2 border-b border-border px-2 py-1.5 text-xs">
        <span className="font-medium">Reserve <span className="text-muted-foreground tabular-nums">({reserve.begun.length + reserve.untouched})</span></span>
        <label className="text-muted-foreground flex cursor-pointer items-center gap-1">
          <input type="checkbox" checked={includeSorted} onChange={(e) => onIncludeSorted(e.target.checked)} data-testid="axis-sort-include-sorted" className="accent-rose-500" />
          also sorted
        </label>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
        {reserve.begun.length > 0 && (
          <div data-testid="axis-sort-begun">
            <h4 className="text-muted-foreground mb-1 text-[11px] font-medium tracking-wide uppercase">Begun, open here <span className="tabular-nums">({reserve.begun.length})</span></h4>
            {grid(reserve.begun)}
          </div>
        )}
        {reserve.groups.length > 0 && (
          <h4 className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">{includeSorted ? "By woman · set" : "Untouched"} <span className="tabular-nums">({reserve.groups.reduce((n, g) => n + g.ids.length, 0)})</span></h4>
        )}
        {reserve.groups.map((g) => {
          const shut = collapsed.has(g.key);
          return (
            <div key={g.key} data-testid="axis-sort-group">
              <button type="button" onClick={() => onToggleGroup(g.key)} aria-expanded={!shut}
                className="hover:bg-muted flex w-full items-center gap-1 rounded-md px-1 py-0.5 text-left text-xs transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
                <ChevronDown size={12} aria-hidden="true" className={cn("shrink-0 transition-transform duration-150 motion-reduce:transition-none", shut && "-rotate-90")} />
                <span className="min-w-0 flex-1 truncate" title={g.label}>{g.label}</span>
                <span className="text-muted-foreground tabular-nums">{g.ids.length}</span>
              </button>
              {!shut && <div className="mt-1">{grid(g.ids)}</div>}
            </div>
          );
        })}
        {reserve.begun.length === 0 && reserve.groups.length === 0 && (
          <p className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-3 text-center text-xs" data-testid="axis-sort-reserve-empty">Every photo is sorted on this axis.</p>
        )}
      </div>
    </section>
  );
}
