"use client";

import type { SpheresCatalog, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import { stepValueFor } from "@/lib/intensity-spheres";
import { intensityColor } from "@/lib/intensity";
import { stackRows } from "@/lib/spheres-map";
import { cn } from "@/lib/utils";

export type StrandScaleRole = "SELF" | "RECEIVES" | "GIVES";

export type SpheresStrandScaleProps = {
  strand: SpheresStrand;
  boundaries: SpheresCatalog["boundaries"];
  max: number;
  role: StrandScaleRole;
  onRole: (role: StrandScaleRole) => void;
  openId: string | null;
  onOpen: (stepId: string) => void;
};

const ROLES: { id: StrandScaleRole; label: string }[] = [
  { id: "SELF", label: "Self" },
  { id: "RECEIVES", label: "Receives" },
  { id: "GIVES", label: "Gives" },
];
const ROW = 14;

// The strand on the scale (2026-12-08): its steps as points for the role chosen, the sphere's boundaries dashed —
// are the distances right? A point opens its step below.
export function SpheresStrandScale({ strand, boundaries, max, role, onRole, openId, onOpen }: SpheresStrandScaleProps) {
  const pct = (v: number) => (Math.max(0, Math.min(max, v)) / max) * 100;
  const own = boundaries.filter((b) => b.sphere === strand.sphere);
  const points = strand.steps.map((s) => {
    const v = strand.kind === "OPENINGS" ? (role === "RECEIVES" ? s.valueReceives : null) : stepValueFor(s, role);
    return { step: s, value: v, at: v ?? s.valueSelf ?? s.valueReceives ?? s.valueGives ?? 0 };
  });
  const rows = stackRows(points, (p) => pct(p.at), (p) => p.step.code.length * 1.4 + 2.5);
  const nRows = Math.max(1, ...rows.map((r) => r.row + 1));
  const dotTop = nRows * ROW + 2;

  return (
    <div className="space-y-2 rounded-lg border border-white/10 p-3" data-testid="strand-scale">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-white/15 p-0.5" role="radiogroup" aria-label="Role on the scale">
          {ROLES.map((r) => (
            <button key={r.id} type="button" role="radio" aria-checked={role === r.id} onClick={() => onRole(r.id)}
              className={cn("rounded-md px-2.5 py-0.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                role === r.id ? "bg-primary/20 font-semibold text-foreground" : "text-muted-foreground hover:bg-white/10 hover:text-foreground")}>
              {r.label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-muted-foreground">Dashed: the sphere&rsquo;s boundaries. A point opens its step.</span>
      </div>
      <div className="overflow-x-auto px-4">
        <div className="relative min-w-[520px]" style={{ height: dotTop + 46 }}>
          {/* axis */}
          {Array.from({ length: max + 1 }, (_, t) => (
            <span key={t} aria-hidden="true" className="absolute -translate-x-1/2 text-[10px] tabular-nums text-muted-foreground" style={{ left: `${pct(t)}%`, top: dotTop + 32 }}>{t}</span>
          ))}
          <span aria-hidden="true" className="absolute inset-x-0 h-px bg-muted-foreground/25" style={{ top: dotTop + 6 }} />
          {own.map((b, i) => (
            <span key={b.id} title={`S${i + 1} ${b.title} · ${b.value}`} className="absolute w-0 border-l border-dashed border-muted-foreground/40"
              style={{ left: `${pct(b.value)}%`, top: dotTop - 6, height: 24 }}>
              <span className="absolute -translate-x-1/2 text-[9px] font-medium text-muted-foreground" style={{ top: 22 }}>S{i + 1}</span>
            </span>
          ))}
          {rows.map(({ item: p, row }) => {
            const faded = p.value == null;
            const isOpen = openId === p.step.id;
            return (
              <div key={p.step.id}>
                <span aria-hidden="true" className={cn("absolute -translate-x-1/2 whitespace-nowrap text-[11px] leading-[14px]", faded ? "text-muted-foreground/50" : isOpen ? "font-semibold text-foreground" : "text-muted-foreground")}
                  style={{ left: `${pct(p.at)}%`, top: (nRows - 1 - row) * ROW }}>
                  {p.step.code}
                </span>
                <button type="button" onClick={() => onOpen(p.step.id)} aria-label={`${p.step.code} ${p.step.name}${faded ? " — not for this role" : ` · ${p.value}`}`}
                  title={`${p.step.code} ${p.step.name}${faded ? " — not for this role" : ` · ${p.value}`}`}
                  className="absolute flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  style={{ left: `${pct(p.at)}%`, top: dotTop - 6 }}>
                  <span className={cn("block h-3 w-3 rounded-full ring-2 ring-background transition-transform duration-150 motion-reduce:transition-none",
                    faded && "border border-dashed border-muted-foreground/60 bg-transparent ring-0", isOpen && "scale-125 outline outline-2 outline-offset-1 outline-foreground")}
                    style={faded ? undefined : { backgroundColor: intensityColor(p.at, max) }} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
