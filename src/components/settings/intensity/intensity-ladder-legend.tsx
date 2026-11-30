"use client";

import { ladderColor } from "@/lib/intensity-ladders";
import type { IntensityCatalog } from "@/lib/services/intensity-catalog-service";
import { cn } from "@/lib/utils";

export type IntensityLadderLegendProps = {
  ladders: IntensityCatalog["ladders"];
  /** The ladder lit up — the board dims the others; "" = none */
  active: string;
  onActive: (id: string) => void;
};

// The board's legend (2026-12-01): a chip per ladder in its colour; a click
// lights its acts up across the columns and dims the rest, a second click (or
// "All") lets them all show again. The board stays as it is — drag, open, edit.
export function IntensityLadderLegend({ ladders, active, onActive }: IntensityLadderLegendProps) {
  if (ladders.length === 0) return null;
  return (
    <div role="group" aria-label="Light up a ladder" className="flex flex-wrap items-center gap-1.5" data-testid="intensity-ladder-legend">
      {ladders.map((l) => (
        <button
          key={l.id}
          type="button"
          aria-pressed={active === l.id}
          onClick={() => onActive(active === l.id ? "" : l.id)}
          className={cn(
            "rounded-full border px-2.5 py-0.5 text-xs font-medium transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            ladderColor(l.color).card,
            active && active !== l.id && "opacity-40 hover:opacity-80",
            active === l.id && "ring-foreground/60 ring-2",
          )}
        >
          {l.name}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onActive("")}
        disabled={!active}
        className="text-muted-foreground hover:text-foreground rounded-full border border-white/15 px-2.5 py-0.5 text-xs disabled:opacity-40"
      >
        All
      </button>
    </div>
  );
}
