"use client";

import { ArrowDownWideNarrow, ArrowUpNarrowWide } from "lucide-react";
import type { LevelOrder } from "@/lib/intensity-atlas";
import { cn } from "@/lib/utils";

export type LevelOrderToggleProps = {
  order: LevelOrder;
  onChange: (order: LevelOrder) => void;
};

const SEGMENT =
  "flex items-center gap-1 px-2.5 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring";

/** Rising or falling levels — a fixed segment, so nothing shifts */
export function LevelOrderToggle({ order, onChange }: LevelOrderToggleProps) {
  return (
    <div
      className="bg-background/60 flex items-center overflow-hidden rounded-lg border border-white/15 text-xs"
      role="group"
      aria-label="Order by level"
    >
      {(["asc", "desc"] as const).map((o, i) => (
        <button
          key={o}
          type="button"
          aria-pressed={order === o}
          onClick={() => onChange(o)}
          title={o === "asc" ? "Lowest level first" : "Highest level first"}
          className={cn(
            SEGMENT,
            i > 0 && "border-l border-white/10",
            order === o
              ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
              : "text-muted-foreground hover:text-foreground hover:bg-white/10",
          )}
        >
          {o === "asc" ? (
            <ArrowUpNarrowWide size={13} aria-hidden="true" />
          ) : (
            <ArrowDownWideNarrow size={13} aria-hidden="true" />
          )}
          {o === "asc" ? "Rising" : "Falling"}
        </button>
      ))}
    </div>
  );
}
