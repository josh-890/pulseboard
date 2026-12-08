"use client";

import Link from "next/link";
import { Settings2, X } from "lucide-react";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { sphereName } from "@/components/intensity/rating-card/rating-card-model";
import { formatIntensity, intensityCap } from "@/lib/intensity";
import type { SpheresCatalog, SpheresStep, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import type { MapRole, ReachPart, StepReach } from "@/lib/spheres-map";

export type SpheresMapSelection = { kind: "step" | "preset"; id: string };
export type SpheresMapStep = { step: SpheresStep; strand: SpheresStrand; reach: StepReach; at: number };
export type SpheresMapPreset = { id: string; name: string; strandId: string; value: number; parts: string[]; role: string };

export type SpheresMapPanelProps = {
  catalog: SpheresCatalog;
  max: number;
  role: MapRole;
  withMan: boolean;
  step: SpheresMapStep | null;
  preset: SpheresMapPreset | null;
  onClose: () => void;
};

const ROLE_LABEL: Record<string, string> = { SELF: "self", RECEIVES: "receives", GIVES: "gives", BOTH: "both" };
const sgn = (v: number) => (v > 0 ? `+${formatIntensity(v)}` : v < 0 ? `−${formatIntensity(-v)}` : "±0");

function PartRows({ parts, scale }: { parts: ReachPart[]; scale: number }) {
  return (
    <ul className="space-y-1">
      {parts.map((p, i) => (
        <li key={i} className="grid grid-cols-[1fr_auto] items-center gap-x-2 text-xs">
          <span className="min-w-0">
            <span className="block truncate" title={p.label}>{p.label}</span>
            {p.note && <span className="block text-[10px] text-muted-foreground">{p.note}</span>}
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1.5 rounded-full bg-primary/60" style={{ width: `${Math.max(2, (Math.abs(p.points) / scale) * 64)}px` }} />
            <span className="w-9 text-right tabular-nums">{sgn(p.points)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

// The side of the spheres map: how the chosen step's value is built for the role shown, or what a preset sets.
export function SpheresMapPanel({ catalog, max, role, withMan, step, preset, onClose }: SpheresMapPanelProps) {
  const shell = "glass rounded-xl p-4 lg:sticky lg:top-4 lg:self-start";
  if (!step && !preset) {
    return (
      <aside className={shell} aria-label="Details" data-testid="spheres-map-panel">
        <p className="text-sm text-muted-foreground">
          Click a step or a preset to see how its value is built. The line after a step shows how far its strand&rsquo;s
          modifiers can carry it for the role chosen above.
        </p>
      </aside>
    );
  }

  const strand = step?.strand ?? catalog.strands.find((s) => s.id === preset!.strandId) ?? null;
  const editHref = strand ? `/settings/catalogs/intensity?part=${strand.id}&tab=${preset ? "presets" : "steps"}` : "/settings/catalogs/intensity";
  const head = (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
          {strand ? `${sphereName(strand.sphere)} · ${strand.name}` : ""}
        </p>
        <h2 className="text-base font-semibold leading-tight">
          {step ? `${step.step.code} ${step.step.name}` : preset!.name}
        </h2>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="rounded-md p-1 text-muted-foreground transition-colors duration-150 hover:bg-white/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
  const edit = (
    <Link
      href={editHref}
      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Settings2 size={13} aria-hidden="true" /> Edit in the catalogue
    </Link>
  );

  if (preset) {
    return (
      <aside className={`${shell} space-y-3`} aria-label="Preset details" data-testid="spheres-map-panel">
        {head}
        <div className="flex items-center gap-2 text-sm">
          <IntensityValue value={preset.value} max={max} />
          <span className="text-muted-foreground">for the first woman ({ROLE_LABEL[preset.role] ?? preset.role}), without extras or signs</span>
        </div>
        <ul className="space-y-0.5 text-xs">
          {preset.parts.map((p, i) => <li key={i} className="tabular-nums">{p}</li>)}
        </ul>
        {edit}
      </aside>
    );
  }

  const s = step!;
  const { reach } = s;
  const scale = Math.max(1, ...[...reach.parts, ...reach.lowers, ...reach.people].map((p) => Math.abs(p.points)));
  const values: [string, number | null][] = [
    ["Self", s.step.valueSelf],
    ["Receives", s.step.valueReceives],
    ["Gives", s.step.valueGives],
  ];
  return (
    <aside className={`${shell} space-y-3`} aria-label="Step details" data-testid="spheres-map-panel">
      {head}
      {s.step.description && <p className="text-xs text-muted-foreground">{s.step.description}</p>}
      <dl className="grid grid-cols-3 gap-2 text-center text-[11px]">
        {values.map(([label, v]) => (
          <div key={label} className="space-y-1">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="flex justify-center"><IntensityValue value={v} max={max} className="text-xs" /></dd>
          </div>
        ))}
      </dl>
      {(s.step.manBonus > 0 || s.step.boundary) && (
        <p className="text-[11px] text-muted-foreground">
          {s.step.manBonus > 0 && <>A man among the others {sgn(s.step.manBonus)}. </>}
          {s.step.boundary && <>Crosses <span className="text-foreground">{s.step.boundary.title}</span> ({formatIntensity(s.step.boundary.value)}).</>}
        </p>
      )}

      {reach.base == null ? (
        <p className="text-xs text-muted-foreground">This step has no value for &ldquo;{ROLE_LABEL[role]}&rdquo;.</p>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">Base for {ROLE_LABEL[role]}{withMan && role !== "SELF" ? " with a man" : ""}</span>
            <IntensityValue value={reach.base} max={max} className="text-xs" />
          </div>
          {reach.parts.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Raised by</p>
              <PartRows parts={reach.parts} scale={scale} />
            </div>
          )}
          <div className="flex items-center justify-between border-t border-white/10 pt-2 text-xs">
            <span className="font-medium">Up to</span>
            <IntensityValue value={reach.top} max={max} className="text-xs" />
          </div>
          {reach.lowers.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Lowered by</p>
              <PartRows parts={reach.lowers} scale={scale} />
            </div>
          )}
          {reach.people.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">On top, by the people</p>
              <PartRows parts={reach.people} scale={scale} />
            </div>
          )}
          <p className="text-[10px] text-muted-foreground">Each modifier at its highest option; signs, extras and the Abuse frame come on top. Capped at {formatIntensity(intensityCap(max))}.</p>
        </div>
      )}
      {edit}
    </aside>
  );
}
