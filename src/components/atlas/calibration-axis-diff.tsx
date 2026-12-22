"use client";

import { DETAILS } from "@/lib/scale-coverage";
import type { AxisDiff } from "@/lib/scale-categories";
import type { ScaleAttributeView } from "@/lib/scale-calibration";
import { cn } from "@/lib/utils";

export type CalibrationAxisDiffProps = {
  diff: AxisDiff[];
  attributes: ScaleAttributeView[];
  details: { from: number | null; to: number | null };
  /** per axis the range of each side's category, shown greyed behind ("B 3–4 · C 4–6") */
  ranges?: { left: { label: string; of: Record<string, { min: number; max: number }> }; right: { label: string; of: Record<string, { min: number; max: number }> } };
  /** show the axes that are equal too (greyed) */
  showSame?: boolean;
};

const ARROW = { up: "▲", down: "▼", other: "≠", same: "=" } as const;
const TONE = { up: "text-rose-600 dark:text-rose-300", down: "text-sky-600 dark:text-sky-300", other: "text-amber-600 dark:text-amber-300", same: "text-muted-foreground" } as const;
const span = (r: { min: number; max: number } | undefined) => (!r ? "–" : r.min === r.max ? `${r.min}` : `${r.min}–${r.max}`);

// The axis strip between two photos (compare, 2026-12-22): what differs coloured with its direction (▲ heavier on the
// right, ▼ lighter, ≠ another category of a nominal axis), the equal axes greyed, the level names small beneath; the
// Details apart (not an axis). Like a diff tool: the eye goes to the colour.
export function CalibrationAxisDiff({ diff, attributes, details, ranges, showSame = true }: CalibrationAxisDiffProps) {
  const nameOf = (key: string, o: number) => attributes.find((a) => a.key === key)?.levels.find((l) => l.ordinal === o)?.name ?? `${o}`;
  const rows = showSame ? diff : diff.filter((d) => d.change !== "same");
  const changed = diff.filter((d) => d.change !== "same").length;
  const dChange = details.from === details.to ? "same" : details.from == null || details.to == null ? "other" : details.to > details.from ? "up" : "down";
  return (
    <div className="space-y-1.5 text-sm" data-testid="calibration-axis-diff" data-changed={changed}>
      <p className="text-muted-foreground text-[11px]">{changed ? `${changed} ax${changed === 1 ? "is differs" : "es differ"}` : "same levels"}</p>
      <ul className="space-y-1">
        {rows.map((d) => (
          <li key={d.key} data-testid="calibration-axis-diff-row" data-key={d.key} data-change={d.change}
            className={cn("rounded-md px-1.5 py-1", d.change === "same" ? "opacity-60" : "bg-muted/50")}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono text-xs font-medium">{d.key}</span>
              <span className={cn("tabular-nums", TONE[d.change])}>
                {d.change === "same" ? d.from : <>{d.from} → {d.to}</>} <span aria-hidden="true">{ARROW[d.change]}</span>
                <span className="sr-only">{d.change === "same" ? "equal" : d.change === "other" ? "different" : d.change === "up" ? "heavier on the right" : "lighter on the right"}</span>
              </span>
            </div>
            {d.change !== "same" && (
              <div className="text-muted-foreground truncate text-[11px] leading-tight" title={`${nameOf(d.key, d.from)} → ${nameOf(d.key, d.to)}`}>
                {nameOf(d.key, d.from)} → {nameOf(d.key, d.to)}
              </div>
            )}
            {ranges && (
              <div className="text-muted-foreground text-[10px] tabular-nums">{ranges.left.label} {span(ranges.left.of[d.key])} · {ranges.right.label} {span(ranges.right.of[d.key])}</div>
            )}
          </li>
        ))}
        <li className={cn("flex items-baseline justify-between gap-2 border-t border-border px-1.5 pt-1.5", dChange === "same" && "opacity-60")} data-testid="calibration-axis-diff-details">
          <span className="text-xs">Details</span>
          <span className={cn("tabular-nums text-xs", TONE[dChange])}>
            {details.from === details.to ? (details.from == null ? "–" : DETAILS[details.from]) : <>{details.from == null ? "–" : DETAILS[details.from]} → {details.to == null ? "–" : DETAILS[details.to]}</>}
          </span>
        </li>
      </ul>
    </div>
  );
}
