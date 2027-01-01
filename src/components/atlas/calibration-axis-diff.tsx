"use client";

import { useState, type ReactNode } from "react";
import { DETAILS } from "@/lib/scale-coverage";
import { axisDiff, type AxisChange } from "@/lib/scale-categories";
import type { ScaleAttributeView } from "@/lib/scale-calibration";
import { addressToCheck, beyondRange, openingByTheWay, strainAllowed } from "@/lib/scale-strain";
import { cn } from "@/lib/utils";

type Range = Record<string, { min: number; max: number }>;
export type DiffSide = "left" | "right";
export type AxisDiffEdit = {
  onLevel: (side: DiffSide, key: string, ordinal: number) => void;
  onDetails: (side: DiffSide, details: number | null) => void;
  disabled?: boolean;
};
export type CalibrationAxisDiffProps = {
  left: Record<string, number>;
  right: Record<string, number>;
  attributes: ScaleAttributeView[];
  details: { from: number | null; to: number | null };
  /** per axis the range of each side's category, shown small beneath its side */
  ranges?: { left: { label: string; of: Range }; right: { label: string; of: Range } };
  /** the workbench (2026-12-23): each side's level is chosen in place, ← / → takes the other side's */
  edit?: AxisDiffEdit;
};

const ARROW = { up: "▲", down: "▼", other: "≠", same: "=" } as const;
const TONE = { up: "text-rose-600 dark:text-rose-300", down: "text-sky-600 dark:text-sky-300", other: "text-amber-600 dark:text-amber-300", same: "text-muted-foreground" } as const;
const SR = { up: "heavier on the right", down: "lighter on the right", other: "different", same: "equal" } as const;
const span = (r: { min: number; max: number } | undefined) => (!r ? "–" : r.min === r.max ? `${r.min}` : `${r.min}–${r.max}`);
const ROW = "grid grid-cols-[minmax(0,1fr)_3.5rem_minmax(0,1fr)] items-start gap-1 rounded-md px-1 py-1";
const TEXT = "line-clamp-2 text-[11px] leading-tight break-words";
const PICK = "relative rounded focus-within:ring-2 focus-within:ring-rose-400";
const OVER = "absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed";
const TAKE = "text-muted-foreground hover:text-foreground hover:bg-muted rounded px-0.5 text-[11px] leading-none transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none disabled:opacity-40";

// The axis strip between two photos (compare, 2026-12-22) as a mirrored table: the left photo's level text on the left
// (towards it), the right photo's on the right, the axis with its direction in the middle (▲ heavier on the right, ▼
// lighter, ≠ another category of a nominal axis), the heavier side's text bold. An equal axis is one muted line with
// its text once. The Details last, mirrored the same way. Axes 0 on both photos are left out (shown with "all axes").
// Editable since 2026-12-23 (the workbench, like a merge tool): a click on a side's text opens that photo's levels for
// the axis (a native select laid over the text), ← / → in the middle takes the other side's level; on an equal line
// the small ▾ at either end opens that side.
export function CalibrationAxisDiff({ left, right, attributes, details, ranges, edit }: CalibrationAxisDiffProps) {
  const [all, setAll] = useState(false);
  const attr = (key: string) => attributes.find((a) => a.key === key);
  const nameOf = (key: string, o: number) => attr(key)?.levels.find((l) => l.ordinal === o)?.name ?? `${o}`;
  const keys = attributes.map((a) => a.key);
  const nominal = new Set(attributes.filter((a) => a.nominal).map((a) => a.key));
  const diff = axisDiff(left, right, keys, nominal, all && !!edit);
  const changed = diff.filter((d) => d.change !== "same").length;
  const dChange: AxisChange = details.from === details.to ? "same" : details.from == null || details.to == null ? "other" : details.to > details.from ? "up" : "down";
  const dName = (d: number | null) => (d == null ? "–" : DETAILS[d]);
  const sideLevels = (s: DiffSide) => (s === "left" ? left : right);

  // a native select laid over the text: the text stays as it is, a click opens the levels
  const levelPick = (side: DiffSide, key: string, value: number, text: ReactNode, className?: string) => {
    if (!edit) return <div className={className}>{text}</div>;
    const a = attr(key);
    const allowed = strainAllowed(key, sideLevels(side));
    return (
      <div className={cn(PICK, className)}>
        <div className="underline decoration-dotted decoration-1 underline-offset-2">
          {text}
          {openingByTheWay(key, sideLevels(side)) && <span className="ml-0.5 text-amber-600 dark:text-amber-300" title={`Z ≤ 2 — seen only by the way? Then ${key} 0, unless something happens there.`} data-testid="calibration-axis-by-the-way">⚠</span>}
          {key === "Z" && addressToCheck(sideLevels(side)) && <span className="ml-0.5 text-amber-600 dark:text-amber-300" title={addressToCheck(sideLevels(side))!} data-testid="calibration-axis-address-check">⚠</span>}
          {beyondRange(key, sideLevels(side)) && <span className="ml-0.5 text-muted-foreground" title={beyondRange(key, sideLevels(side))!} data-testid="calibration-axis-beyond-range">⊘</span>}
        </div>
        <select value={value} disabled={edit.disabled || !allowed} onChange={(e) => edit.onLevel(side, key, Number(e.target.value))}
          aria-label={`${key} of the ${side} photo`} data-testid={`calibration-axis-edit-${side}`} data-key={key} className={OVER}>
          {a?.levels.map((l) => <option key={l.id} value={l.ordinal}>{l.name}</option>)}
        </select>
      </div>
    );
  };
  const detailsPick = (side: DiffSide, value: number | null, text: ReactNode, className?: string) => {
    if (!edit) return <div className={className}>{text}</div>;
    return (
      <div className={cn(PICK, className)}>
        <div className="underline decoration-dotted decoration-1 underline-offset-2">{text}</div>
        <select value={value ?? ""} disabled={edit.disabled} onChange={(e) => edit.onDetails(side, e.target.value === "" ? null : Number(e.target.value))}
          aria-label={`Details of the ${side} photo`} data-testid={`calibration-details-edit-${side}`} className={OVER}>
          <option value="">–</option>
          {DETAILS.map((d, i) => <option key={d} value={i}>{d}</option>)}
        </select>
      </div>
    );
  };
  const take = (onLeft: () => void, onRight: () => void, label: string) => edit && (
    <span className="inline-flex gap-0.5">
      <button type="button" onClick={onLeft} disabled={edit.disabled} aria-label={`Left takes the right ${label}`} title="Left takes the right one" data-testid="calibration-axis-take-left" className={TAKE}>←</button>
      <button type="button" onClick={onRight} disabled={edit.disabled} aria-label={`Right takes the left ${label}`} title="Right takes the left one" data-testid="calibration-axis-take-right" className={TAKE}>→</button>
    </span>
  );

  const mirrored = (key: string, label: ReactNode, change: AxisChange, l: ReactNode, r: ReactNode, sub: ReactNode, testId: string, extra?: { l?: string; r?: string }, takeBtns?: ReactNode) => (
    <li key={key} data-testid={testId} data-key={key} data-change={change} className={cn(ROW, "bg-muted/50")}>
      <div className="text-right">
        {l}
        {extra?.l && <div className="text-muted-foreground text-[10px] tabular-nums">{extra.l}</div>}
      </div>
      <div className="text-center leading-tight">
        <div className="font-mono text-[11px] font-medium">{label}</div>
        <div className={cn("text-xs tabular-nums", TONE[change])}><span aria-hidden="true">{ARROW[change]}</span><span className="sr-only">{SR[change]}</span></div>
        {takeBtns}
        {sub && <div className="text-muted-foreground text-[10px] tabular-nums">{sub}</div>}
      </div>
      <div className="text-left">
        {r}
        {extra?.r && <div className="text-muted-foreground text-[10px] tabular-nums">{extra.r}</div>}
      </div>
    </li>
  );
  // an equal line: the text once; in the workbench a small ▾ at either end opens that side
  const same = (key: string, label: ReactNode, text: string, testId: string, extra?: string, ends?: { l: ReactNode; r: ReactNode }) => (
    <li key={key} data-testid={testId} data-key={key} data-change="same" className="text-muted-foreground flex items-start gap-1 px-1 py-0.5 text-[11px] leading-tight">
      {ends?.l}
      <span className="min-w-0 flex-1 text-center">
        <span className="font-mono font-medium">{label}</span> = <span>{text}</span>
        {extra && <span className="text-[10px] tabular-nums"> · {extra}</span>}
      </span>
      {ends?.r}
    </li>
  );
  const end = (node: (txt: ReactNode, cls: string) => ReactNode) => node(<span aria-hidden="true">▾</span>, "w-3 shrink-0 text-center");

  return (
    <div className="space-y-1.5 text-sm" data-testid="calibration-axis-diff" data-changed={changed}>
      <p className="text-muted-foreground flex items-center justify-center gap-2 text-[11px]">
        <span>{changed ? `${changed} ax${changed === 1 ? "is differs" : "es differ"}` : "same levels"}</span>
        {edit && (
          <button type="button" onClick={() => setAll((x) => !x)} aria-pressed={all} data-testid="calibration-axis-all"
            className="hover:text-foreground rounded px-1 underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
            {all ? "set axes only" : "all axes"}
          </button>
        )}
      </p>
      <ul className="space-y-0.5">
        {diff.map((d) => {
          const l = ranges ? `${ranges.left.label} ${span(ranges.left.of[d.key])}` : undefined;
          const r = ranges ? `${ranges.right.label} ${span(ranges.right.of[d.key])}` : undefined;
          if (d.change === "same") {
            return same(d.key, d.key, nameOf(d.key, d.from), "calibration-axis-diff-row", ranges ? `${l} · ${r}` : undefined,
              edit ? { l: end((t, c) => levelPick("left", d.key, d.from, t, c)), r: end((t, c) => levelPick("right", d.key, d.to, t, c)) } : undefined);
          }
          return mirrored(d.key, d.key, d.change,
            levelPick("left", d.key, d.from, nameOf(d.key, d.from), cn(TEXT, d.change === "down" && "font-semibold")),
            levelPick("right", d.key, d.to, nameOf(d.key, d.to), cn(TEXT, d.change === "up" && "font-semibold")),
            `${d.from}→${d.to}`, "calibration-axis-diff-row", { l, r },
            take(() => edit?.onLevel("left", d.key, d.to), () => edit?.onLevel("right", d.key, d.from), d.key));
        })}
      </ul>
      <ul className="border-t border-border pt-1">
        {dChange === "same"
          ? same("details", "Details", dName(details.from), "calibration-axis-diff-details", undefined,
            edit ? { l: end((t, c) => detailsPick("left", details.from, t, c)), r: end((t, c) => detailsPick("right", details.to, t, c)) } : undefined)
          : mirrored("details", "Det.", dChange,
            detailsPick("left", details.from, dName(details.from), cn(TEXT, dChange === "down" && "font-semibold")),
            detailsPick("right", details.to, dName(details.to), cn(TEXT, dChange === "up" && "font-semibold")),
            null, "calibration-axis-diff-details", undefined,
            take(() => edit?.onDetails("left", details.to), () => edit?.onDetails("right", details.from), "Details"))}
      </ul>
    </div>
  );
}
