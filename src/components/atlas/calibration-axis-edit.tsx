"use client";

import { useState, type ReactNode } from "react";
import { DETAILS } from "@/lib/scale-coverage";
import type { ScaleAttributeView } from "@/lib/scale-calibration";
import { addressToCheck, beyondRange, openingByTheWay, strainAllowed } from "@/lib/scale-strain";
import { cn } from "@/lib/utils";

export type CalibrationAxisEditProps = {
  levels: Record<string, number>;
  details: number | null;
  attributes: ScaleAttributeView[];
  onLevel: (key: string, ordinal: number) => void;
  onDetails: (details: number | null) => void;
  disabled?: boolean;
};

const ROW = "grid grid-cols-[2.5rem_minmax(0,1fr)] items-start gap-2 rounded-md px-1 py-1 text-[11px] leading-tight";
const PICK = "relative rounded focus-within:ring-2 focus-within:ring-rose-400";
const OVER = "absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed";

// The axes of one photo (2026-12-24): the workbench for a category with a single photo (Compare · Inside). Each axis's
// level text opens its levels in place (a native select laid over the text, as in CalibrationAxisDiff); the set axes
// first, the rest behind "all axes"; the Details last. Saved at once by the caller, undone with Ctrl+Z / Undo.
export function CalibrationAxisEdit({ levels, details, attributes, onLevel, onDetails, disabled }: CalibrationAxisEditProps) {
  const [all, setAll] = useState(false);
  const shown = attributes.filter((a) => all || (levels[a.key] ?? 0) > 0);
  const pick = (testId: string, label: string, value: number | string, options: ReactNode, onChange: (v: string) => void, text: ReactNode, off = false) => (
    <div className={PICK}>
      <div className="underline decoration-dotted decoration-1 underline-offset-2">{text}</div>
      <select value={value} disabled={disabled || off} onChange={(e) => onChange(e.target.value)} aria-label={label} data-testid={testId} className={OVER}>{options}</select>
    </div>
  );
  return (
    <div className="space-y-1.5 text-sm" data-testid="calibration-axis-edit">
      <p className="text-muted-foreground flex items-center justify-between gap-2 text-[11px]">
        <span>{shown.length ? "the photo's axes — click a level to change it" : "no axis set yet"}</span>
        <button type="button" onClick={() => setAll((x) => !x)} aria-pressed={all} data-testid="calibration-axis-edit-all"
          className="hover:text-foreground rounded px-1 underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
          {all ? "set axes only" : "all axes"}
        </button>
      </p>
      <ul className="space-y-0.5">
        {shown.map((a) => {
          const o = levels[a.key] ?? 0;
          const name = a.levels.find((l) => l.ordinal === o)?.name ?? `${o}`;
          const allowed = strainAllowed(a.key, levels);
          return (
            <li key={a.key} className={cn(ROW, o > 0 ? "bg-muted/50" : "text-muted-foreground", beyondRange(a.key, levels) && "opacity-50")} data-testid="calibration-axis-edit-row" data-key={a.key}>
              <span className="font-mono font-medium" title={a.name}>{a.key}</span>
              {pick("calibration-axis-edit-level", `${a.key} ${a.name}`, o, a.levels.map((l) => <option key={l.id} value={l.ordinal}>{l.name}</option>), (v) => onLevel(a.key, Number(v)),
                <>{name}{openingByTheWay(a.key, levels) && <span className="ml-0.5 text-amber-600 dark:text-amber-300" title={`Z ≤ 2 — seen only by the way? Then ${a.key} 0, unless something happens there.`}>⚠</span>}{a.key === "Z" && addressToCheck(levels) && <span className="ml-0.5 text-amber-600 dark:text-amber-300" title={addressToCheck(levels)!}>⚠</span>}{beyondRange(a.key, levels) && <span className="ml-0.5 text-muted-foreground" title={beyondRange(a.key, levels)!} data-testid="calibration-axis-beyond-range">⊘</span>}</>, !allowed)}
            </li>
          );
        })}
      </ul>
      <ul className="border-t border-border pt-1">
        <li className={cn(ROW, "bg-muted/50")} data-testid="calibration-axis-edit-details">
          <span className="font-mono font-medium">Det.</span>
          {pick("calibration-axis-edit-details-select", "Details", details ?? "", <><option value="">–</option>{DETAILS.map((d, i) => <option key={d} value={i}>{d}</option>)}</>,
            (v) => onDetails(v === "" ? null : Number(v)), details == null ? "–" : DETAILS[details])}
        </li>
      </ul>
    </div>
  );
}
