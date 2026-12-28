"use client";

import type { ScaleAttributeView } from "@/lib/scale-calibration";
import type { Suggestion } from "@/lib/scale-suggestion";
import { cn } from "@/lib/utils";

export type SuggestionNeighbour = { id: string; name: string; value: number; differs: string[] };

export type CalibrationSuggestionProps = {
  suggestion: Suggestion | null;
  /** the fit is being computed */
  loading: boolean;
  /** no model possible (nothing judged, no Control) or the request failed */
  unavailable?: string | null;
  neighbours: SuggestionNeighbour[];
  attributes: ScaleAttributeView[];
  meta: { rms: number | null; points: number; judgments: number } | null;
  className?: string;
};

// The suggested value (2026-12-27, "from two sides"): the model's band with what each set level is worth alone — axes the
// fit cannot weigh yet marked open — and the nearest placed categories by their axes. Teal throughout (the ruler draws
// the same band and ▲); never the user's value, which stays rose.
export function CalibrationSuggestion({ suggestion, loading, unavailable, neighbours, attributes, meta, className }: CalibrationSuggestionProps) {
  const levelName = (key: string, o: number) => attributes.find((a) => a.key === key)?.levels.find((l) => l.ordinal === o)?.name.split(/[:(]/)[0]!.trim() ?? `${o}`;
  const counted = suggestion?.parts.filter((p) => !p.open) ?? [];
  const open = suggestion?.parts.filter((p) => p.open) ?? [];
  return (
    <div className={cn("space-y-1 rounded-lg border border-teal-500/30 bg-teal-500/5 px-2.5 py-1.5 text-xs", className)} data-testid="calibration-suggestion">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-medium text-teal-700 dark:text-teal-300">Suggestion</span>
        {suggestion ? (
          <>
            <span className="text-sm font-semibold tabular-nums text-teal-700 dark:text-teal-300" data-testid="calibration-suggestion-value">{suggestion.value.toFixed(1)}</span>
            <span className="text-muted-foreground tabular-nums">({suggestion.low.toFixed(1)} – {suggestion.high.toFixed(1)})</span>
          </>
        ) : (
          <span className="text-muted-foreground">{loading ? "computing …" : unavailable ?? "set the axes first"}</span>
        )}
        {loading && suggestion && <span className="text-muted-foreground">· updating …</span>}
      </p>
      {suggestion && (
        <p className="text-muted-foreground" data-testid="calibration-suggestion-parts">
          {counted.map((p, i) => (
            <span key={p.key}>{i > 0 && " · "}<span className="text-foreground font-mono">{p.key}</span> {p.key === "G×X" ? "" : `${levelName(p.key, p.ordinal)} `}<span className="tabular-nums">{p.alone.toFixed(1)}</span></span>
          ))}
          {open.length > 0 && (
            <span className="text-amber-700 dark:text-amber-300" data-testid="calibration-suggestion-open">{counted.length ? " · " : ""}{open.map((p) => p.key).join(", ")} still open (too few data to weigh)</span>
          )}
        </p>
      )}
      {neighbours.length > 0 && (
        <p className="text-muted-foreground" data-testid="calibration-suggestion-neighbours">
          <span className="text-teal-700 dark:text-teal-300">▲ nearest:</span>{" "}
          {neighbours.map((n, i) => (
            <span key={n.id}>{i > 0 && " · "}<span className="text-foreground">{n.name}</span> <span className="tabular-nums">{n.value.toFixed(1)}</span> {n.differs.length ? `≠ ${n.differs.join(" ")}` : "= all"}</span>
          ))}
        </p>
      )}
      {suggestion && meta && (
        <p className="text-muted-foreground/80 text-[11px]">
          each level alone; together they saturate, not add · the model misses your values by ±{(meta.rms ?? 0).toFixed(1)} on average · from {meta.judgments} judgments and {meta.points} placed
        </p>
      )}
    </div>
  );
}
