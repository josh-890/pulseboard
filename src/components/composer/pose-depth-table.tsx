"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { isHidden, LEVELS, levelOf, segmentsOf, type Level, type PoseFigure, type Segment, type Side } from "@/lib/pose-figure";

export type PoseDepthTableProps = {
  figure: PoseFigure;
  /** Set these segments to a level */
  onSet: (segments: Segment[], level: Level) => void;
  /** Show or hide these segments */
  onHide: (segments: Segment[], hidden: boolean) => void;
};

export const LEVEL_MARK: Record<Level, string> = { 2: "++", 1: "+", [-1]: "−", [-2]: "−−" };
const LEVEL_HINT: Record<Level, string> = { 2: "In front of everything", 1: "In front of the body", [-1]: "Behind the body", [-2]: "Far behind" };

const SEGMENT_LABEL: Record<string, string> = {
  UpperArm: "Upper arm",
  Forearm: "Forearm",
  Hand: "Hand",
  Thigh: "Thigh",
  Shin: "Shin",
  Foot: "Foot",
};

type Limb = `${Side}${"Arm" | "Leg"}`;
const ROWS: { key: "head" | Limb; label: string }[] = [
  { key: "head", label: "Head" },
  { key: "lArm", label: "Her left arm" },
  { key: "rArm", label: "Her right arm" },
  { key: "lLeg", label: "Her left leg" },
  { key: "rLeg", label: "Her right leg" },
];

/**
 * Depth per segment (2026-12-05): four levels around the torso — ++ in front of
 * everything, + in front, − behind, −− far behind. One row per limb sets the whole
 * limb; unfold it for its segments. A click on a segment in the photo cycles it too.
 */
export function PoseDepthTable({ figure, onSet, onHide }: PoseDepthTableProps) {
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const eye = (segments: Segment[], label: string, testId: string) => {
    const allHidden = segments.every((s) => isHidden(figure, s));
    return (
      <button
        type="button"
        onClick={() => onHide(segments, !allHidden)}
        aria-pressed={allHidden}
        aria-label={allHidden ? `Show ${label}` : `Hide ${label}`}
        title={allHidden ? "Hidden — click to draw it" : "Hide it (guesswork behind the body)"}
        data-testid={testId}
        className="shrink-0 rounded p-0.5 text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {allHidden ? <EyeOff size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />}
      </button>
    );
  };

  const pills = (segments: Segment[], label: string, testId: string) => {
    const levels = new Set(segments.map((s) => levelOf(figure, s)));
    const value = levels.size === 1 ? [...levels][0] : null;
    return (
      <div role="radiogroup" aria-label={`${label} depth`} data-testid={testId} className="inline-flex shrink-0 rounded-md border border-border/60 bg-muted/30 p-0.5">
        {LEVELS.map((lv) => (
          <button
            key={lv}
            type="button"
            role="radio"
            aria-checked={value === lv}
            title={LEVEL_HINT[lv]}
            onClick={() => onSet(segments, lv)}
            className={cn(
              "min-w-[1.6rem] rounded px-1 text-xs font-semibold tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              value === lv ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {LEVEL_MARK[lv]}
          </button>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-1" data-testid="pose-depth">
      <span className="block text-xs font-medium text-muted-foreground">Depth — ++ front of all · + front · − behind · −− far behind · eye: hide</span>
      <ul className="space-y-0.5">
        {ROWS.map((row) => {
          const segs: Segment[] = row.key === "head" ? ["head"] : segmentsOf(row.key);
          const mixed = new Set(segs.map((s) => levelOf(figure, s))).size > 1;
          const unfolded = row.key !== "head" && (open[row.key] ?? false);
          return (
            <li key={row.key}>
              <div className="flex items-center gap-1">
                {row.key === "head" ? (
                  <span className="w-4" />
                ) : (
                  <button
                    type="button"
                    onClick={() => setOpen((o) => ({ ...o, [row.key]: !unfolded }))}
                    aria-expanded={unfolded}
                    aria-label={`${unfolded ? "Fold" : "Unfold"} ${row.label}`}
                    className="rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {unfolded ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                  </button>
                )}
                <span className={cn("min-w-0 flex-1 truncate text-xs", segs.every((s) => isHidden(figure, s)) && "text-muted-foreground line-through")}>
                  {row.label}
                  {mixed && !unfolded && <span className="text-muted-foreground"> · mixed</span>}
                </span>
                {eye(segs, row.label, `pose-hide-${row.key}`)}
                {pills(segs, row.label, `pose-depth-${row.key}`)}
              </div>
              {unfolded && (
                <ul className="mb-1 ml-5 mt-0.5 space-y-0.5">
                  {segs.map((s) => (
                    <li key={s} className="flex items-center gap-1">
                      <span className={cn("min-w-0 flex-1 truncate text-[11px] text-muted-foreground", isHidden(figure, s) && "line-through")}>{SEGMENT_LABEL[s.slice(1)]}</span>
                      {eye([s], `${row.label} ${SEGMENT_LABEL[s.slice(1)]}`, `pose-hide-${s}`)}
                      {pills([s], `${row.label} ${SEGMENT_LABEL[s.slice(1)]}`, `pose-depth-${s}`)}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
