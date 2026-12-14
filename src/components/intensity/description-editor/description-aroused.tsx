"use client";

import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type DescriptionArousedProps = { aroused: boolean; visibleSigns: boolean; who: string; onChange: (aroused: boolean, visibleSigns: boolean) => void };

// Her arousal (layout review L1, 2026-12-15 — the sub-value lives in its parent's chip, as Lightroom and Linear do):
// one pill "aroused" / "aroused · visible"; its popover holds both — "visible signs" is a note on aroused, no points.
export function DescriptionAroused({ aroused, visibleSigns, who, onChange }: DescriptionArousedProps) {
  const [open, setOpen] = useState(false);
  const box = "h-3.5 w-3.5 accent-rose-400";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`Arousal of ${who}`} aria-haspopup="dialog"
          className={cn("rounded-full border px-2 py-0.5 text-[12px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 [@media(pointer:coarse)]:min-h-8",
            aroused ? "border-rose-400/70 bg-rose-400/20 text-white" : "border-dashed border-white/20 text-white/55 hover:text-white")}>
          {aroused ? (visibleSigns ? "aroused · visible" : "aroused") : "+ aroused"}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="dark w-64 space-y-2 border-white/15 bg-zinc-900 p-2.5 text-[12px] text-white">
        <label className="flex items-center gap-2">
          <input type="checkbox" className={box} checked={aroused} onChange={(e) => onChange(e.target.checked, visibleSigns)} />
          <span className="flex-1">aroused</span><span className="text-white/45">+0.5</span>
        </label>
        <label className={cn("flex items-start gap-2", !aroused && "opacity-40")}>
          <input type="checkbox" className={cn(box, "mt-0.5")} disabled={!aroused} checked={visibleSigns} onChange={(e) => onChange(aroused, e.target.checked)} />
          <span className="flex-1">visible signs<span className="block text-[11px] text-white/45">wet, flushed, nipples erect, swollen</span></span>
          <span className="text-white/45">note only</span>
        </label>
      </PopoverContent>
    </Popover>
  );
}
