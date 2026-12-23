"use client";

import { DETAILS } from "@/lib/scale-coverage";
import { cn } from "@/lib/utils";

export type CalibrationDetailsPickerProps = {
  value: number | null;
  onChange: (details: number | null) => void;
};

// The photo's Details — the closeness of the lens, not an axis (the fit normalises it); a second click clears it. Since
// 2026-12-23 it sits under the axes on the card (axes, then Details, then the category).
export function CalibrationDetailsPicker({ value, onChange }: CalibrationDetailsPickerProps) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="text-muted-foreground" title="The closeness of the lens — not an axis; the fit normalises it">Details</span>
      <div role="radiogroup" aria-label="Details" className="inline-flex rounded-lg border border-white/15 p-0.5">
        {DETAILS.map((d, i) => (
          <button key={d} type="button" role="radio" aria-checked={value === i} onClick={() => onChange(value === i ? null : i)} data-testid={`calibration-details-${d}`}
            className={cn("rounded-md px-1.5 py-0.5 text-[11px] tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none",
              value === i ? "bg-white/15 text-foreground" : "text-muted-foreground hover:bg-white/10 hover:text-foreground")}>
            {d}
          </button>
        ))}
      </div>
    </div>
  );
}
