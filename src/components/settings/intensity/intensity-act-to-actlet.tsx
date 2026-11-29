"use client";

import { useEffect, useState } from "react";
import { Loader2, Merge } from "lucide-react";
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
import { convertActToActletAction, previewActToActletAction } from "@/lib/actions/intensity-catalog-actions";
import { formatIntensity, formatPoints, isPointsStep } from "@/lib/intensity";
import type { ActToActletPreview } from "@/lib/services/intensity-catalog-service";
import { useCatalogCall } from "./use-catalog-call";

export type IntensityActToActletProps = {
  act: { id: string; name: string; actletCount: number };
  /** Every other act, as a target */
  targets: { id: string; name: string; level: number; scenarioName: string }[];
  /** After the act is gone */
  onDone: () => void;
};

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

// Making an act an actlet of another (2026-11-29): an act that turns out to be
// a refinement of another — losslessly. Pick the target, see what moves (ticks,
// photos, joins where the target is ticked already), name the actlet and its
// points; the points that keep every value as it was are proposed.
export function IntensityActToActlet({ act, targets, onDone }: IntensityActToActletProps) {
  const { call } = useCatalogCall();
  const [open, setOpen] = useState(false);
  const [toId, setToId] = useState("");
  const [name, setName] = useState(act.name);
  const [points, setPoints] = useState<number | null>(null);
  const [preview, setPreview] = useState<{ toId: string; result: ActToActletPreview | string } | null>(null);

  useEffect(() => {
    if (!toId) return;
    let alive = true;
    void previewActToActletAction(act.id, toId).then((r) => {
      if (!alive) return;
      setPreview({ toId, result: r.success ? r.preview : r.error });
      if (r.success) setPoints(r.preview.keepPoints);
    });
    return () => {
      alive = false;
    };
  }, [act.id, toId]);

  const current = preview?.toId === toId ? preview.result : null;
  const ready = typeof current === "object" && current !== null && points !== null && isPointsStep(points) && name.trim().length > 0;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setName(act.name);
          setToId("");
          setOpen(true);
        }}
        disabled={act.actletCount > 0}
        title={act.actletCount > 0 ? "It has actlets of its own — remove them first" : "It turns out to be a refinement of another act"}
        className="text-muted-foreground hover:text-foreground hover:bg-muted/40 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm disabled:opacity-40 disabled:hover:bg-transparent"
      >
        <Merge size={14} aria-hidden="true" /> Make actlet of…
      </button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Make {act.name} an actlet</AlertDialogTitle>
            <AlertDialogDescription>
              Every tick of {act.name} becomes the actlet ticked on the act you pick, for the same person in the same session; its photos move along,
              marked with it. Then {act.name} goes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-3 text-sm">
            <label className="block space-y-1">
              <span className="text-muted-foreground text-xs font-medium">Actlet of</span>
              <select
                value={toId}
                onChange={(e) => setToId(e.target.value)}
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
            <div className="grid grid-cols-[1fr_6rem] gap-2">
              <label className="block space-y-1">
                <span className="text-muted-foreground text-xs font-medium">Actlet name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  aria-label="Actlet name"
                  className="bg-muted/30 h-8 w-full rounded-md border border-white/15 px-2 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-muted-foreground text-xs font-medium">Points</span>
                <input
                  type="number"
                  step={0.5}
                  value={points ?? ""}
                  onChange={(e) => setPoints(e.target.value === "" ? null : Number(e.target.value))}
                  aria-label="Actlet points"
                  className="bg-muted/30 h-8 w-full rounded-md border border-white/15 px-2 text-sm tabular-nums"
                />
              </label>
            </div>
            {toId && current === null && <Loader2 size={14} className="text-muted-foreground animate-spin" aria-label="Loading" />}
            {typeof current === "string" && <p className="text-destructive text-xs">{current}</p>}
            {typeof current === "object" && current !== null && (
              <ul className="text-muted-foreground space-y-0.5 text-xs" data-testid="act-to-actlet-preview">
                <li>
                  {plural(current.ticks, "tick")} and {plural(current.photos, "photo")} move to {current.to.name} · {name.trim() || "…"}
                  {current.joins > 0 && ` — ${current.joins} join a tick of ${current.to.name} already there (its own extras stay)`}
                </li>
                <li>
                  {formatPoints(current.keepPoints)} keeps every value as it was ({formatIntensity(current.from.level)} = {formatIntensity(current.to.level)}{" "}
                  {formatPoints(current.keepPoints)})
                  {points !== null && points !== current.keepPoints && ` — with ${formatPoints(points)} values move by ${formatPoints(points - current.keepPoints)}`}
                </li>
                {current.presets > 0 && <li>It leaves {plural(current.presets, "preset")}.</li>}
                <li>Saved filters naming act:{act.name} will find nothing — use actlet: instead.</li>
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
                void call(() => convertActToActletAction(act.id, toId, name, points!)).catch(() => {});
              }}
            >
              Make actlet
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
