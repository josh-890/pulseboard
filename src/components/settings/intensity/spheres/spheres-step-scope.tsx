"use client";

import { cn } from "@/lib/utils";

export type SpheresStepScopeProps = {
  steps: { id: string; code: string; name: string }[];
  /** The chosen step ids; empty = every step */
  value: string[];
  label: string;
  onChange: (ids: string[]) => void;
};

const toggle = (on: boolean) =>
  cn("rounded-md border px-1.5 py-0.5 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    on ? "border-primary/60 bg-primary/20 font-semibold text-foreground" : "border-muted-foreground/30 text-muted-foreground hover:bg-muted/50 hover:text-foreground");

// Which steps something applies on (S2c, 2026-12-14): "every step" or a choice of the strand's steps by code.
export function SpheresStepScope({ steps, value, label, onChange }: SpheresStepScopeProps) {
  const flip = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="flex flex-wrap items-center gap-0.5" role="group" aria-label={`Steps of ${label}`}>
      <button type="button" aria-pressed={value.length === 0} onClick={() => value.length && onChange([])} className={toggle(value.length === 0)}>every step</button>
      {steps.map((s) => (
        <button key={s.id} type="button" title={s.name} aria-pressed={value.includes(s.id)} onClick={() => flip(s.id)} className={toggle(value.includes(s.id))}>{s.code}</button>
      ))}
    </div>
  );
}
