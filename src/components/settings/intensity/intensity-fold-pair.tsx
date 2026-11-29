"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight, Loader2 } from "lucide-react";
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
import { foldPairIntoSidesAction, previewFoldPairAction } from "@/lib/actions/intensity-catalog-actions";
import { formatIntensity, formatPoints } from "@/lib/intensity";
import type { FoldPairPreview } from "@/lib/services/intensity-catalog-service";
import { useCatalogCall } from "./use-catalog-call";

export type IntensityFoldPairProps = {
  /** One side of the pair: "X (giving)" or "X (receiving)" */
  act: { id: string; name: string };
  onDone: () => void;
};

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

// A giving / receiving pair folded into one act with sides (2026-11-29):
// "X (receiving)" becomes "X" with the side actlets receiving (±0) and giving
// (the difference) — every value stays; every tick and photo is marked with
// its side; "X (giving)" moves in and goes. Previewed, then done in one step.
export function IntensityFoldPair({ act, onDone }: IntensityFoldPairProps) {
  const { call } = useCatalogCall();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<FoldPairPreview | string | null>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    void previewFoldPairAction(act.id).then((r) => {
      if (alive) setPreview(r.success ? r.preview : r.error);
    });
    return () => {
      alive = false;
    };
  }, [open, act.id]);

  const p = typeof preview === "object" ? preview : null;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setPreview(null);
          setOpen(true);
        }}
        title="One act with the sides giving / receiving as actlets — values stay"
        className="text-muted-foreground hover:text-foreground hover:bg-muted/40 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm"
      >
        <ArrowLeftRight size={14} aria-hidden="true" /> Fold pair into sides…
      </button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Fold the pair into one act with sides</AlertDialogTitle>
            <AlertDialogDescription>
              The receiving act becomes the act itself; giving and receiving become its side actlets, set per person in the viewer. Every value stays.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {preview === null && <Loader2 size={14} className="text-muted-foreground animate-spin" aria-label="Loading" />}
          {typeof preview === "string" && <p className="text-destructive text-sm">{preview}</p>}
          {p && (
            <ul className="text-muted-foreground space-y-1 text-sm" data-testid="fold-pair-preview">
              <li>
                <span className="text-foreground font-medium">{p.base}</span> at {formatIntensity(p.receiving.level)} — side <em>receiving</em> ±0, <em>giving</em>{" "}
                {formatPoints(p.givingPoints)} (= {formatIntensity(p.giving.level)})
              </li>
              <li>
                {plural(p.receiving.ticks, "tick")} and {plural(p.receiving.photos, "photo")} of {p.base} (receiving) stay and are marked receiving
              </li>
              <li>
                {plural(p.giving.ticks, "tick")} and {plural(p.giving.photos, "photo")} of {p.base} (giving) move in, marked giving
                {p.joins > 0 && ` — ${p.joins} join a receiving tick of the same person and session`}
              </li>
              {p.presets > 0 && <li>{p.base} (giving) leaves {plural(p.presets, "preset")}.</li>}
              <li>Saved filters naming the receiving act follow; those naming the giving act need actlet:giving.</li>
            </ul>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={!p}
              onClick={() => {
                setOpen(false);
                onDone();
                void call(() => foldPairIntoSidesAction(act.id)).catch(() => {});
              }}
            >
              Fold pair
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
