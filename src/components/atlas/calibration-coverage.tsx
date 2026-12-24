"use client";

import { cellAsked, cellDone, CORE_LEVELS, CORE_Z, coreCell, coverage, outsideCore, PORT_LABEL, PORT_NAMES, Z_NAMES, type Port } from "@/lib/scale-coverage";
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
// amber started, grey still missing. Since 2026-12-24 the columns are Z3 · Z4 · Z5, each asked only up to the stage that
// pose can reach (— beyond); photos graded outside the core (beyond their Z, or by the way at Z ≤ 2) are counted apart.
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
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 min-[1800px]:grid-cols-[auto_minmax(0,1fr)]">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-4">
            {(["VP", "VA"] as Port[]).map((port) => (
              <div key={port} className="max-w-full overflow-x-auto">
                <table className="text-xs tabular-nums">
                  <thead>
                    <tr className="text-muted-foreground">
                      <th className="pr-2 text-left font-normal">{port} {PORT_LABEL[port]}</th>
                      {CORE_Z.map((z) => <th key={z} className="px-1 font-normal">Z{z} {Z_NAMES[z]}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {CORE_LEVELS[port].map((v) => (
                      <tr key={v}>
                        <td className="text-muted-foreground py-0.5 pr-2 whitespace-nowrap"><span className="font-mono">{v}</span> {PORT_NAMES[port][v]}</td>
                        {CORE_Z.map((z) => {
                          if (!cellAsked(port, v, z)) return <td key={z} className="text-muted-foreground px-1 py-0.5 text-center" title={`Does not occur: Z${z} does not reach ${port} ${v}`} data-testid={`coverage-${port}${v}-Z${z}`} data-asked="false">—</td>;
                          const cell = c.core.find((x) => x.port === port && x.v === v && x.z === z)!;
                          const key = `${port}${v}-Z${z}`;
                          return (
                            <td key={z} className="px-1 py-0.5">
                              <button
                                type="button"
                                onClick={() => pick({ key, label: `${port} ${v} ${PORT_NAMES[port][v]} · Z${z} ${Z_NAMES[z]}`, test: coreCell(port, v, z) })}
                                aria-pressed={selectedKey === key}
                                data-testid={`coverage-${key}`}
                                title={`${cell.n} of 2 · commitment low ${cell.mLow} · high ${cell.mHigh} — show these photos`}
                                className={cn("inline-flex min-w-[5.5rem] items-center justify-between gap-1 rounded-md border px-1.5 py-0.5 transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:outline-none", cellDone(cell) ? tone(2, 2) : tone(cell.n, 2), ring(key))}
                              >
                                <span>{cell.n}/2</span>
                                <span className="text-muted-foreground">M {cell.mLow}·{cell.mHigh}</span>
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    {c.outside[port] > 0 && (
                      <tr>
                        <td colSpan={1 + CORE_Z.length} className="pt-1">
                          <button type="button" onClick={() => pick({ key: `${port}-outside`, label: `${port} outside the core`, test: outsideCore(port) })}
                            aria-pressed={selectedKey === `${port}-outside`} data-testid={`coverage-${port}-outside`}
                            title="Graded beyond what its Z reaches, or seen only by the way (Z ≤ 2, no strain) — show these photos"
                            className={cn("rounded-md border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 text-amber-700 transition-colors hover:bg-amber-500/20 focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:outline-none dark:text-amber-200", ring(`${port}-outside`))}>
                            ⚠ outside the core: {c.outside[port]}
                          </button>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
          <p className="text-muted-foreground text-[11px]">Each cell: two photos, one of little (M 0–1) and one of much commitment (M 2–3). One woman alone. — : that Z does not reach the stage. Z ≤ 2 is no core column (VP / VA 0 there unless something happens).</p>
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
