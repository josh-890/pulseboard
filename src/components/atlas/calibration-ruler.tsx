"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

export type CalibrationRulerProps = {
  /** the boundaries as landmarks, on 0 … 10 */
  landmarks: { label: string; value: number }[];
  /** the value set so far, or null (nothing set yet) */
  value: number | null;
  disabled?: boolean;
  onChange: (value: number) => void;
  /** Enter on the ruler */
  onCommit: () => void;
};

const clamp = (v: number) => Math.min(10, Math.max(0, Math.round(v * 10) / 10));
const pct = (v: number) => `${v * 10}%`;

// The ruler of round 4 (v2, 2026-12-21): 0 … 10 with the boundaries as landmarks; a click or the arrow keys set the
// value (←/→ 0.1, Shift 0.5, Home/End the ends), Enter takes it. The labels stagger over three rows so neighbours stay
// readable. Nothing is preset — the first arrow press starts in the middle.
export function CalibrationRuler({ landmarks, value, disabled, onChange, onCommit }: CalibrationRulerProps) {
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
      <div className="relative h-14" aria-hidden="true">
        {sorted.map((l, i) => (
          <span
            key={l.label}
            className={cn(
              "text-muted-foreground absolute max-w-[7.5rem] truncate text-[11px] leading-tight",
              l.value >= 9.5 ? "-translate-x-full" : l.value <= 0.5 ? "" : "-translate-x-1/2",
            )}
            style={{ left: pct(l.value), top: `${(i % 3) * 1.05}rem` }}
            title={`${l.label} ${l.value.toFixed(1)}`}
          >
            {l.label} <span className="tabular-nums opacity-70">{l.value.toFixed(1)}</span>
          </span>
        ))}
      </div>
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
        {value != null && (
          <span className="absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-rose-500 shadow-md transition-[left] duration-150 motion-reduce:transition-none" style={{ left: pct(value) }} />
        )}
      </div>
      <div className="text-muted-foreground flex justify-between text-[11px] tabular-nums" aria-hidden="true">
        {Array.from({ length: 11 }, (_, i) => <span key={i}>{i}</span>)}
      </div>
    </div>
  );
}
