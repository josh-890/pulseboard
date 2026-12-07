"use client";

import { useEffect, useRef, useState } from "react";
import { parseHalfStep } from "@/lib/intensity-spheres-editor";
import { cn } from "@/lib/utils";

export type SpheresValueInputProps = {
  value: number | null;
  label: string;
  /** An empty field means "—": the role does not exist here, no limit … */
  allowNull?: boolean;
  allowNegative?: boolean;
  /** Whole numbers only (limits) */
  whole?: boolean;
  prefix?: string;
  /** The largest value (default 10 — the scale); a diameter in cm goes higher */
  max?: number;
  onCommit: (value: number | null) => Promise<unknown>;
  className?: string;
};

const show = (v: number | null) => (v == null ? "" : String(v));

// A value of the catalogue in 0.5 steps, saved on Enter or blur — once, so a change recomputes the values once;
// Escape puts the old value back. Empty = "—" where that is allowed.
export function SpheresValueInput({ value, label, allowNull, allowNegative, whole, prefix, max, onCommit, className }: SpheresValueInputProps) {
  const [text, setText] = useState(show(value));
  const [busy, setBusy] = useState(false);
  const cancelled = useRef(false);
  useEffect(() => setText(show(value)), [value]);

  const parse = (t: string) => {
    const n = parseHalfStep(t, { allowNull, allowNegative, max });
    return n !== undefined && whole && n != null && !Number.isInteger(n) ? undefined : n;
  };
  const invalid = parse(text) === undefined;

  async function commit() {
    const next = parse(text);
    if (next === undefined) {
      setText(show(value));
      return;
    }
    if (next === value) return;
    setBusy(true);
    try {
      await onCommit(next);
    } catch {
      setText(show(value));
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className={cn("inline-flex shrink-0 items-center gap-0.5", className)}>
      {prefix && <span className="text-xs text-muted-foreground" aria-hidden="true">{prefix}</span>}
      <input
        type="text"
        inputMode="decimal"
        value={text}
        placeholder={allowNull ? "—" : undefined}
        aria-label={label}
        title={allowNull ? `${label} — empty for none` : label}
        aria-invalid={invalid || undefined}
        aria-busy={busy || undefined}
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={() => {
          if (cancelled.current) {
            cancelled.current = false;
            return;
          }
          void commit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            cancelled.current = true;
            setText(show(value));
            e.currentTarget.blur();
          }
        }}
        className="h-7 w-12 rounded-md border border-white/15 bg-muted/30 px-1.5 text-right text-sm font-semibold tabular-nums placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-ring aria-[busy]:opacity-60 aria-[invalid]:border-destructive"
      />
    </span>
  );
}
