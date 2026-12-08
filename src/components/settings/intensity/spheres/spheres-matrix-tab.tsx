"use client";

import { useState } from "react";
import type { SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import { updateStrandAnchorsAction, updateStrandMatrixAction, updateStrandMatrixDefaultAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { DETAILS_HINTS, DETAILS_SIZES, EXPOSURE_GRADES } from "@/lib/intensity-presentation";
import { ExposureEyeIcon } from "@/components/intensity/exposure-eye-icon";
import { DetailsSizeIcon } from "@/components/intensity/details-size-icon";
import { cn } from "@/lib/utils";
import { SpheresValueInput } from "./spheres-value-input";
import { SpheresTextInput } from "./spheres-text-input";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresMatrixTabProps = { strand: SpheresStrand };

const EMPTY = [0, 1, 2, 3].map(() => [0, 0, 0, 0, 0, 0, 0]);

// The strand's Exposure × Details (S4c): the points a photo act gets for the pair, added to its value — not for the
// giver — and what each Exposure grade means here. Off: the card shows neither row (Abuse).
export function SpheresMatrixTab({ strand }: SpheresMatrixTabProps) {
  const { save, run } = useSpheresEdit();
  const m = strand.matrix;
  const setCell = (e: number, d: number, v: number) => {
    const next = m!.map((row, i) => row.map((x, j) => (i === e && j === d ? v : x)));
    return save(() => updateStrandMatrixAction(strand.id, next), () => updateStrandMatrixAction(strand.id, m));
  };
  const anchors = strand.exposureAnchors ?? ["", "", "", ""];
  // Held here as well, so a second change right after the first builds on it, not on the props before the refresh
  const [def, setDef] = useState(strand.matrixDefault);
  const [seen, setSeen] = useState(strand.matrixDefault);
  if (seen.exposure !== strand.matrixDefault.exposure || seen.details !== strand.matrixDefault.details) {
    // the page brought a new default (a save, an undo): follow it
    setSeen(strand.matrixDefault);
    setDef(strand.matrixDefault);
  }
  const setDefault = (exposure: number, details: number) => {
    const old = def;
    setDef({ exposure, details });
    return save(() => updateStrandMatrixDefaultAction(strand.id, exposure, details), () => updateStrandMatrixDefaultAction(strand.id, old.exposure, old.details)).catch((e) => {
      setDef(old);
      throw e;
    });
  };
  const SELECT = "h-7 rounded-md border border-white/15 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring";

  return (
    <div className="space-y-4">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={!!m} className="h-4 w-4 accent-primary" aria-label="Exposure and Details on this strand"
          onChange={(e) => run(() => updateStrandMatrixAction(strand.id, e.target.checked ? EMPTY : null), () => updateStrandMatrixAction(strand.id, m))} />
        Exposure × Details on this strand
      </label>
      {m && (
        <div className="overflow-x-auto">
          <table className="text-sm" aria-label="Exposure × Details points">
            <thead>
              <tr>
                <th />
                {DETAILS_SIZES.map((d, j) => (
                  <th key={d} className="px-1 pb-1 text-center text-xs font-medium text-muted-foreground" title={DETAILS_HINTS[j]}>
                    <DetailsSizeIcon size={j} className="mx-auto h-5 w-5" />
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {m.map((row, i) => (
                <tr key={i}>
                  <th className="pr-2 text-left text-xs font-medium text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><ExposureEyeIcon grade={i} className="h-5 w-5" />{EXPOSURE_GRADES[i]}</span>
                  </th>
                  {row.map((v, j) => {
                    const isDefault = def.exposure === i && def.details === j;
                    return (
                      <td key={j} className="p-0.5">
                        <div className={cn("relative rounded-md", isDefault && "ring-2 ring-sky-400")} data-default={isDefault || undefined}>
                          <SpheresValueInput value={v} label={`${EXPOSURE_GRADES[i]} × ${DETAILS_SIZES[j]}`} allowNegative onCommit={(x) => setCell(i, j, x ?? 0)} />
                          {isDefault && <span className="pointer-events-none absolute -top-2 right-0.5 rounded bg-sky-500 px-1 text-[9px] font-semibold leading-3 text-white">default</span>}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs" data-testid="matrix-default">
            <span className="text-muted-foreground">Default — what a photo act that names no pair gets, and where the card starts:</span>
            <select className={SELECT} value={def.exposure} aria-label="Default Exposure" onChange={(e) => setDefault(Number(e.target.value), def.details).catch(() => {})}>
              {EXPOSURE_GRADES.map((g, i) => <option key={g} value={i}>{g}</option>)}
            </select>
            <span aria-hidden="true">×</span>
            <select className={SELECT} value={def.details} aria-label="Default Details" onChange={(e) => setDefault(def.exposure, Number(e.target.value)).catch(() => {})}>
              {DETAILS_SIZES.map((d, j) => <option key={d} value={j}>{d}</option>)}
            </select>
            <span className="text-muted-foreground">= {m[def.exposure]?.[def.details] ?? 0} points</span>
          </div>
        </div>
      )}
      {m && (
        <div className="grid max-w-2xl gap-1">
          <span className="text-xs font-medium text-muted-foreground">What each Exposure grade means on {strand.name}</span>
          {EXPOSURE_GRADES.map((g, i) => (
            <label key={g} className="grid grid-cols-[7rem_1fr] items-center gap-2 text-sm">
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><ExposureEyeIcon grade={i} className="h-4 w-4" />{g}</span>
              <SpheresTextInput value={anchors[i] || null} label={`Meaning of ${g}`} placeholder="…" optional
                onCommit={(v) => save(() => updateStrandAnchorsAction(strand.id, anchors.map((a, k) => (k === i ? (v ?? "") : a))))} />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
