"use client";

import { useState } from "react";
import { DetailsSizeIcon } from "@/components/intensity/details-size-icon";
import { updateIntensityLadderAction } from "@/lib/actions/intensity-catalog-actions";
import { DETAILS_HINTS, DETAILS_SIZES, DISPLAY_MATRIX, EXPOSURE_GRADES, parseAnchors, parseMatrix, scaledMatrix } from "@/lib/intensity-presentation";
import { formatPoints } from "@/lib/intensity";
import { cn } from "@/lib/utils";
import { useCatalogCall } from "./use-catalog-call";

export type IntensityPresentationEditorProps = {
  ladder: { id: string; name: string; presentation: boolean; presentationMatrix: unknown; exposureAnchors: unknown };
};

const without = (o: Record<string, string>, key: string) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));

/** A cell's tint: minus cool, plus warm, stronger with the size */
function tone(v: number) {
  if (v <= -1) return "bg-sky-500/30";
  if (v < 0) return "bg-sky-500/15";
  if (v === 0) return "bg-muted/40";
  if (v <= 0.5) return "bg-amber-500/15";
  if (v <= 1) return "bg-amber-500/30";
  if (v <= 1.5) return "bg-orange-500/35";
  return "bg-rose-500/40";
}

// The presentation of a ladder (2026-12-04, round 4): on or off, its Exposure ×
// Details table — the points a photo act gets for the pair, added to its value —
// and what each Exposure grade means on this ladder (an act may say it its own way).
export function IntensityPresentationEditor({ ladder }: IntensityPresentationEditorProps) {
  const { run } = useCatalogCall();
  const matrix = parseMatrix(ladder.presentationMatrix);
  const anchors = parseAnchors(ladder.exposureAnchors) ?? ["", "", "", ""];
  const [draft, setDraft] = useState<Record<string, string>>({});

  const save = (m: number[][]) => run(() => updateIntensityLadderAction(ladder.id, { presentationMatrix: m }));
  function commitCell(e: number, d: number) {
    const key = `${e}:${d}`;
    const raw = draft[key];
    if (raw === undefined || !matrix) return;
    setDraft((prev) => without(prev, key));
    const v = Number(raw.replace(",", "."));
    if (!Number.isFinite(v) || v === matrix[e]![d]) return;
    save(matrix.map((row, i) => row.map((x, j) => (i === e && j === d ? Math.round(v * 2) / 2 : x))));
  }

  return (
    <div className="space-y-2 rounded-xl border border-white/15 bg-background/40 p-2" data-testid={`presentation-${ladder.name}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <label className="inline-flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={ladder.presentation}
            onChange={(e) =>
              run(() =>
                updateIntensityLadderAction(ladder.id, {
                  presentation: e.target.checked,
                  // Switched on without a table: it starts as Display's
                  ...(e.target.checked && !matrix ? { presentationMatrix: DISPLAY_MATRIX } : {}),
                }),
              )
            }
          />
          Presentation — Exposure × Details counts on this ladder
        </label>
        {ladder.presentation && (
          <span className="ml-auto inline-flex items-center gap-1 text-muted-foreground">
            Start from Display
            {[1, 0.5].map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => save(scaledMatrix(DISPLAY_MATRIX, w))}
                className="rounded border border-white/15 px-1.5 py-0.5 hover:bg-white/10 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                title={`Replace this table with the Display start values × ${w}`}
              >
                ×{w}
              </button>
            ))}
          </span>
        )}
      </div>
      {ladder.presentation && matrix && (
        <>
          <table className="w-full border-separate border-spacing-0.5 text-[11px]" aria-label={`${ladder.name}: Exposure × Details points`}>
            <thead>
              <tr>
                <th className="w-24" />
                {DETAILS_SIZES.map((d, j) => (
                  <th key={d} className="font-normal text-muted-foreground" title={DETAILS_HINTS[j]}>
                    <span className="inline-flex items-center gap-0.5">
                      <DetailsSizeIcon size={j} className="h-3.5 w-3.5" /> {d}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {EXPOSURE_GRADES.map((g, e) => (
                <tr key={g}>
                  <th className="pr-1 text-left font-normal text-muted-foreground" title={anchors[e] || undefined}>
                    {g}
                  </th>
                  {DETAILS_SIZES.map((d, j) => {
                    const key = `${e}:${d}`;
                    const v = matrix[e]![j]!;
                    return (
                      <td key={d} className={cn("rounded p-0", tone(v))}>
                        <input
                          aria-label={`${g} · ${d}`}
                          inputMode="decimal"
                          value={draft[`${e}:${j}`] ?? (v === 0 ? "0" : formatPoints(v))}
                          onChange={(ev) => setDraft((prev) => ({ ...prev, [`${e}:${j}`]: ev.target.value }))}
                          onBlur={() => commitCell(e, j)}
                          onKeyDown={(ev) => {
                            if (ev.key === "Enter") (ev.target as HTMLInputElement).blur();
                            if (ev.key === "Escape") setDraft((prev) => without(prev, `${e}:${j}`));
                          }}
                          className="w-full bg-transparent px-1 py-0.5 text-center tabular-nums focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                          data-key={key}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="space-y-1">
            <p className="text-[11px] text-muted-foreground">What each Exposure grade means on this ladder (shown in the act&rsquo;s card):</p>
            {EXPOSURE_GRADES.map((g, e) => (
              <label key={g} className="flex items-center gap-2 text-[11px]">
                <span className="w-24 shrink-0 text-muted-foreground">{g}</span>
                <input
                  defaultValue={anchors[e]}
                  aria-label={`${ladder.name}: what ${g} means`}
                  onBlur={(ev) => {
                    const next = anchors.map((a, i) => (i === e ? ev.target.value : a));
                    if (next[e]!.trim() !== anchors[e]!.trim()) run(() => updateIntensityLadderAction(ladder.id, { exposureAnchors: next }));
                  }}
                  className="min-w-0 flex-1 rounded border border-white/15 bg-background/60 px-1.5 py-0.5 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                />
              </label>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
