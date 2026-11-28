"use client";

import { ArrowLeftRight, Gauge, Paintbrush, X } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { ArmedAct } from "@/components/intensity/photo-act-picker";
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
  armed: ArmedAct | null;
  onDisarm: () => void;
  /** Two people in a giving/receiving act trade sides */
  onSwapArmed: () => void;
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
  armed,
  onDisarm,
  onSwapArmed,
}: LightboxActPillProps) {
  const linked = intensity.linkedOn(item);
  const swappable =
    !!armed &&
    armed.parts.length === 2 &&
    armed.parts.every((p) => p.personIds.length === 1);
  const names = linked.map((l) => `${l.act.name} — ${l.lead.label}`);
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
      {armed && (
        <span
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-amber-500/20 pr-1 pl-2 text-xs text-amber-100"
          data-testid="armed-act"
        >
          <Paintbrush size={13} aria-hidden="true" />
          <span
            className="max-w-[12rem] truncate"
            title={`P links ${armed.label} on each photo, ⇧P takes it off`}
          >
            {armed.label}
          </span>
          {swappable && (
            <button
              type="button"
              onClick={onSwapArmed}
              aria-label="Swap sides"
              title="Swap sides"
              className="rounded-full p-0.5 hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
            >
              <ArrowLeftRight size={12} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onDisarm}
            aria-label={`Disarm ${armed.label}`}
            className="rounded-full p-0.5 hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
          >
            <X size={12} aria-hidden="true" />
          </button>
        </span>
      )}
    </>
  );
}
