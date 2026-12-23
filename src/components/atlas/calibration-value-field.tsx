"use client";

import { useState } from "react";

export type CalibrationValueFieldProps = {
  value: number | null;
  /** the new value (0 … 10, one decimal) */
  onCommit: (value: number) => void;
  disabled?: boolean;
  label: string;
  testId: string;
};

const round = (v: number) => Math.round(Math.max(0, Math.min(10, v)) * 10) / 10;

// A category's value typed in place (the workbench, 2026-12-23): type and Enter (or leave the field), ↑/↓ 0.1 and with
// Shift 0.5 at once; Esc drops the draft. Each change is a placement through the category's reference photo.
export function CalibrationValueField({ value, onCommit, disabled, label, testId }: CalibrationValueFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const keep = () => {
    if (draft == null) return;
    const v = Number(draft.replace(",", "."));
    setDraft(null);
    if (draft.trim() !== "" && Number.isFinite(v) && round(v) !== value) onCommit(round(v));
  };
  return (
    <input value={draft ?? (value == null ? "" : value.toFixed(1))} placeholder="—" inputMode="decimal" disabled={disabled || value == null} aria-label={label} title="Type a value, or ↑/↓ (Shift: 0.5)"
      onChange={(e) => setDraft(e.target.value)} onBlur={keep} onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.preventDefault(); keep(); }
        else if (e.key === "Escape" && draft != null) { e.preventDefault(); e.stopPropagation(); setDraft(null); }
        else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && value != null) {
          e.preventDefault();
          setDraft(null);
          const v = round(value + (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 0.5 : 0.1));
          if (v !== value) onCommit(v);
        }
      }}
      data-testid={testId}
      className="bg-card w-12 rounded-md border border-border px-1 py-0.5 text-center text-sm font-medium tabular-nums focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none disabled:opacity-40" />
  );
}
