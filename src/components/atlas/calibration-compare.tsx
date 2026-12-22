"use client";

import { CalibrationCompareBetween } from "@/components/atlas/calibration-compare-between";
import { CalibrationCompareInside } from "@/components/atlas/calibration-compare-inside";
import type { ComparePhoto } from "@/components/atlas/calibration-compare-photo";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { PlacementState } from "@/lib/scale-categories";
import type { ScaleAttributeView } from "@/lib/scale-calibration";
import { cn } from "@/lib/utils";

export type CompareOpen = { mode: "inside"; unitKey: string; candidate: string | null } | { mode: "between"; start: string | null };

export type CalibrationCompareProps = {
  open: CompareOpen | null;
  onOpen: (next: CompareOpen | null) => void;
  state: PlacementState;
  photos: Map<string, ComparePhoto>;
  attributes: ScaleAttributeView[];
  categories: { id: string; name: string; description?: string | null }[];
  history: boolean;
  busy: boolean;
  error: string | null;
  onPlace: (inputs: { profileId: string; value: number }[]) => Promise<boolean>;
  onMove: (profileId: string, categoryId: string | null) => Promise<void>;
  onOpenPhoto: (profileId: string) => void;
};

// The compare workspace (2026-12-22): full screen, by keys — Inside a category (reference ★ against each of its photos)
// and Between two categories (the line-up and two stacks). Built for sorting photos into categories and categories into
// an order by eye, before the values mean much.
export function CalibrationCompare({ open, onOpen, state, photos, attributes, categories, history, busy, error, onPlace, onMove, onOpenPhoto }: CalibrationCompareProps) {
  // Inside works on the category open, or from Between on the one it started with
  const insideKey = open?.mode === "inside" ? open.unitKey : open?.mode === "between" ? open.start : null;
  const tab = (mode: "inside" | "between", label: string, disabled = false) => (
    <button type="button" role="tab" aria-selected={open?.mode === mode} disabled={disabled} data-testid={`calibration-compare-tab-${mode}`}
      onClick={() => { if (open?.mode !== mode) onOpen(mode === "between" ? { mode, start: insideKey } : insideKey ? { mode, unitKey: insideKey, candidate: null } : open); }}
      className={cn("rounded-md px-3 py-1 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none disabled:opacity-40",
        open?.mode === mode ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted")}>{label}</button>
  );
  return (
    <Dialog open={open != null} onOpenChange={(o) => { if (!o) onOpen(null); }}>
      <DialogContent data-testid="calibration-compare"
        className="top-0 left-0 flex h-[100dvh] w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-3 overflow-y-auto rounded-none border-0 p-3 sm:max-w-none sm:p-4 md:overflow-hidden data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 motion-reduce:animate-none">
        <div className="flex flex-wrap items-center gap-3 pr-10">
          <DialogTitle className="text-base">Compare</DialogTitle>
          <DialogDescription className="sr-only">Compare photos inside a category, or two categories side by side.</DialogDescription>
          <div role="tablist" aria-label="Compare mode" className="flex gap-1 rounded-lg border border-border p-0.5">
            {tab("inside", "Inside a category", !insideKey)}
            {tab("between", "Between categories")}
          </div>
          {busy && <span className="text-muted-foreground text-xs" aria-live="polite">saving …</span>}
        </div>
        {error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
        {open?.mode === "inside" && (
          <CalibrationCompareInside key={open.unitKey} unitKey={open.unitKey} candidate={open.candidate} state={state} photos={photos} attributes={attributes} categories={categories}
            history={history} busy={busy} onPlace={onPlace} onMove={onMove} onOpenPhoto={onOpenPhoto} />
        )}
        {open?.mode === "between" && (
          <CalibrationCompareBetween start={open.start} state={state} photos={photos} attributes={attributes} categories={categories} history={history} busy={busy} onPlace={onPlace} />
        )}
      </DialogContent>
    </Dialog>
  );
}
