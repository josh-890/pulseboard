"use client";

import { useCallback, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import {
  createFillingAction,
  deleteFillingAction,
  getFillingUsageAction,
  moveFillingAction,
  updateFillingAction,
} from "@/lib/actions/intensity-spheres-editor-actions";
import { SpheresValueInput } from "./spheres-value-input";
import { SpheresTextInput } from "./spheres-text-input";
import { SpheresDeleteDialog } from "./spheres-delete-dialog";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresFillingsPanelProps = { fillings: SpheresCatalog["fillings"] };

type Filling = SpheresCatalog["fillings"][number];
const ICON_BTN =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";

// What fills an opening besides a man (S4a): each with its load points (light 0.5 · heavy 1 · extreme 2). A rename
// rewrites the presets that name it.
export function SpheresFillingsPanel({ fillings }: SpheresFillingsPanelProps) {
  const { save, run } = useSpheresEdit();
  const [deleting, setDeleting] = useState<Filling | null>(null);
  const [adding, setAdding] = useState({ name: "", load: "0.5" });
  const loadUsage = useCallback(() => getFillingUsageAction(deleting?.id ?? ""), [deleting]);

  return (
    <div className="space-y-3">
      <p className="max-w-2xl text-sm text-muted-foreground">
        What can fill an opening besides a man, by its load: each further lower opening filled by one adds its points.
      </p>
      <ul className="max-w-lg divide-y divide-white/5">
        {fillings.map((f, i) => (
          <li key={f.id} className="flex items-center gap-2 py-1" data-testid={`filling-${f.name}`}>
            <button type="button" className={ICON_BTN} disabled={i === 0} aria-label={`Move ${f.name} up`} onClick={() => run(() => moveFillingAction(f.id, -1))}><ArrowUp size={14} /></button>
            <button type="button" className={ICON_BTN} disabled={i === fillings.length - 1} aria-label={`Move ${f.name} down`} onClick={() => run(() => moveFillingAction(f.id, 1))}><ArrowDown size={14} /></button>
            <SpheresTextInput value={f.name} label={`Name of ${f.name}`} onCommit={(v) => save(() => updateFillingAction(f.id, { name: v ?? "" }))} className="flex-1" />
            <SpheresValueInput value={f.loadPoints} label={`Load points of ${f.name}`} prefix="+"
              onCommit={(v) => save(() => updateFillingAction(f.id, { loadPoints: v ?? 0 }), () => updateFillingAction(f.id, { loadPoints: f.loadPoints }))} />
            <button type="button" className={ICON_BTN} aria-label={`Delete ${f.name}`} title="Delete…" onClick={() => setDeleting(f)}><Trash2 size={14} /></button>
          </li>
        ))}
      </ul>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const load = Number(adding.load.replace(",", "."));
          if (!adding.name.trim() || !Number.isFinite(load)) return;
          save(() => createFillingAction({ name: adding.name, loadPoints: load })).then(() => setAdding({ name: "", load: "0.5" })).catch(() => {});
        }}
      >
        <input value={adding.name} onChange={(e) => setAdding((a) => ({ ...a, name: e.target.value }))} placeholder="New filling" aria-label="New filling name"
          className="h-8 min-w-0 flex-1 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring sm:max-w-xs" />
        <select value={adding.load} onChange={(e) => setAdding((a) => ({ ...a, load: e.target.value }))} aria-label="New filling load"
          className="h-8 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring">
          <option value="0.5">light +0.5</option>
          <option value="1">heavy +1</option>
          <option value="2">extreme +2</option>
        </select>
        <button type="submit" disabled={!adding.name.trim()}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-white/15 px-3 text-xs font-semibold transition-colors duration-150 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40">
          <Plus size={14} /> Filling
        </button>
      </form>
      {deleting && (
        <SpheresDeleteDialog
          what={`filling “${deleting.name}”`}
          targets={fillings.filter((f) => f.id !== deleting.id).map((f) => ({ id: f.id, label: `${f.name} (+${f.loadPoints})` }))}
          loadUsage={loadUsage}
          onDelete={(to) => save(() => deleteFillingAction(deleting.id, to))}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
