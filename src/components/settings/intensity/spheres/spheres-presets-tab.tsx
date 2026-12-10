"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import type { SpheresCatalog, SpheresPreset, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import { deletePresetAction, movePresetAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { applyPreset, describeAct, presetSample, sampleState } from "@/components/intensity/rating-card/rating-card-model";
import { SpheresPresetRecorder } from "./spheres-preset-recorder";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresPresetsTabProps = { catalog: SpheresCatalog; strand: SpheresStrand; max: number };

const ICON_BTN =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";

function limitsText(l: SpheresPreset["limits"]): string {
  const parts = [
    l.minMen != null && `men ≥ ${l.minMen}`,
    l.minWomen != null && `women ≥ ${l.minWomen}`,
    l.exactWomen != null && `women = ${l.exactWomen}`,
    l.minOthers != null && `others ≥ ${l.minOthers}`,
    l.maxOthers != null && `others ≤ ${l.maxOthers}`,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "always";
}

// The strand's presets (S4c): familiar names for ready combinations. New ones and changes are recorded in the card.
export function SpheresPresetsTab({ catalog, strand, max }: SpheresPresetsTabProps) {
  const { run } = useSpheresEdit();
  const [open, setOpen] = useState<SpheresPreset | "new" | null>(null);
  const own = catalog.presets.filter((p) => p.strandId === strand.id);
  return (
    <div className="space-y-3">
      {!own.length && <p className="text-sm text-muted-foreground">No presets for {strand.name} yet.</p>}
      <ul className="divide-y divide-white/5">
        {own.map((p, i) => {
          const combo = describeAct(catalog, applyPreset(catalog, sampleState(catalog, presetSample(p.limits, p.payload), p.strandId, p.stepId), p));
          return (
            <li key={p.id} className="flex items-center gap-2 py-1.5" data-testid={`preset-${p.name}`}>
              <span className="whitespace-nowrap">
                <button type="button" className={ICON_BTN} disabled={i === 0} aria-label={`Move ${p.name} up`} onClick={() => run(() => movePresetAction(p.id, -1))}><ArrowUp size={14} /></button>
                <button type="button" className={ICON_BTN} disabled={i === own.length - 1} aria-label={`Move ${p.name} down`} onClick={() => run(() => movePresetAction(p.id, 1))}><ArrowDown size={14} /></button>
              </span>
              <button type="button" onClick={() => setOpen(p)} className="min-w-0 flex-1 rounded-md px-1 text-left hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="text-sm font-semibold">{p.name}</span>
                {p.aliases.length > 0 && <span className="text-xs text-muted-foreground"> · {p.aliases.join(", ")}</span>}
                {p.description && <span className="block text-xs text-foreground/80">{p.description}</span>}
                <span className="block truncate text-xs text-muted-foreground">{combo} · {limitsText(p.limits)}</span>
              </button>
              <button type="button" className={ICON_BTN} aria-label={`Edit ${p.name}`} title="Edit in the card" onClick={() => setOpen(p)}><Pencil size={14} /></button>
              <button type="button" className={ICON_BTN} aria-label={`Delete ${p.name}`} title="Delete — no act depends on it"
                onClick={() => { if (confirm(`Delete the preset “${p.name}”?`)) run(() => deletePresetAction(p.id)); }}><Trash2 size={14} /></button>
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={() => setOpen("new")}
        className="inline-flex h-8 items-center gap-1 rounded-md border border-white/15 px-3 text-xs font-semibold transition-colors duration-150 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Plus size={14} /> Preset
      </button>
      {open && <SpheresPresetRecorder catalog={catalog} strandId={strand.id} preset={open === "new" ? null : open} max={max} onClose={() => setOpen(null)} />}
    </div>
  );
}
