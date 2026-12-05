"use client";

import { useCallback, useEffect, useState } from "react";
import { Library, Loader2, PersonStanding, Star, Unlink } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PoseFigure } from "@/components/composer/pose-figure";
import { PoseTracerDialog } from "@/components/composer/pose-tracer-dialog";
import { PoseSketchPickerDialog } from "@/components/composer/pose-sketch-picker-dialog";
import {
  linkPoseSketchAction,
  listPoseSketchesAction,
  setPoseSketchEmphasisAction,
  setPrimaryPoseSketchAction,
  unlinkPoseSketchAction,
} from "@/lib/actions/pose-sketch-actions";
import { BODY_PARTS, type BodyPart } from "@/lib/pose-variant";
import type { PoseSketchRow } from "@/lib/services/pose-sketch-service";

export type ComposerValueSketchesProps = {
  tagId: string;
  tagName: string;
  /** Base posture names by id (the picker's search) */
  baseNames: Record<string, string>;
  /** What its tiles emphasise unless set by hand (from its facet or section), and where that comes from */
  autoEmphasis?: BodyPart[];
  autoLabel?: string | null;
  /** After a change: refresh the page's data (the tile's figure) */
  onChanged: () => void;
};

const PART_SHORT: Record<BodyPart, string> = { head: "Head", torso: "Torso", lArm: "L arm", rArm: "R arm", lLeg: "L leg", rLeg: "R leg" };

/**
 * A value's pose sketches (2026-12-05): the library's sketches that illustrate it, ★ the
 * one on its tile; link one from the library, trace a new one on its photos, unlink.
 */
export function ComposerValueSketches({ tagId, tagName, baseNames, autoEmphasis = [], autoLabel, onChanged }: ComposerValueSketchesProps) {
  const [rows, setRows] = useState<PoseSketchRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<"trace" | "pick" | null>(null);
  /** The sketch whose emphasis is being set */
  const [emphasisOpen, setEmphasisOpen] = useState<string | null>(null);
  const auto = autoEmphasis;
  const linkOf = (s: PoseSketchRow) => s.tags.find((t) => t.id === tagId);
  const emphasisOf = (s: PoseSketchRow): BodyPart[] => {
    const l = linkOf(s);
    return l?.emphasisManual ? l.emphasis : auto;
  };
  const toggleEmphasis = (s: PoseSketchRow, part: BodyPart) => {
    const cur = emphasisOf(s);
    const next = cur.includes(part) ? cur.filter((p) => p !== part) : [...cur, part];
    void act(() => setPoseSketchEmphasisAction(s.id, tagId, true, next));
  };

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
                <PoseFigure figure={s.figure} emphasis={emphasisOf(s)} className="h-full w-full" />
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
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setEmphasisOpen((o) => (o === s.id ? null : s.id))}
                  aria-expanded={emphasisOpen === s.id}
                  title={`Emphasis on the tile: ${linkOf(s)?.emphasisManual ? "set by hand" : "from the section"}`}
                  data-testid="composer-value-sketch-emphasis"
                  className={cn(
                    "rounded px-1 text-[10px] font-semibold transition-colors duration-150 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    linkOf(s)?.emphasisManual ? "text-sky-600 dark:text-sky-400" : "text-muted-foreground",
                  )}
                >
                  Em
                </button>
              </span>
              {emphasisOpen === s.id && (
                <span className="flex w-40 flex-wrap gap-0.5 rounded-md border border-border/60 bg-background p-1 shadow-sm" data-testid="composer-value-sketch-emphasis-editor">
                  {BODY_PARTS.map((part) => {
                    const on = emphasisOf(s).includes(part);
                    return (
                      <button
                        key={part}
                        type="button"
                        disabled={busy}
                        aria-pressed={on}
                        onClick={() => toggleEmphasis(s, part)}
                        data-part={part}
                        className={cn(
                          "rounded-full border px-1.5 text-[10px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          on ? "border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300" : "border-border/60 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {PART_SHORT[part]}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    disabled={busy || !linkOf(s)?.emphasisManual}
                    onClick={() => void act(() => setPoseSketchEmphasisAction(s.id, tagId, false, []))}
                    className="rounded-full px-1.5 text-[10px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline disabled:no-underline disabled:opacity-50"
                    data-testid="composer-value-sketch-emphasis-auto"
                  >
                    Auto{autoLabel ? ` (${autoLabel})` : ""}
                  </button>
                </span>
              )}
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
