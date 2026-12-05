"use client";

import { useCallback, useEffect, useState } from "react";
import { Library, Loader2, PersonStanding, Star, Unlink } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PoseFigure } from "@/components/composer/pose-figure";
import { PoseTracerDialog } from "@/components/composer/pose-tracer-dialog";
import { PoseSketchPickerDialog } from "@/components/composer/pose-sketch-picker-dialog";
import { linkPoseSketchAction, listPoseSketchesAction, setPrimaryPoseSketchAction, unlinkPoseSketchAction } from "@/lib/actions/pose-sketch-actions";
import type { PoseSketchRow } from "@/lib/services/pose-sketch-service";

export type ComposerValueSketchesProps = {
  tagId: string;
  tagName: string;
  /** Base posture names by id (the picker's search) */
  baseNames: Record<string, string>;
  /** After a change: refresh the page's data (the tile's figure) */
  onChanged: () => void;
};

/**
 * A value's pose sketches (2026-12-05): the library's sketches that illustrate it, ★ the
 * one on its tile; link one from the library, trace a new one on its photos, unlink.
 */
export function ComposerValueSketches({ tagId, tagName, baseNames, onChanged }: ComposerValueSketchesProps) {
  const [rows, setRows] = useState<PoseSketchRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<"trace" | "pick" | null>(null);

  const load = useCallback(() => listPoseSketchesAction(tagId).then(setRows), [tagId]);
  useEffect(() => {
    void load();
  }, [load]);

  const act = async (fn: () => Promise<{ success: boolean; error?: string }>, ok?: string) => {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (!r.success) return void toast.error(r.error ?? "That did not work");
    if (ok) toast.success(ok);
    await load();
    onChanged();
  };

  const isPrimary = (s: PoseSketchRow) => s.tags.find((t) => t.id === tagId)?.isPrimary ?? false;

  return (
    <div className="space-y-1.5" data-testid="composer-value-sketches">
      <span className="block text-xs font-medium text-muted-foreground">Pose sketches — ★ is the one on the tile</span>
      {rows === null ? (
        <Loader2 size={14} className="animate-spin text-muted-foreground" aria-label="Loading sketches" />
      ) : rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">None linked yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {rows.map((s) => (
            <li key={s.id} className="w-20 space-y-0.5" data-testid="composer-value-sketch" data-sketch={s.id} data-primary={isPrimary(s) ? "true" : undefined}>
              <span
                className={cn(
                  "flex aspect-square items-center justify-center rounded-md border bg-muted/40 p-1 text-foreground",
                  isPrimary(s) ? "border-primary ring-1 ring-primary" : "border-border/60",
                )}
              >
                <PoseFigure figure={s.figure} className="h-full w-full" />
              </span>
              <span className="block truncate text-[10px] text-muted-foreground" title={s.name ?? undefined}>
                {s.name ?? "Untitled"}
              </span>
              <span className="flex gap-0.5">
                <button
                  type="button"
                  disabled={busy || isPrimary(s)}
                  onClick={() => void act(() => setPrimaryPoseSketchAction(tagId, s.id))}
                  aria-label={isPrimary(s) ? "On the tile" : "Show this one on the tile"}
                  aria-pressed={isPrimary(s)}
                  title={isPrimary(s) ? "On the tile" : "Show this one on the tile"}
                  className="rounded p-1 text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
                >
                  <Star size={12} aria-hidden="true" className={cn(isPrimary(s) && "fill-amber-400 text-amber-500")} />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void act(() => unlinkPoseSketchAction(s.id, tagId), "Unlinked — the sketch stays in the library")}
                  aria-label={`Unlink this sketch from ${tagName}`}
                  title="Unlink (the sketch stays in the library)"
                  className="rounded p-1 text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <Unlink size={12} aria-hidden="true" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-1.5">
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setDialog("pick")} data-testid="composer-value-sketch-link">
          <Library size={14} aria-hidden="true" />
          Link from library
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setDialog("trace")} data-testid="composer-value-sketch-trace">
          <PersonStanding size={14} aria-hidden="true" />
          Trace new
        </Button>
      </div>
      {dialog === "trace" && (
        <PoseTracerDialog
          target={{ kind: "tag", tagId, tagName }}
          onClose={() => setDialog(null)}
          onSaved={() => {
            void load();
            onChanged();
          }}
        />
      )}
      {dialog === "pick" && (
        <PoseSketchPickerDialog
          title={`Link a sketch to ${tagName}`}
          exclude={(rows ?? []).map((s) => s.id)}
          baseNames={baseNames}
          onClose={() => setDialog(null)}
          onPick={(s) => {
            setDialog(null);
            void act(() => linkPoseSketchAction(s.id, tagId), "Linked");
          }}
        />
      )}
    </div>
  );
}
