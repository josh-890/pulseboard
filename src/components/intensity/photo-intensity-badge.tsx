"use client";

import { labelActlets } from "@/lib/intensity-participants";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatIntensity, formatPoints } from "@/lib/intensity";
import type { GalleryItem } from "@/lib/types";
import type { PhotoIntensity } from "./use-photo-intensity";
import { SphereBadge } from "./sphere-badge";

export type PhotoIntensityBadgeProps = {
  intensity: PhotoIntensity;
  item: GalleryItem;
  /** "md" on the photo in the viewer, "sm" on a tile */
  size?: "sm" | "md";
  /** A click opens the rating panel (the viewer, 2026-12-10) */
  onOpen?: () => void;
};

// A rated photo's level on its tile (2026-11-28): the highest act it is
// evidence for, as a pill in its heat colour; hover (or focus) names the acts —
// level, act, column and whose. A photo without acts shows nothing. The same
// pill sits on the photo in the viewer (switchable in the info panel).
export function PhotoIntensityBadge({ intensity, item, size = "sm", onOpen }: PhotoIntensityBadgeProps) {
  if (intensity.spheres) return <SphereBadge intensity={intensity} item={item} size={size} onOpen={onOpen} />;
  // Each act at the value its actlets on this photo lift it to (2026-11-29)
  const linked = intensity.linkedOn(item).sort((x, y) => y.value - x.value || x.act.name.localeCompare(y.act.name));
  if (linked.length === 0) return null;
  const top = linked[0]!.value;
  // … and the relation on it, named with its points (2026-12-03) — "Twin with Jana +1.5"
  const named = (l: (typeof linked)[number]) =>
    [
      l.act.name,
      ...labelActlets(l.actlets).map((x) => x.name),
      // … its presentation (2026-12-04), with the points where it adds any
      ...(l.shown.label ? [`${l.shown.label}${l.shown.points ? ` ${formatPoints(l.shown.points)}` : ""}`] : []),
      ...(l.relation ? [`${l.relation.label} ${formatPoints(l.relation.points)}`] : []),
    ].join(" · ");
  const label = `Intensity ${formatIntensity(top)} — ${linked.map((l) => `${named(l)} (${formatIntensity(l.value)}), ${l.lead.label}`).join("; ")}`;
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
            {linked.map((l) => (
              <li key={l.key} className="flex items-center gap-2">
                <IntensityValue value={l.value} max={intensity.catalog.max} className="text-[10px] leading-4" />
                <span className="min-w-0">
                  <span className="font-semibold">{named(l)}</span>
                  <span className="opacity-70">
                    {" "}
                    · {l.act.scenarioName} · {l.lead.label}
                  </span>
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
