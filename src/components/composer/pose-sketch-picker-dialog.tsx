"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { listPoseSketchesAction } from "@/lib/actions/pose-sketch-actions";
import type { PoseSketchRow } from "@/lib/services/pose-sketch-service";
import { PoseFigure } from "./pose-figure";

export type PoseSketchPickerDialogProps = {
  title: string;
  /** Sketches already linked — left out */
  exclude: string[];
  /** Base posture names by id, for the search */
  baseNames: Record<string, string>;
  onPick: (sketch: PoseSketchRow) => void;
  onClose: () => void;
  /** Offered when there is one to take away (a preset's sketch) */
  onClear?: () => void;
};

/** Pick a sketch from the library (2026-12-05) — search by title, group or linked tag */
export function PoseSketchPickerDialog({ title, exclude, baseNames, onPick, onClose, onClear }: PoseSketchPickerDialogProps) {
  const [all, setAll] = useState<PoseSketchRow[] | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    let live = true;
    void listPoseSketchesAction().then((rows) => live && setAll(rows));
    return () => {
      live = false;
    };
  }, []);

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (all ?? [])
      .filter((s) => !exclude.includes(s.id))
      .filter(
        (s) =>
          !n ||
          (s.name ?? "").toLowerCase().includes(n) ||
          (s.baseTagId ? (baseNames[s.baseTagId] ?? "") : "unsorted").toLowerCase().includes(n) ||
          s.tags.some((t) => t.name.toLowerCase().includes(n)),
      );
  }, [all, q, exclude, baseNames]);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl" onKeyDown={(e) => e.stopPropagation()} data-testid="pose-sketch-picker">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Search by working title, group or a tag it already illustrates.</DialogDescription>
        </DialogHeader>
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            data-testid="pose-sketch-clear"
            className="self-start text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            No sketch
          </button>
        )}
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search sketches…"
          aria-label="Search sketches"
          autoFocus
          className="w-full rounded-md border border-border/60 bg-background/60 px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        {all === null ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Loading the library…
          </p>
        ) : shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">{all.length === 0 ? "The library is empty — trace a pose on any photo first." : "No sketch matches."}</p>
        ) : (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
            {shown.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => onPick(s)}
                  data-testid="pose-sketch-pick"
                  data-sketch={s.id}
                  className="flex w-full flex-col items-stretch gap-1 rounded-lg border border-border/60 bg-card/60 p-1.5 text-left transition-colors duration-150 hover:border-border hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="aspect-square text-foreground">
                    <PoseFigure figure={s.figure} className="h-full w-full" />
                  </span>
                  <span className="truncate text-[11px] font-medium">{s.name ?? "Untitled"}</span>
                  <span className="truncate text-[10px] text-muted-foreground">{s.baseTagId ? (baseNames[s.baseTagId] ?? "—") : "Unsorted"}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
