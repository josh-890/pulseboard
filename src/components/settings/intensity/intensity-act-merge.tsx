"use client";

import { useEffect, useState } from "react";
import { Combine, Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { mergeIntensityActsAction, previewActMergeAction } from "@/lib/actions/intensity-catalog-actions";
import { formatIntensity, formatPoints } from "@/lib/intensity";
import type { ActMergePreview } from "@/lib/services/intensity-catalog-service";
import { useCatalogCall } from "./use-catalog-call";

export type IntensityActMergeProps = {
  act: { id: string; name: string; actletCount: number };
  /** Every other act, as a target */
  targets: { id: string; name: string; level: number; scenarioName: string }[];
  /** After the act is gone */
  onDone: () => void;
};

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

// Merging an act into another (2026-11-30): a copy that is the same act — "same
// as Solo X" in G-G, "Self …" — goes into its target losslessly. Pick the
// target, see what moves and how far the values shift, merge.
export function IntensityActMerge({ act, targets, onDone }: IntensityActMergeProps) {
  const { call } = useCatalogCall();
  const [open, setOpen] = useState(false);
  const [intoId, setIntoId] = useState("");
  const [preview, setPreview] = useState<{ intoId: string; result: ActMergePreview | string } | null>(null);

  useEffect(() => {
    if (!intoId) return;
    let alive = true;
    void previewActMergeAction(act.id, intoId).then((r) => {
      if (alive) setPreview({ intoId, result: r.success ? r.preview : r.error });
    });
    return () => {
      alive = false;
    };
  }, [act.id, intoId]);

  const current = preview?.intoId === intoId ? preview.result : null;
  const ready = typeof current === "object" && current !== null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIntoId("");
          setOpen(true);
        }}
        disabled={act.actletCount > 0}
        title={act.actletCount > 0 ? "It has actlets of its own — remove them first" : "It is the same act as another — merge it there"}
        className="text-muted-foreground hover:text-foreground hover:bg-muted/40 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm disabled:opacity-40 disabled:hover:bg-transparent"
      >
        <Combine size={14} aria-hidden="true" /> Merge into…
      </button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Merge {act.name} into another act</AlertDialogTitle>
            <AlertDialogDescription>
              Every tick of {act.name} becomes a tick of the act you pick, for the same person in the same session — with its photos, anchors,
              notes and extras. Presets follow; saved filters are rewritten. Then {act.name} goes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-3 text-sm">
            <label className="block space-y-1">
              <span className="text-muted-foreground text-xs font-medium">Into</span>
              <select
                value={intoId}
                onChange={(e) => setIntoId(e.target.value)}
                aria-label="Target act"
                className="bg-muted/30 h-8 w-full rounded-md border border-white/15 px-1.5 text-sm"
              >
                <option value="">Choose an act…</option>
                {targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.scenarioName} · {formatIntensity(t.level)} · {t.name}
                  </option>
                ))}
              </select>
            </label>
            {intoId && current === null && <Loader2 size={14} className="text-muted-foreground animate-spin" aria-label="Loading" />}
            {typeof current === "string" && <p className="text-destructive text-xs">{current}</p>}
            {typeof current === "object" && current !== null && (
              <ul className="text-muted-foreground space-y-0.5 text-xs" data-testid="act-merge-preview">
                <li>
                  {plural(current.ticks, "tick")} and {plural(current.photos, "photo")} move to {current.into.scenario} · {current.into.name}
                  {current.joins > 0 && ` — ${current.joins} join a tick already there (its own extras stay)`}
                </li>
                <li>
                  {current.into.level === current.from.level
                    ? "Every value stays as it was."
                    : `Their values move by ${formatPoints(current.into.level - current.from.level)} (${formatIntensity(current.from.level)} → ${formatIntensity(current.into.level)}).`}
                </li>
                {current.presets > 0 && <li>{plural(current.presets, "preset")} hold the target instead.</li>}
              </ul>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={!ready}
              onClick={() => {
                if (!ready) return;
                setOpen(false);
                onDone();
                void call(() => mergeIntensityActsAction(act.id, intoId)).catch(() => {});
              }}
            >
              Merge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
