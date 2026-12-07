"use client";

import { formatPoints } from "@/lib/intensity";
import { cn } from "@/lib/utils";

export type IntensityTraitDraft = { extraId: string; reason: string };

export type IntensityTraitsFieldsProps = {
  /** The extras a person can carry as a trait */
  options: { id: string; name: string; points: number }[];
  value: IntensityTraitDraft[];
  onChange: (next: IntensityTraitDraft[]) => void;
  className?: string;
};

// Intensity traits of the person (ADR-0036 round 6, S7 — grilled 2026-12-06): an extra that stands for her in every
// session (a cultural taboo raises every hurdle of hers), each with the reason she carries it. Saved with the sheet;
// a session can still switch one off in its panel.
export function IntensityTraitsFields({ options, value, onChange, className }: IntensityTraitsFieldsProps) {
  if (!options.length) return null;
  const toggle = (id: string) =>
    onChange(value.some((t) => t.extraId === id) ? value.filter((t) => t.extraId !== id) : [...value, { extraId: id, reason: "" }]);
  return (
    <div className={cn("space-y-2", className)} data-testid="intensity-traits-fields">
      <div>
        <span className="text-sm font-medium">Intensity traits</span>
        <p className="text-xs text-muted-foreground">Lift every session of hers — say why she carries each.</p>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Intensity traits">
        {options.map((o) => {
          const on = value.some((t) => t.extraId === o.id);
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(o.id)}
              className={cn(
                "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                on ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {o.name} <span className="tabular-nums opacity-75">{formatPoints(o.points)}</span>
            </button>
          );
        })}
      </div>
      {value.map((t) => {
        const o = options.find((x) => x.id === t.extraId);
        if (!o) return null;
        return (
          <label key={t.extraId} className="grid gap-1 text-xs sm:grid-cols-[8rem_1fr] sm:items-center">
            <span className="text-muted-foreground">Why {o.name}?</span>
            <input
              value={t.reason}
              onChange={(e) => onChange(value.map((x) => (x.extraId === t.extraId ? { ...x, reason: e.target.value } : x)))}
              placeholder="e.g. raised in a conservative family"
              aria-label={`Reason for ${o.name}`}
              className="h-8 rounded-md border bg-background px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </label>
        );
      })}
    </div>
  );
}
