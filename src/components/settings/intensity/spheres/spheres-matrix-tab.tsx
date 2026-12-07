"use client";

import type { SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import { updateStrandAnchorsAction, updateStrandMatrixAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { DETAILS_HINTS, DETAILS_SIZES, EXPOSURE_GRADES } from "@/lib/intensity-presentation";
import { ExposureEyeIcon } from "@/components/intensity/exposure-eye-icon";
import { DetailsSizeIcon } from "@/components/intensity/details-size-icon";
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
                  {row.map((v, j) => (
                    <td key={j} className="p-0.5">
                      <SpheresValueInput value={v} label={`${EXPOSURE_GRADES[i]} × ${DETAILS_SIZES[j]}`} allowNegative onCommit={(x) => setCell(i, j, x ?? 0)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-xs text-muted-foreground">Clear × M is the default — a photo act that says nothing gets that cell.</p>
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
