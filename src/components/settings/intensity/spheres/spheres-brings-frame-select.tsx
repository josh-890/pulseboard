"use client";

import type { SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import { cn } from "@/lib/utils";

export type SpheresBringsFrameSelectProps = {
  strands: SpheresStrand[];
  value: string | null;
  /** aria-label */
  label: string;
  onChange: (abuseStepId: string | null) => void;
  className?: string;
};

const SELECT = "h-7 rounded-md border border-muted-foreground/30 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring";

// The abuse frame a verb or a person mark brings at least (S5 Control, 2026-12-15): tie → C0, slap → B1, resists → C2.
// Her frame is the highest of the one set on her and the ones brought, by the frame's value — listed in that order.
export function SpheresBringsFrameSelect({ strands, value, label, onChange, className }: SpheresBringsFrameSelectProps) {
  const steps = strands
    .filter((s) => s.sphere === "ABUSE")
    .flatMap((s) => s.steps.map((t) => ({ ...t, strand: s.name })))
    .sort((a, b) => (a.valueReceives ?? 0) - (b.valueReceives ?? 0));
  return (
    <select className={cn(SELECT, className)} value={value ?? ""} aria-label={label} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">— no frame</option>
      {steps.map((t) => (
        <option key={t.id} value={t.id}>{t.code} {t.name} ({t.strand}{t.valueReceives != null ? ` · ${t.valueReceives}` : ""})</option>
      ))}
    </select>
  );
}
