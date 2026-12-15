"use client";

import { useMemo, useState } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { SpheresMapPanel, type SpheresMapPreset, type SpheresMapSelection, type SpheresMapStep } from "@/components/atlas/spheres-map-panel";
import { applyPreset, presetSample, previewValues, sampleState, sphereName } from "@/components/intensity/rating-card/rating-card-model";
import { useStoredValue } from "@/lib/hooks/use-stored-value";
import { formatIntensity, intensityCap, intensityColor } from "@/lib/intensity";
import { SPHERES, type Sphere } from "@/lib/intensity-spheres";
import type { SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { stackRows, stepReach, type MapRole } from "@/lib/spheres-map";
import { cn } from "@/lib/utils";

export type SpheresMapProps = {
  catalog: SpheresCatalog;
  /** The top of the tenant's scale */
  max: number;
  /** The description templates as references (2026-12-15): her value now (stored), the target, how often used */
  templates?: SpheresMapTemplate[];
};
/** A template on the map: in the lane of the strand its value comes from */
export type SpheresMapTemplate = { id: string; name: string; strand: string; value: number; target: number | null; used: number };

const ROLES: { id: MapRole; label: string; hint: string }[] = [
  { id: "SELF", label: "Self", hint: "She alone, by herself" },
  { id: "RECEIVES", label: "Receives", hint: "Done to her by someone else" },
  { id: "GIVES", label: "Gives", hint: "She does it to someone else" },
];

type MapStep = SpheresMapStep;
type MapPreset = SpheresMapPreset;

// One row of the track: estimated label width in % of the track (the track is at least 560px wide)
const labelWidth = (text: string) => text.length * 1.25 + 3;
const ROW = 14; // px per label row
const DOT_ROW = 18;

// The spheres map (Atlas, grilled 2026-12-08): every strand a lane on the common scale, its steps as points with
// a thin line as far as its modifiers reach, the sphere's boundaries as dashed lines, the presets as named marks
// under their lane and Abuse as a band over the top of the scale. A click opens how the value is built.
export function SpheresMap({ catalog, max, templates = [] }: SpheresMapProps) {
  const cap = intensityCap(max);
  const [role, setRole] = useStoredValue<MapRole>("atlas.spheres.role", "SELF");
  const [man, setMan] = useStoredValue<"on" | "off">("atlas.spheres.man", "off");
  const [presetsShown, setPresetsShown] = useStoredValue<"on" | "off">("atlas.spheres.presets", "on");
  // the templates (2026-12-15): off / all / used / drift
  const [templatesShown, setTemplatesShown] = useStoredValue<"off" | "all" | "used" | "drift">("atlas.spheres.templates", "all");
  const templatesByStrand = useMemo(() => {
    const out = new Map<string, SpheresMapTemplate[]>();
    for (const t of templates) {
      const drift = t.target != null && Math.abs(t.value - t.target) >= 0.1;
      if (templatesShown === "off" || (templatesShown === "used" && !t.used) || (templatesShown === "drift" && !drift)) continue;
      const strand = catalog.strands.find((s) => s.name === t.strand);
      if (!strand) continue;
      out.set(strand.id, [...(out.get(strand.id) ?? []), t]);
    }
    return out;
  }, [templates, templatesShown, catalog.strands]);
  const [selected, setSelected] = useState<SpheresMapSelection | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const withMan = man === "on";
  const pct = (v: number) => (Math.max(0, Math.min(max, v)) / max) * 100;

  const steps = useMemo(() => {
    const out = new Map<string, MapStep[]>();
    for (const strand of catalog.strands) {
      out.set(strand.id, strand.steps.map((step) => {
        const reach = stepReach(catalog, strand, step, role, withMan, cap);
        const at = reach.base ?? step.valueSelf ?? step.valueReceives ?? step.valueGives ?? 0;
        return { step, strand, reach, at };
      }));
    }
    return out;
  }, [catalog, role, withMan, cap]);

  // Each preset at its value for its first woman, as recorded (sample people, no extras or signs)
  const presets = useMemo(() => {
    const ctx = { cap, extrasOf: () => 0, signsOf: () => 0, relationOf: () => 0 };
    const out = new Map<string, MapPreset[]>();
    for (const pr of catalog.presets) {
      try {
        const s = applyPreset(catalog, sampleState(catalog, presetSample(pr.limits, pr.payload), pr.strandId, pr.stepId), pr);
        const v = previewValues(catalog, s, ctx)[0];
        if (!v) continue;
        const list = out.get(pr.strandId) ?? [];
        list.push({ id: pr.id, name: pr.name, strandId: pr.strandId, value: v.value, parts: v.parts, role: v.role });
        out.set(pr.strandId, list);
      } catch {
        // a preset naming something the catalogue no longer has: left off the map
      }
    }
    return out;
  }, [catalog, cap]);

  const abuseStrands = catalog.strands.filter((s) => s.sphere === "ABUSE");
  const abuseSteps = abuseStrands.flatMap((s) => steps.get(s.id) ?? []);
  const abuseFrom = Math.min(...abuseSteps.map((s) => s.at).filter((v) => v > 0), cap);
  const ticks = Array.from({ length: max + 1 }, (_, i) => i);
  const selectedStep = selected?.kind === "step" ? [...steps.values()].flat().find((s) => s.step.id === selected.id) ?? null : null;
  const selectedPreset = selected?.kind === "preset" ? [...presets.values()].flat().find((p) => p.id === selected.id) ?? null : null;

  const lane = (key: string, label: string, sub: string | null, items: MapStep[], lanePresets: MapPreset[], laneTemplates: SpheresMapTemplate[] = []) => {
    const codeRows = stackRows(items, (s) => pct(s.at), (s) => labelWidth(s.step.code));
    const nCode = Math.max(1, ...codeRows.map((r) => r.row + 1));
    const shownPresets = presetsShown === "on" ? lanePresets : [];
    const presetRows = stackRows(shownPresets, (p) => pct(p.value), (p) => labelWidth(p.name), 6);
    const nPreset = shownPresets.length ? Math.max(...presetRows.map((r) => r.row + 1)) : 0;
    const templateRows = stackRows(laneTemplates, (t) => pct(t.value), (t) => labelWidth(t.name) + 2, 6);
    const nTemplate = laneTemplates.length ? Math.max(...templateRows.map((r) => r.row + 1)) : 0;
    const dotTop = nCode * ROW;
    const templateTop = dotTop + DOT_ROW + (nPreset ? 8 + nPreset * ROW : 6);
    const height = templateTop + (nTemplate ? 4 + nTemplate * ROW : 0);
    // the lane's whole reach, faint: its lowest step to the farthest any step reaches
    const live = items.filter((s) => s.reach.base != null);
    const laneFrom = live.length ? Math.min(...live.map((s) => s.at)) : null;
    const laneTo = live.length ? Math.max(...live.map((s) => s.reach.top ?? s.at)) : null;
    return (
      <div key={key} className="grid grid-cols-[8.5rem_1fr] items-stretch border-t border-white/5 first:border-t-0" data-testid="spheres-map-lane">
        <div className="flex flex-col justify-center py-1 pr-3">
          <span className="truncate text-sm font-medium">{label}</span>
          {sub && <span className="truncate text-[11px] text-muted-foreground">{sub}</span>}
        </div>
        <div className="relative" style={{ height }}>
          {laneFrom != null && laneTo != null && laneTo > laneFrom && (
            <span
              aria-hidden="true"
              className="absolute h-0.5 rounded-full bg-muted-foreground/25"
              style={{ left: `${pct(laneFrom)}%`, width: `${pct(laneTo) - pct(laneFrom)}%`, top: dotTop + DOT_ROW / 2 - 1 }}
            />
          )}
          {codeRows.map(({ item: s, row }) => {
            const faded = s.reach.base == null;
            const isSel = selected?.kind === "step" && selected.id === s.step.id;
            const color = intensityColor(s.at, max);
            return (
              <div key={s.step.id}>
                {/* the reach of the step pointed at or chosen: base → as far as the modifiers carry it */}
                {(isSel || hovered === s.step.id) && !faded && s.reach.top != null && s.reach.top > s.at && (
                  <>
                    <span
                      aria-hidden="true"
                      className="absolute h-1 rounded-full"
                      style={{ left: `${pct(s.at)}%`, width: `${pct(s.reach.top) - pct(s.at)}%`, top: dotTop + DOT_ROW / 2 - 2, backgroundColor: intensityColor(s.reach.top, max) }}
                    />
                    <span aria-hidden="true" className="absolute h-3 w-0.5 rounded-full" style={{ left: `calc(${pct(s.reach.top)}% - 1px)`, top: dotTop + DOT_ROW / 2 - 6, backgroundColor: intensityColor(s.reach.top, max) }} />
                    <span aria-hidden="true" className="absolute -translate-x-1/2 text-[10px] font-semibold tabular-nums" style={{ left: `${pct(s.reach.top)}%`, top: dotTop + DOT_ROW / 2 + 6 }}>{formatIntensity(s.reach.top)}</span>
                  </>
                )}
                <span
                  aria-hidden="true"
                  className={cn("absolute -translate-x-1/2 whitespace-nowrap text-[11px] leading-[14px] tabular-nums", faded ? "text-muted-foreground/50" : isSel ? "font-semibold text-foreground" : "text-muted-foreground")}
                  style={{ left: `${pct(s.at)}%`, top: (nCode - 1 - row) * ROW }}
                >
                  {s.step.code}
                </span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setSelected(isSel ? null : { kind: "step", id: s.step.id })}
                      onMouseEnter={() => setHovered(s.step.id)}
                      onMouseLeave={() => setHovered((h) => (h === s.step.id ? null : h))}
                      onFocus={() => setHovered(s.step.id)}
                      onBlur={() => setHovered((h) => (h === s.step.id ? null : h))}
                      aria-pressed={isSel}
                      aria-label={`${s.step.code} ${s.step.name}: ${faded ? "not for this role" : `${formatIntensity(s.at)}, up to ${formatIntensity(s.reach.top ?? s.at)}`}`}
                      data-testid="spheres-map-step"
                      className="group absolute flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      style={{ left: `${pct(s.at)}%`, top: dotTop + DOT_ROW / 2 - 12 }}
                    >
                      <span
                        className={cn(
                          "block h-3 w-3 rounded-full ring-2 ring-background transition-transform duration-150 group-hover:scale-125 motion-reduce:transition-none",
                          faded && "border border-dashed border-muted-foreground/60 bg-transparent ring-0",
                          isSel && "scale-125 outline outline-2 outline-offset-1 outline-foreground",
                        )}
                        style={faded ? undefined : { backgroundColor: color }}
                      />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="text-xs">
                    <span className="font-semibold">{s.step.code} {s.step.name}</span>
                    {faded ? <span className="opacity-70"> · not for this role</span> : <span className="tabular-nums opacity-80"> · {formatIntensity(s.at)}{s.reach.top != null && s.reach.top > s.at ? ` → up to ${formatIntensity(s.reach.top)}` : ""}</span>}
                  </TooltipContent>
                </Tooltip>
              </div>
            );
          })}
          {presetRows.map(({ item: p, row }) => {
            const isSel = selected?.kind === "preset" && selected.id === p.id;
            const top = dotTop + DOT_ROW + 6 + row * ROW;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelected(isSel ? null : { kind: "preset", id: p.id })}
                aria-pressed={isSel}
                aria-label={`Preset ${p.name}: ${formatIntensity(p.value)}`}
                title={`${p.name} · ${formatIntensity(p.value)}`}
                data-testid="spheres-map-preset"
                className={cn(
                  "absolute flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded px-0.5 text-[11px] italic leading-[14px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isSel ? "bg-primary/15 font-semibold text-foreground" : "text-muted-foreground/80 hover:text-foreground",
                )}
                style={{ left: `${pct(p.value)}%`, top }}
              >
                <span aria-hidden="true" className="block h-1.5 w-1.5 rotate-45" style={{ backgroundColor: intensityColor(p.value, max) }} />
                {p.name}
              </button>
            );
          })}
          {templateRows.map(({ item: t, row }) => {
            // a template (2026-12-15): its value now, the target as a ring, the drift as an amber line between
            const top = templateTop + row * ROW;
            const drift = t.target != null && Math.abs(t.value - t.target) >= 0.1;
            return (
              <div key={t.id}>
                {drift && (
                  <span aria-hidden="true" className="absolute h-px bg-amber-400"
                    style={{ left: `${Math.min(pct(t.value), pct(t.target!))}%`, width: `${Math.abs(pct(t.value) - pct(t.target!))}%`, top: top + ROW / 2 }} />
                )}
                {drift && (
                  <span aria-hidden="true" className="absolute h-2 w-2 -translate-x-1/2 rounded-full border border-amber-400"
                    style={{ left: `${pct(t.target!)}%`, top: top + ROW / 2 - 4 }} />
                )}
                <a
                  href={`/settings/catalogs/intensity/templates/${t.id}`}
                  title={`Template ${t.name} · now ${formatIntensity(t.value)}${t.target != null ? ` · target ${formatIntensity(t.target)}` : ""}${t.used ? ` · used ${t.used}×` : ""}`}
                  data-testid="spheres-map-template"
                  className={cn("absolute flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded px-0.5 text-[11px] leading-[14px] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    drift ? "text-amber-300" : "text-foreground/80")}
                  style={{ left: `${pct(t.value)}%`, top }}
                >
                  <span aria-hidden="true" className="block h-2 w-2 rotate-45 border border-background" style={{ backgroundColor: intensityColor(t.value, max) }} />
                  {t.name}
                </a>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const sphereBlock = (sp: Sphere) => {
    const strands = catalog.strands.filter((s) => s.sphere === sp);
    const bounds = catalog.boundaries.filter((b) => b.sphere === sp);
    return (
      <section key={sp} className="relative" aria-label={sphereName(sp)} data-testid="spheres-map-sphere">
        <div className="grid grid-cols-[8.5rem_1fr] items-end border-b border-white/10 pt-3 pb-1">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{sphereName(sp)}</h2>
          <div className="relative h-4">
            {bounds.map((b, i) => (
              <Tooltip key={b.id}>
                <TooltipTrigger asChild>
                  <span
                    tabIndex={0}
                    className="absolute -translate-x-1/2 rounded bg-muted/60 px-1 text-[10px] font-medium leading-4 text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    style={{ left: `${pct(b.value)}%` }}
                  >
                    S{i + 1}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs text-xs">
                  <span className="font-semibold">S{i + 1} {b.title}</span> <span className="tabular-nums opacity-80">· {formatIntensity(b.value)}</span>
                  {b.description && <p className="mt-0.5 opacity-80">{b.description}</p>}
                </TooltipContent>
              </Tooltip>
            ))}
          </div>
        </div>
        <div className="relative">
          {/* the sphere's boundaries through all its lanes */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[8.5rem] right-0">
            {bounds.map((b) => (
              <span key={b.id} className="absolute inset-y-0 border-l border-dashed border-muted-foreground/30" style={{ left: `${pct(b.value)}%` }} />
            ))}
          </div>
          {sp === "ABUSE"
            ? lane("abuse", "Abuse frame", abuseStrands.map((s) => s.name).join(" · "), abuseSteps, abuseStrands.flatMap((s) => presets.get(s.id) ?? []))
            : strands.map((s) => lane(s.id, s.name, s.kind === "OPENINGS" ? "by what fills her" : s.kind === "PLACES" ? "by where it lands" : null, steps.get(s.id) ?? [], presets.get(s.id) ?? [], templatesByStrand.get(s.id) ?? []))}
        </div>
      </section>
    );
  };

  return (
    <TooltipProvider delayDuration={120}>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Map options">
          <div className="inline-flex rounded-lg border border-white/15 p-0.5" role="radiogroup" aria-label="Role">
            {ROLES.map((r) => (
              <button
                key={r.id}
                type="button"
                role="radio"
                aria-checked={role === r.id}
                title={r.hint}
                onClick={() => setRole(r.id)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  role === r.id ? "bg-primary/20 font-semibold text-foreground" : "text-muted-foreground hover:bg-white/10 hover:text-foreground",
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-pressed={withMan}
            disabled={role === "SELF"}
            onClick={() => setMan(withMan ? "off" : "on")}
            title={role === "SELF" ? "Only with someone else" : "A man among the others: his bonus and the options that need one"}
            className={cn(
              "rounded-lg border px-2.5 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40",
              withMan && role !== "SELF" ? "border-primary/50 bg-primary/15 font-semibold text-foreground" : "border-white/15 text-muted-foreground hover:bg-white/10 hover:text-foreground",
            )}
          >
            + Man
          </button>
          <button
            type="button"
            aria-pressed={presetsShown === "on"}
            onClick={() => setPresetsShown(presetsShown === "on" ? "off" : "on")}
            className={cn(
              "rounded-lg border px-2.5 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              presetsShown === "on" ? "border-primary/50 bg-primary/15 font-semibold text-foreground" : "border-white/15 text-muted-foreground hover:bg-white/10 hover:text-foreground",
            )}
          >
            Presets
          </button>
          {templates.length > 0 && (
            <div role="group" aria-label="Templates" className="flex overflow-hidden rounded-lg border border-white/15 text-xs">
              <span className="px-2 py-1 text-muted-foreground">Templates</span>
              {(["off", "all", "used", "drift"] as const).map((f) => (
                <button key={f} type="button" aria-pressed={templatesShown === f} onClick={() => setTemplatesShown(f)}
                  className={cn("px-2 py-1 transition-colors duration-150", templatesShown === f ? "bg-primary/15 font-semibold text-foreground" : "text-muted-foreground hover:bg-white/10")}>{f}</button>
              ))}
            </div>
          )}
          <p className="ml-auto hidden text-[11px] text-muted-foreground sm:block">
            <span className="mr-1 inline-block h-2 w-2 rounded-full bg-muted-foreground align-middle" aria-hidden="true" /> step
            <span className="mx-1 ml-3 inline-block h-0.5 w-4 bg-muted-foreground align-middle" aria-hidden="true" /> modifiers&rsquo; reach (point at a step)
            <span className="mx-1 ml-3 inline-block h-1.5 w-1.5 rotate-45 bg-muted-foreground align-middle" aria-hidden="true" /> preset
            {templates.length > 0 && <><span className="mx-1 ml-3 inline-block h-2 w-2 rotate-45 bg-foreground/70 align-middle" aria-hidden="true" /> template <span className="mx-1 inline-block h-2 w-2 rounded-full border border-muted-foreground align-middle" aria-hidden="true" /> target</>}
            <span className="mx-1 ml-3 inline-block h-3 border-l border-dashed border-muted-foreground align-middle" aria-hidden="true" /> boundary
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="glass overflow-x-auto rounded-xl p-3">
            <div className="relative min-w-[700px]" data-testid="spheres-map">
              {/* the axis */}
              <div className="grid grid-cols-[8.5rem_1fr]">
                <span className="text-[11px] text-muted-foreground">Value</span>
                <div className="relative h-4">
                  {ticks.map((t) => (
                    <span key={t} className="absolute -translate-x-1/2 text-[10px] tabular-nums text-muted-foreground" style={{ left: `${pct(t)}%` }}>{t}</span>
                  ))}
                </div>
              </div>
              <div className="relative">
                {/* gridlines, and the Abuse frame as a band over the top of the scale */}
                <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[8.5rem] right-0">
                  {ticks.map((t) => (
                    <span key={t} className="absolute inset-y-0 border-l border-white/5" style={{ left: `${pct(t)}%` }} />
                  ))}
                  {abuseSteps.length > 0 && (
                    <span className="absolute inset-y-0 rounded-sm bg-rose-500/[0.07]" style={{ left: `${pct(abuseFrom)}%`, right: `${100 - pct(cap)}%` }} />
                  )}
                </div>
                {SPHERES.map(sphereBlock)}
                {abuseSteps.length > 0 && (
                  <p className="mt-2 pl-[8.5rem] text-[11px] text-muted-foreground">
                    Shaded: the Abuse frame, ticked on top of a step in Use or Sexual — the higher of the two counts.
                  </p>
                )}
              </div>
            </div>
          </div>
          <SpheresMapPanel
            catalog={catalog}
            max={max}
            role={role}
            withMan={withMan}
            step={selectedStep}
            preset={selectedPreset}
            onClose={() => setSelected(null)}
          />
        </div>
      </div>
    </TooltipProvider>
  );
}
