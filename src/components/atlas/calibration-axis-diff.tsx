"use client";

import { DETAILS } from "@/lib/scale-coverage";
import type { AxisChange, AxisDiff } from "@/lib/scale-categories";
import type { ScaleAttributeView } from "@/lib/scale-calibration";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Range = Record<string, { min: number; max: number }>;
export type CalibrationAxisDiffProps = {
  diff: AxisDiff[];
  attributes: ScaleAttributeView[];
  details: { from: number | null; to: number | null };
  /** per axis the range of each side's category, shown small beneath its side */
  ranges?: { left: { label: string; of: Range }; right: { label: string; of: Range } };
};

const ARROW = { up: "▲", down: "▼", other: "≠", same: "=" } as const;
const TONE = { up: "text-rose-600 dark:text-rose-300", down: "text-sky-600 dark:text-sky-300", other: "text-amber-600 dark:text-amber-300", same: "text-muted-foreground" } as const;
const SR = { up: "heavier on the right", down: "lighter on the right", other: "different", same: "equal" } as const;
const span = (r: { min: number; max: number } | undefined) => (!r ? "–" : r.min === r.max ? `${r.min}` : `${r.min}–${r.max}`);
const ROW = "grid grid-cols-[minmax(0,1fr)_2.75rem_minmax(0,1fr)] items-start gap-1 rounded-md px-1 py-1";
const TEXT = "line-clamp-2 text-[11px] leading-tight break-words";

// The axis strip between two photos (compare, 2026-12-22) as a mirrored table: the left photo's level text on the left
// (towards it), the right photo's on the right, the axis with its direction in the middle (▲ heavier on the right, ▼
// lighter, ≠ another category of a nominal axis), the heavier side's text bold. An equal axis is one muted line with
// its text once. The Details last, mirrored the same way. Axes 0 on both photos are left out.
export function CalibrationAxisDiff({ diff, attributes, details, ranges }: CalibrationAxisDiffProps) {
  const nameOf = (key: string, o: number) => attributes.find((a) => a.key === key)?.levels.find((l) => l.ordinal === o)?.name ?? `${o}`;
  const changed = diff.filter((d) => d.change !== "same").length;
  const dChange: AxisChange = details.from === details.to ? "same" : details.from == null || details.to == null ? "other" : details.to > details.from ? "up" : "down";
  const dName = (d: number | null) => (d == null ? "–" : DETAILS[d]);

  const mirrored = (key: string, label: ReactNode, change: AxisChange, left: ReactNode, right: ReactNode, sub: ReactNode, testId: string, extra?: { l?: string; r?: string }) => (
    <li key={key} data-testid={testId} data-key={key} data-change={change} className={cn(ROW, "bg-muted/50")}>
      <div className="text-right">
        <div className={cn(TEXT, change === "down" && "font-semibold")}>{left}</div>
        {extra?.l && <div className="text-muted-foreground text-[10px] tabular-nums">{extra.l}</div>}
      </div>
      <div className="text-center leading-tight">
        <div className="font-mono text-[11px] font-medium">{label}</div>
        <div className={cn("text-xs tabular-nums", TONE[change])}><span aria-hidden="true">{ARROW[change]}</span><span className="sr-only">{SR[change]}</span></div>
        {sub && <div className="text-muted-foreground text-[10px] tabular-nums">{sub}</div>}
      </div>
      <div className="text-left">
        <div className={cn(TEXT, change === "up" && "font-semibold")}>{right}</div>
        {extra?.r && <div className="text-muted-foreground text-[10px] tabular-nums">{extra.r}</div>}
      </div>
    </li>
  );
  const same = (key: string, label: ReactNode, text: string, testId: string, extra?: string) => (
    <li key={key} data-testid={testId} data-key={key} data-change="same" className="text-muted-foreground px-1 py-0.5 text-center text-[11px] leading-tight">
      <span className="font-mono font-medium">{label}</span> = <span>{text}</span>
      {extra && <span className="text-[10px] tabular-nums"> · {extra}</span>}
    </li>
  );

  return (
    <div className="space-y-1.5 text-sm" data-testid="calibration-axis-diff" data-changed={changed}>
      <p className="text-muted-foreground text-center text-[11px]">{changed ? `${changed} ax${changed === 1 ? "is differs" : "es differ"}` : "same levels"}</p>
      <ul className="space-y-0.5">
        {diff.map((d) => {
          const l = ranges ? `${ranges.left.label} ${span(ranges.left.of[d.key])}` : undefined;
          const r = ranges ? `${ranges.right.label} ${span(ranges.right.of[d.key])}` : undefined;
          return d.change === "same"
            ? same(d.key, d.key, nameOf(d.key, d.from), "calibration-axis-diff-row", ranges ? `${l} · ${r}` : undefined)
            : mirrored(d.key, d.key, d.change, nameOf(d.key, d.from), nameOf(d.key, d.to), `${d.from}→${d.to}`, "calibration-axis-diff-row", { l, r });
        })}
      </ul>
      <ul className="border-t border-border pt-1">
        {dChange === "same"
          ? same("details", "Details", dName(details.from), "calibration-axis-diff-details")
          : mirrored("details", "Det.", dChange, dName(details.from), dName(details.to), null, "calibration-axis-diff-details")}
      </ul>
    </div>
  );
}
