"use client";

import { IntensityValue } from "@/components/intensity/intensity-value";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatIntensity } from "@/lib/intensity";
import type { GalleryItem } from "@/lib/types";
import type { PhotoIntensity } from "./use-photo-intensity";

export type SphereBadgeProps = {
  intensity: PhotoIntensity;
  item: GalleryItem;
  size?: "sm" | "md";
  /** A click opens the rating (the viewer) */
  onOpen?: () => void;
};

// A rated photo's value in the spheres model (S5b): the highest of its photo acts as a pill in its heat colour; hover
// names each act with whose it is and her value. A photo without photo acts shows nothing.
export function SphereBadge({ intensity, item, size = "sm", onOpen }: SphereBadgeProps) {
  const acts = intensity.sphereOn(item).sort((x, y) => y.value - x.value);
  if (acts.length === 0) return null;
  const top = acts[0]!.value;
  const label = `Intensity ${formatIntensity(top)} — ${acts.map((a) => `${a.act} (${formatIntensity(a.value)}), ${a.lead.label}`).join("; ")}`;
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          {onOpen ? (
            // in the viewer the pill opens the rating panel on this photo's rating (2026-12-10)
            <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(); }} onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} aria-label={`${label} — open the rating`} data-testid="photo-intensity"
              className="inline-flex cursor-pointer rounded-md shadow transition-transform duration-150 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70">
              <IntensityValue value={top} max={intensity.catalog.max} className={size === "md" ? "px-0.5 py-0.5 text-sm" : "text-[11px] leading-4"} />
            </button>
          ) : (
            <span tabIndex={0} aria-label={label} data-testid="photo-intensity" className="inline-flex rounded-md shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70">
              <IntensityValue value={top} max={intensity.catalog.max} className={size === "md" ? "px-0.5 py-0.5 text-sm" : "text-[11px] leading-4"} />
            </span>
          )}
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs text-xs">
          <ul className="space-y-1 py-0.5">
            {acts.map((a, i) => (
              <li key={i} className="flex items-center gap-2">
                <IntensityValue value={a.value} max={intensity.catalog.max} className="text-[10px] leading-4" />
                <span className="min-w-0">
                  <span className="font-semibold">{a.act}</span>
                  <span className="opacity-70"> · {a.lead.label}</span>
                </span>
              </li>
            ))}
          </ul>
          {onOpen && <p className="mt-1 opacity-70">Click: open the rating (A)</p>}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
