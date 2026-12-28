"use client";

import { useOpenPhoto } from "@/components/atlas/calibration-photo-viewer";
import { useRef } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type CalibrationRulerProps = {
  /** the boundaries as landmarks, on 0 … 10 — with what kind of action each marks and its levels, shown on hover */
  landmarks: { label: string; value: number; help?: string; short?: string }[];
  /** the value set so far, or null (nothing set yet) */
  value: number | null;
  disabled?: boolean;
  onChange: (value: number) => void;
  /** Enter on the ruler */
  onCommit: () => void;
  /** the photos placed so far, grouped by value — hover or focus shows them, a click opens one */
  markers?: RulerMarker[];
  onPick?: (profileId: string) => void;
  /** the model's suggestion (2026-12-27): its value and band, drawn teal in the track */
  suggestion?: { value: number; low: number; high: number } | null;
  /** the nearest placed categories by their axes — teal ▲ under the track */
  neighbours?: { id: string; name: string; value: number; differs: string[] }[];
};

export type RulerMarker = { value: number; items: { profileId: string; thumb: string | null; short: string; value: number }[] };

const clamp = (v: number) => Math.min(10, Math.max(0, Math.round(v * 10) / 10));
const pct = (v: number) => `${v * 10}%`;

// The ruler of round 4 (v2, 2026-12-21): 0 … 10 with the boundaries as landmarks; a click or the arrow keys set the
// value (←/→ 0.1, Shift 0.5, Home/End the ends), Enter takes it. The labels stagger over three rows so neighbours stay
// readable. Nothing is preset — the first arrow press starts in the middle. Below the track the photos placed so far
// stay as markers; hovering one shows its photos (2026-12-21).
export function CalibrationRuler({ landmarks, value, disabled, onChange, onCommit, markers, onPick, suggestion, neighbours }: CalibrationRulerProps) {
  const openPhoto = useOpenPhoto();
  const track = useRef<HTMLDivElement>(null);
  const sorted = [...landmarks].sort((a, b) => a.value - b.value);
  const set = (clientX: number) => {
    const r = track.current?.getBoundingClientRect();
    if (!r || disabled) return;
    onChange(clamp(((clientX - r.left) / r.width) * 10));
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const step = e.shiftKey ? 0.5 : 0.1;
    const from = value ?? 5;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); onChange(clamp(value == null ? from : from + step)); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); onChange(clamp(value == null ? from : from - step)); }
    else if (e.key === "Home") { e.preventDefault(); onChange(0); }
    else if (e.key === "End") { e.preventDefault(); onChange(10); }
    else if (e.key === "Enter" && value != null) { e.preventDefault(); onCommit(); }
  };
  return (
    <div className="space-y-1 select-none">
      <TooltipProvider delayDuration={250}>
        <div className="relative h-14">
          {sorted.map((l, i) => (
            <Tooltip key={l.label}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="calibration-landmark"
                  className={cn(
                    "text-muted-foreground hover:text-foreground absolute max-w-[7.5rem] cursor-help truncate text-[11px] leading-tight transition-colors",
                    l.value >= 9.5 ? "-translate-x-full" : l.value <= 0.5 ? "" : "-translate-x-1/2",
                  )}
                  style={{ left: pct(l.value), top: `${(i % 3) * 1.05}rem` }}
                >
                  {l.label} <span className="tabular-nums opacity-70">{l.value.toFixed(1)}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={6} className="bg-card text-foreground max-w-xs space-y-1 border border-white/20 p-3 text-left text-xs shadow-xl" data-testid="calibration-landmark-help">
                <p className="text-sm font-semibold">{l.label} <span className="text-muted-foreground font-normal tabular-nums">{l.value.toFixed(1)}</span></p>
                {l.help && <p>{l.help}</p>}
                {l.short && <p className="text-muted-foreground font-mono">{l.short}</p>}
                <p className="text-muted-foreground">A landmark, not a floor — an act of this kind lands where its levels put it.</p>
              </TooltipContent>
            </Tooltip>
          ))}
        </div>
      </TooltipProvider>
      <div
        ref={track}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label="Value on the scale"
        aria-valuemin={0}
        aria-valuemax={10}
        aria-valuenow={value ?? undefined}
        aria-valuetext={value == null ? "not set" : value.toFixed(1)}
        aria-disabled={disabled}
        data-testid="calibration-ruler"
        onClick={(e) => set(e.clientX)}
        onKeyDown={onKey}
        className={cn(
          "relative h-10 cursor-pointer rounded-lg border border-white/20 bg-gradient-to-r from-rose-500/5 via-rose-500/15 to-rose-500/35 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none",
          disabled && "cursor-not-allowed opacity-60",
        )}
      >
        {sorted.map((l) => (
          <span key={l.label} className="bg-foreground/40 absolute top-0 h-full w-px" style={{ left: pct(l.value) }} />
        ))}
        {suggestion && (
          <span aria-hidden="true" data-testid="calibration-suggestion-band" className="pointer-events-none absolute inset-y-1 rounded-md border border-teal-500/60 bg-teal-400/25 dark:border-teal-300/60 dark:bg-teal-300/20"
            style={{ left: pct(Math.min(10, suggestion.low)), width: pct(Math.max(0.1, Math.min(10, suggestion.high) - Math.min(10, suggestion.low))) }}>
          </span>
        )}
        {suggestion && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-teal-600 dark:bg-teal-300" style={{ left: pct(Math.min(10, suggestion.value)) }} />}
        {value != null && (
          <span className="absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-rose-500 shadow-md transition-[left] duration-150 motion-reduce:transition-none" style={{ left: pct(value) }} />
        )}
      </div>
      {!!neighbours?.length && (
        <div className="relative h-4" data-testid="calibration-neighbours">
          {neighbours.map((n) => (
            <span key={n.id} data-testid="calibration-neighbour" data-category={n.id} title={`${n.name} · ${n.value.toFixed(1)}${n.differs.length ? ` · ≠ ${n.differs.join(" ")}` : " · = all axes"}`}
              className="absolute top-0 -translate-x-1/2 text-[11px] leading-none text-teal-700 dark:text-teal-300" style={{ left: pct(Math.min(10, n.value)) }}>▲</span>
          ))}
        </div>
      )}
      {!!markers?.length && (
        <div className="relative h-5" data-testid="calibration-markers">
          {markers.map((m) => (
            <div
              key={m.value}
              className={cn("group absolute top-0 -translate-x-1/2 focus-within:z-20 hover:z-20")}
              style={{ left: pct(m.value) }}
            >
              <button
                type="button"
                aria-label={`${m.items.length} photo${m.items.length === 1 ? "" : "s"} placed at ${m.value.toFixed(1)}`}
                data-testid="calibration-marker"
                className="flex h-4 min-w-4 items-center justify-center rounded-full border border-white/70 bg-sky-500/80 px-1 text-[9px] leading-none text-white tabular-nums shadow-sm transition-transform hover:scale-125 focus-visible:scale-125 focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:outline-none motion-reduce:transition-none"
              >
                {m.items.length > 1 ? m.items.length : ""}
              </button>
              <div
                role="group"
                aria-label={`Photos at ${m.value.toFixed(1)}`}
                data-testid="calibration-marker-photos"
                className={cn(
                  "bg-card/95 absolute top-5 z-30 hidden w-max max-w-[22rem] flex-wrap gap-2 rounded-xl border border-white/20 p-2 shadow-xl backdrop-blur-md group-focus-within:flex group-hover:flex",
                  m.value >= 7.5 ? "right-0" : m.value <= 2.5 ? "left-0" : "left-1/2 -translate-x-1/2",
                )}
              >
                {m.items.map((it) => (
                  <button
                    key={it.profileId}
                    type="button"
                    onClick={() => onPick?.(it.profileId)}
                    onDoubleClick={() => openPhoto(it.profileId, { ids: m.items.map((x) => x.profileId), label: `at ${m.value.toFixed(1)}` })}
                    className="flex w-24 flex-col items-center gap-1 rounded-lg p-1 text-[10px] transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:outline-none"
                    title="Open this photo"
                  >
                    {it.thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element -- local media, already sized variants
                      <img src={it.thumb} alt="" className="h-20 w-full rounded object-cover" />
                    ) : <span className="bg-muted flex h-20 w-full items-center justify-center rounded">vignette</span>}
                    <span className="tabular-nums">{it.value.toFixed(1)}</span>
                    <span className="text-muted-foreground w-full truncate text-center font-mono">{it.short}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="text-muted-foreground flex justify-between text-[11px] tabular-nums" aria-hidden="true">
        {Array.from({ length: 11 }, (_, i) => <span key={i}>{i}</span>)}
      </div>
    </div>
  );
}
