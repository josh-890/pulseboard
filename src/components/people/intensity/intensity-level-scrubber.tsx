"use client";

import { IntensityValue } from "@/components/intensity/intensity-value";
import { formatIntensity, intensityColor } from "@/lib/intensity";
import { cn } from "@/lib/utils";
import type { Band, Boundary } from "./act-sequence";

export type IntensityLevelScrubberProps = {
  bands: Band[];
  boundaries: Boundary[];
  max: number;
  /** The level of the band in view */
  active: number | null;
  onJump: (level: number) => void;
  variant: "rail" | "chips";
};

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const bandLabel = (b: Band) => `Level ${formatIntensity(b.level)}${b.title ? ` — ${b.title}` : ""}, ${plural(b.acts.length, "act")}`;

// Jumping between levels (2026-11-28), like a photo library's year scrubber:
// on a wide screen a rail beside the ladder — the scale 0 to Max as its heat
// ramp, a dot per level present (larger with more photos), the boundaries as
// ticks — on a phone a row of level chips. Both mark the band in view.
export function IntensityLevelScrubber({ bands, boundaries, max, active, onJump, variant }: IntensityLevelScrubberProps) {
  if (variant === "chips") {
    return (
      <nav aria-label="Levels" className="-mx-1 flex gap-1 overflow-x-auto px-1 py-1.5 [scrollbar-width:none]">
        {bands.map((b) => (
          <button
            key={b.level}
            type="button"
            onClick={() => onJump(b.level)}
            aria-label={bandLabel(b)}
            aria-current={active === b.level ? "true" : undefined}
            className={cn(
              "shrink-0 rounded-lg p-0.5 transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active === b.level ? "ring-2 ring-foreground/70" : "opacity-60 hover:opacity-100",
            )}
          >
            <IntensityValue value={b.level} max={max} className="text-xs" />
          </button>
        ))}
      </nav>
    );
  }

  const stops = Array.from({ length: 7 }, (_, i) => `${intensityColor(max - (max * i) / 6, max)} ${((i / 6) * 100).toFixed(0)}%`);
  const top = (v: number) => `${((1 - v / max) * 100).toFixed(2)}%`;
  const most = Math.max(1, ...bands.map((b) => b.photos));
  return (
    <nav aria-label="Levels" className="relative h-[min(70vh,34rem)] w-12">
      <span
        className="absolute bottom-0 left-1/2 top-0 w-1 -translate-x-1/2 rounded-full opacity-70"
        style={{ backgroundImage: `linear-gradient(to bottom, ${stops.join(", ")})` }}
        aria-hidden="true"
      />
      {boundaries.map((b) => (
        <span
          key={b.value}
          className="absolute left-1/2 h-px w-5 -translate-x-1/2 bg-foreground/60"
          style={{ top: top(b.value) }}
          title={`${b.title} · ${formatIntensity(b.value)}`}
          aria-hidden="true"
        />
      ))}
      {bands.map((b) => {
        const size = 10 + Math.round((b.photos / most) * 8);
        const on = active === b.level;
        return (
          <button
            key={b.level}
            type="button"
            onClick={() => onJump(b.level)}
            aria-label={bandLabel(b)}
            aria-current={on ? "true" : undefined}
            title={bandLabel(b)}
            className="group absolute left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center focus-visible:outline-none"
            style={{ top: top(b.level) }}
          >
            <span
              className={cn(
                "block rounded-full border-2 transition-transform duration-150 group-hover:scale-125 group-focus-visible:ring-2 group-focus-visible:ring-ring motion-reduce:transition-none",
                on ? "scale-125 border-foreground" : "border-background",
              )}
              style={{ width: size, height: size, backgroundColor: intensityColor(b.level, max) }}
            />
            <span
              className={cn(
                "pointer-events-none absolute right-full mr-1.5 text-[10px] font-semibold tabular-nums",
                on ? "text-foreground" : "text-muted-foreground opacity-0 group-hover:opacity-100",
              )}
            >
              {formatIntensity(b.level)}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
