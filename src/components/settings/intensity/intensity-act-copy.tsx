"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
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
import { copyIntensityActToScenarioAction } from "@/lib/actions/intensity-catalog-actions";
import { SCENARIO_IDS } from "@/lib/intensity";
import { useCatalogCall } from "./use-catalog-call";

export type IntensityActCopyProps = {
  act: { id: string; name: string };
  /** Its own column — not offered */
  scenarioId: string;
  scenarios: { id: string; name: string }[];
};

// Copying an act into another column (2026-12-05): a state like Prolapse or
// Gaping happens with a partner too, and the picker shows only the column of
// who takes part. The copy takes the structure — level, description, ladder,
// Exposure words, actlets with points and tags — never ticks; into Partner it
// adds the side and Woman / Man groups (±0) to set by hand.
export function IntensityActCopy({ act, scenarioId, scenarios }: IntensityActCopyProps) {
  const { call } = useCatalogCall();
  const [open, setOpen] = useState(false);
  const [toId, setToId] = useState("");
  const others = scenarios.filter((s) => s.id !== scenarioId);
  const to = others.find((s) => s.id === toId);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setToId("");
          setOpen(true);
        }}
        disabled={others.length === 0}
        title="The same act in another column — a copy of its structure, without ticks"
        className="text-muted-foreground hover:text-foreground hover:bg-muted/40 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm disabled:opacity-40 disabled:hover:bg-transparent"
      >
        <Copy size={14} aria-hidden="true" /> Copy to column…
      </button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Copy {act.name} to another column</AlertDialogTitle>
            <AlertDialogDescription>
              The copy has the same level, description, ladder, Exposure words and actlets (with points and implied tags) — no ticks, no photos.
              Change it afterwards in its own panel.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 text-sm">
            <label className="block space-y-1">
              <span className="text-muted-foreground text-xs font-medium">Column</span>
              <select
                value={toId}
                onChange={(e) => setToId(e.target.value)}
                aria-label="Target column"
                className="bg-muted/30 h-8 w-full rounded-md border border-white/15 px-1.5 text-sm"
              >
                <option value="">Choose a column…</option>
                {others.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            {toId === SCENARIO_IDS.partner && (
              <p className="text-muted-foreground text-xs" data-testid="act-copy-partner-note">
                Into {to?.name}: a side group (receiving / giving) and Woman / Man are added at ±0 where it has none — set their points in the copy&rsquo;s panel.
              </p>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={!toId}
              onClick={() => {
                if (!toId) return;
                setOpen(false);
                void call(() => copyIntensityActToScenarioAction(act.id, toId))
                  .then(() => toast.success(`${act.name} copied to ${to?.name ?? "the column"}`))
                  .catch(() => {});
              }}
            >
              Copy
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
