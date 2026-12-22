"use client";

import { cellDone, CORE_LEVELS, coreCell, coverage, PORT_LABEL, PORT_NAMES, type Port } from "@/lib/scale-coverage";
import { cn } from "@/lib/utils";

export type CalibrationCoverageProps = {
  /** the levels of every placed photo, as set so far */
  placed: Record<string, number>[];
  /** a click on a cell or target narrows the photo strip to the photos in it */
  onSelect?: (sel: CoverageSelection | null) => void;
  selectedKey?: string | null;
};

export type CoverageSelection = { key: string; label: string; test: (l: Record<string, number>) => boolean };

const tone = (have: number, want: number) =>
  have >= want ? "border-emerald-400/40 bg-emerald-500/15" : have > 0 ? "border-amber-400/40 bg-amber-500/10" : "border-white/15 bg-white/5";

// What round 4 asks for (v2.1, 2026-12-21): the core grids VP × Z and VA × Z — two photos per cell, one of little and
// one of much commitment — and the further targets, each with have / want, counted from the levels set on the page. Green done,
// amber started, grey still missing.
export function CalibrationCoverage({ placed, onSelect, selectedKey }: CalibrationCoverageProps) {
  const pick = (sel: CoverageSelection) => onSelect?.(selectedKey === sel.key ? null : sel);
  const ring = (key: string) => (selectedKey === key ? "ring-2 ring-sky-400" : "");
  const c = coverage(placed);
  const groups = [...new Set(c.targets.map((t) => t.group))];
  return (
    <section aria-label="What the calibration asks for" className="bg-card/50 space-y-3 rounded-2xl border border-white/15 p-4" data-testid="calibration-coverage">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Wanted photos</h2>
        <p className="text-muted-foreground text-xs tabular-nums">{c.photos} photos · {c.withLevels} with levels set</p>
      </div>
      <div className="grid gap-4 xl:grid-cols-[auto_minmax(0,1fr)]">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-4">
            {(["VP", "VA"] as Port[]).map((port) => (
              <div key={port} className="overflow-x-auto">
                <table className="text-xs tabular-nums">
                  <thead>
                    <tr className="text-muted-foreground">
                      <th className="pr-2 text-left font-normal">{port} {PORT_LABEL[port]}</th>
                      <th className="px-1 font-normal">Z low (0–2)</th>
                      <th className="px-1 font-normal">Z high (3–5)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {CORE_LEVELS[port].map((v) => (
                      <tr key={v}>
                        <td className="text-muted-foreground py-0.5 pr-2 whitespace-nowrap"><span className="font-mono">{v}</span> {PORT_NAMES[port][v]}</td>
                        {[false, true].map((high) => {
                          const cell = c.core.find((x) => x.port === port && x.v === v && x.high === high)!;
                          return (
                            <td key={String(high)} className="px-1 py-0.5">
                              <button
                                type="button"
                                onClick={() => pick({ key: `${port}${v}-${high ? "high" : "low"}`, label: `${port} ${v} ${PORT_NAMES[port][v]} · Z ${high ? "high" : "low"}`, test: coreCell(port, v, high) })}
                                aria-pressed={selectedKey === `${port}${v}-${high ? "high" : "low"}`}
                                data-testid={`coverage-${port}${v}-${high ? "high" : "low"}`}
                                title={`${cell.n} of 2 · commitment low ${cell.mLow} · high ${cell.mHigh} — show these photos`}
                                className={cn("inline-flex min-w-[5.5rem] items-center justify-between gap-1 rounded-md border px-1.5 py-0.5 transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:outline-none", cellDone(cell) ? tone(2, 2) : tone(cell.n, 2), ring(`${port}${v}-${high ? "high" : "low"}`))}
                              >
                                <span>{cell.n}/2</span>
                                <span className="text-muted-foreground">M {cell.mLow}·{cell.mHigh}</span>
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
          <p className="text-muted-foreground text-[11px]">Each cell: two photos, one of little (M 0–1) and one of much commitment (M 2–3). One woman alone.</p>
        </div>
        <div className="grid min-w-0 gap-2 sm:grid-cols-2">
          {groups.map((g) => (
            <div key={g} className="min-w-0 space-y-1">
              <h3 className="text-muted-foreground text-[11px] tracking-wide uppercase">{g}</h3>
              <ul className="space-y-1">
                {c.targets.filter((t) => t.group === g).map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => pick({ key: t.id, label: `${g}: ${t.label}`, test: t.test })}
                      aria-pressed={selectedKey === t.id}
                      data-testid={`coverage-${t.id}`}
                      title="Show these photos"
                      className={cn("flex w-full items-center justify-between gap-2 rounded-md border px-2 py-0.5 text-left text-xs transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:outline-none", tone(t.have, t.want), ring(t.id))}
                    >
                      <span className="min-w-0 truncate">{t.label}</span>
                      <span className="shrink-0 tabular-nums">{t.have}/{t.want}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
