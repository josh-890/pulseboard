"use client";

import { Gauge } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { PhotoIntensity } from "@/components/intensity/use-photo-intensity";
import type { GalleryItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { shortcutLabel } from "./lightbox-shortcuts";

export type LightboxActPillProps = {
  intensity: PhotoIntensity;
  item: GalleryItem;
  /** The rating panel docked beside the photo is open */
  open: boolean;
  onToggle: () => void;
};

// Acts in the viewer (ADR-0036; 2026-11-28): the count of acts this photo is
// evidence for; it opens and closes (A) the rating panel docked beside the
// photo, where an act picked is ticked for the chosen people and the photo
// linked, in one step.
export function LightboxActPill({
  intensity,
  item,
  open,
  onToggle,
}: LightboxActPillProps) {
  // The spheres model (S5b): the photo acts on it
  const linked = intensity.spheres
    ? intensity.sphereOn(item).map((x) => ({ name: x.act, who: x.lead.label }))
    : intensity.linkedOn(item).map((l) => ({ name: l.act.name, who: l.lead.label }));
  const names = linked.map((l) => `${l.name} — ${l.who}`);
  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={onToggle}
            aria-pressed={open}
            aria-label={
              linked.length
                ? `Evidence for ${linked.length} act${linked.length === 1 ? "" : "s"} — rate an act`
                : "Rate an act on this photo"
            }
            aria-keyshortcuts={shortcutLabel("acts")}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-white/10 px-2 text-xs transition-colors duration-150 hover:bg-white/15 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none",
              linked.length ? "text-white" : "text-white/70",
              open && "bg-white/15 text-white",
            )}
          >
            <Gauge size={16} aria-hidden="true" />
            {linked.length > 0 && (
              <span className="tabular-nums">{linked.length}</span>
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6} className="dark">
          <span className="flex items-center gap-2">
            Rate an act on this photo
            <kbd className="rounded border border-current/30 px-1 font-mono text-[10px] leading-4 opacity-80">
              {shortcutLabel("acts")}
            </kbd>
          </span>
          {names.length > 0 && (
            <span className="block opacity-70">{names.join(" · ")}</span>
          )}
        </TooltipContent>
      </Tooltip>
    </>
  );
}
