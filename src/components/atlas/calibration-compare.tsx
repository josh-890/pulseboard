"use client";

import type { SuggestionFit } from "@/lib/scale-suggestion";
import { CalibrationCompareBetween } from "@/components/atlas/calibration-compare-between";
import { CalibrationCompareInside } from "@/components/atlas/calibration-compare-inside";
import type { ComparePhoto } from "@/components/atlas/calibration-compare-photo";
import { useEffect } from "react";
import { Undo2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { PlacementState } from "@/lib/scale-categories";
import type { ScaleAttributeView } from "@/lib/scale-calibration";
import { cn } from "@/lib/utils";

/** the workbench's writes (2026-12-23): levels, Details, names — each saved at once, the last ones undoable */
export type CompareEdit = {
  onLevel: (profileId: string, key: string, ordinal: number) => void;
  onDetails: (profileId: string, details: number | null) => void;
  onRename: (categoryId: string, name: string) => void;
  /** names a single photo: a new category with the photo in it; resolves to its id */
  onName: (profileId: string, name: string) => Promise<string | null>;
  /** what the last undoable change was, null = nothing to undo */
  lastEdit: string | null;
  onUndo: () => void;
  notice: string | null;
};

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
  edit: CompareEdit;
  /** the card's suggestion model (2026-12-27) — the single-photo workbench shows its value for the photo's axes */
  suggestion?: SuggestionInput;
};

export type SuggestionInput = { fit: SuggestionFit | null; loading: boolean };

// The compare workspace (2026-12-22): full screen, by keys — Inside a category (reference ★ against each of its photos)
// and Between two categories (the line-up and two stacks). Built for sorting photos into categories and categories into
// an order by eye, before the values mean much. Since 2026-12-23 a workbench: names, values, levels and Details are
// edited where they are compared (see CalibrationAxisDiff); every change is saved at once, Ctrl+Z / Undo takes the last back.
export function CalibrationCompare({ open, onOpen, state, photos, attributes, categories, history, busy, error, onPlace, onMove, onOpenPhoto, edit, suggestion }: CalibrationCompareProps) {
  const { onUndo, lastEdit } = edit;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z" && lastEdit) { e.preventDefault(); onUndo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onUndo, lastEdit]);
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
          {lastEdit && (
            <span className="text-muted-foreground ml-auto inline-flex min-w-0 items-center gap-2 text-xs" role="status" data-testid="calibration-compare-last-edit">
              <span className="truncate">{lastEdit}</span>
              <button type="button" onClick={onUndo} disabled={busy} data-testid="calibration-compare-undo" title="Undo (Ctrl+Z)"
                className="hover:text-foreground inline-flex shrink-0 items-center gap-1 rounded-md border border-border px-2 py-0.5 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none disabled:opacity-40">
                <Undo2 size={12} aria-hidden="true" /> Undo
              </button>
            </span>
          )}
        </div>
        {edit.notice && <p role="status" className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-700 dark:text-amber-200" data-testid="calibration-compare-notice">{edit.notice}</p>}
        {error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
        {open?.mode === "inside" && (
          <CalibrationCompareInside suggestion={suggestion} key={open.unitKey} unitKey={open.unitKey} candidate={open.candidate} state={state} photos={photos} attributes={attributes} categories={categories}
            history={history} busy={busy} onPlace={onPlace} onMove={onMove} onOpenPhoto={onOpenPhoto} edit={edit}
            onFollow={(key) => onOpen({ mode: "inside", unitKey: key, candidate: null })} onBetween={() => onOpen({ mode: "between", start: open.unitKey })} />
        )}
        {open?.mode === "between" && (
          <CalibrationCompareBetween start={open.start} state={state} photos={photos} attributes={attributes} categories={categories} history={history} busy={busy} onPlace={onPlace} edit={edit} />
        )}
      </DialogContent>
    </Dialog>
  );
}
