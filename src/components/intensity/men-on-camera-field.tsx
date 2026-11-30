"use client";

import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export type MenOnCameraFieldProps = {
  /** As said — null: not said */
  value: number | null;
  /** Assumed while not said: one where an act with a man is ticked, else none */
  assumed?: number;
  onChange: (men: number | null) => void;
  /** The viewer is always dark */
  dark?: boolean;
};

// Men on camera in a session (2026-12-01): men are not recorded as people, so
// the session says how many there are — it suggests the column (Partner,
// Group) and whom a partner act is with (Woman / Man). + from “not said” counts
// on from what is assumed; − below 0 clears it again.
export function MenOnCameraField({ value, assumed = 0, onChange, dark }: MenOnCameraFieldProps) {
  const shown = value ?? assumed;
  const button = cn(
    "flex h-5 w-5 items-center justify-center rounded transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 disabled:opacity-30",
    dark ? "text-white/60 hover:bg-white/10 hover:text-white focus-visible:ring-white/60" : "text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring",
  );
  return (
    <div className={cn("inline-flex items-center gap-1.5 text-[11px]", dark ? "text-white/60" : "text-muted-foreground")} data-testid="men-on-camera">
      <span>Men on camera</span>
      <span className={cn("inline-flex items-center rounded-md p-0.5", dark ? "bg-white/10" : "bg-muted")}>
        <button type="button" className={button} onClick={() => onChange(value === null ? null : value === 0 ? null : value - 1)} disabled={value === null} aria-label="One man fewer">
          <Minus size={11} aria-hidden />
        </button>
        <span
          className={cn("min-w-5 text-center tabular-nums", value === null ? "italic opacity-60" : dark ? "text-white" : "text-foreground")}
          aria-label={value === null ? `Men on camera not said — counted as ${assumed}` : `${value} men on camera`}
          title={value === null ? `Not said — counted as ${assumed}${assumed ? " (an act with a man is ticked)" : ""}` : undefined}
        >
          {value === null ? `${shown}?` : value}
        </span>
        <button type="button" className={button} onClick={() => onChange((value ?? assumed) + 1)} aria-label="One man more">
          <Plus size={11} aria-hidden />
        </button>
      </span>
    </div>
  );
}
