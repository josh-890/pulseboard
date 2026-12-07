"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { SPHERES, type Sphere } from "@/lib/intensity-spheres";
import { createBoundaryAction, deleteBoundaryAction, updateBoundaryAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { sphereName } from "@/components/intensity/rating-card/rating-card-model";
import { SpheresValueInput } from "./spheres-value-input";
import { SpheresTextInput } from "./spheres-text-input";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresBoundariesPanelProps = { boundaries: SpheresCatalog["boundaries"] };

const ICON_BTN =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

// The boundaries per sphere (S4a): named per sphere, placed on the one common scale. A step names the boundary it
// starts (Steps tab); deleting a boundary leaves its steps without one.
export function SpheresBoundariesPanel({ boundaries }: SpheresBoundariesPanelProps) {
  const { save, run } = useSpheresEdit();
  const [adding, setAdding] = useState<{ sphere: Sphere; value: string; title: string }>({ sphere: "DISPLAY", value: "", title: "" });

  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-sm text-muted-foreground">
        A boundary is crossed for the model; the same value means a comparable burden in every sphere.
      </p>
      {SPHERES.map((sp) => {
        const own = boundaries.filter((b) => b.sphere === sp);
        return (
          <section key={sp} className="space-y-1">
            <h3 className="text-sm font-semibold">{sphereName(sp)}</h3>
            {!own.length && <p className="text-xs text-muted-foreground">No boundaries yet.</p>}
            <ul className="max-w-2xl divide-y divide-white/5">
              {own.map((b) => (
                <li key={b.id} className="flex items-start gap-2 py-1">
                  <SpheresValueInput value={b.value} label={`Value of ${b.title}`} onCommit={(v) => save(() => updateBoundaryAction(b.id, { value: v ?? 0 }))} />
                  <div className="min-w-0 flex-1">
                    <SpheresTextInput value={b.title} label={`Title of the boundary at ${b.value}`} onCommit={(v) => save(() => updateBoundaryAction(b.id, { title: v ?? "" }))} className="font-medium" />
                    <SpheresTextInput value={b.description} label={`Description of ${b.title}`} placeholder="Description…" optional multiline onCommit={(v) => save(() => updateBoundaryAction(b.id, { description: v }))} />
                  </div>
                  <button type="button" className={ICON_BTN} aria-label={`Delete ${b.title}`} title="Delete" onClick={() => run(() => deleteBoundaryAction(b.id))}><Trash2 size={14} /></button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const value = Number(adding.value.replace(",", "."));
          if (!adding.title.trim() || !Number.isFinite(value)) return;
          save(() => createBoundaryAction({ sphere: adding.sphere, value, title: adding.title })).then(() => setAdding((a) => ({ ...a, value: "", title: "" }))).catch(() => {});
        }}
      >
        <select value={adding.sphere} onChange={(e) => setAdding((a) => ({ ...a, sphere: e.target.value as Sphere }))} aria-label="Sphere of the new boundary"
          className="h-8 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring">
          {SPHERES.map((s) => <option key={s} value={s}>{sphereName(s)}</option>)}
        </select>
        <input value={adding.value} onChange={(e) => setAdding((a) => ({ ...a, value: e.target.value }))} placeholder="Value" aria-label="Value of the new boundary" inputMode="decimal"
          className="h-8 w-16 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
        <input value={adding.title} onChange={(e) => setAdding((a) => ({ ...a, title: e.target.value }))} placeholder="Title" aria-label="Title of the new boundary"
          className="h-8 min-w-0 flex-1 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring sm:max-w-xs" />
        <button type="submit" disabled={!adding.title.trim() || !adding.value.trim()}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-white/15 px-3 text-xs font-semibold transition-colors duration-150 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40">
          <Plus size={14} /> Boundary
        </button>
      </form>
    </div>
  );
}
