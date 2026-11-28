"use client";

import { useEffect, useRef } from "react";
import { Gauge, X } from "lucide-react";
import { PhotoActPicker, type ArmedAct } from "@/components/intensity/photo-act-picker";
import type { PhotoIntensity } from "@/components/intensity/use-photo-intensity";
import type { GalleryItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export type LightboxRatePanelProps = {
  intensity: PhotoIntensity;
  item: GalleryItem;
  onPrev: () => void;
  onNext: () => void;
  mode: "apply" | "arm";
  onModeChange: (mode: "apply" | "arm") => void;
  onArm: (armed: ArmedAct) => void;
  onClose: () => void;
  /** Bumped by A while the panel is open: the search takes the keys again */
  focusSignal: number;
  className?: string;
};

// Rating acts beside the photo (2026-11-28), as Lightroom's keywording or a
// labelling tool's side column: a docked panel, the photo re-fitted next to
// it — never covered. It stays while the viewer pages; Esc (or A's pill)
// closes it. Click the photo and the viewer's keys work again; A comes back.
export function LightboxRatePanel({ intensity, item, onPrev, onNext, mode, onModeChange, onArm, onClose, focusSignal, className }: LightboxRatePanelProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLInputElement>('input[aria-label="Find an act"]')?.focus();
  }, [focusSignal]);

  return (
    <aside
      ref={ref}
      aria-label="Rate an act"
      data-testid="lightbox-rate-panel"
      className={cn("dark flex-col overflow-y-auto bg-black/60 p-3 text-white backdrop-blur-md", className)}
      onKeyDown={(e) => {
        // Esc in the panel closes the panel only — never the viewer
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="mb-2 flex items-center gap-1.5">
        <Gauge size={14} aria-hidden="true" className="text-white/60" />
        <div className="flex gap-1" role="radiogroup" aria-label="Picking an act">
          {(["apply", "arm"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => onModeChange(m)}
              className={cn(
                "rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
                mode === m ? "bg-white/20 text-white" : "text-white/55 hover:bg-white/10 hover:text-white",
              )}
            >
              {m === "apply" ? "Rate this photo (A)" : "Arm for P (⇧A)"}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the rating panel"
          title="Close (Esc)"
          className="ml-auto rounded-full p-1 text-white/60 transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      <PhotoActPicker intensity={intensity} items={[item]} dark onPrev={onPrev} onNext={onNext} onArm={mode === "arm" ? onArm : undefined} />
    </aside>
  );
}
