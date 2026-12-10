"use client";

import { useCallback, useState } from "react";
import { Plus } from "lucide-react";
import type { SpheresCatalog, SpheresStep, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import {
  createStepAction,
  deleteStepAction,
  getStepUsageAction,
  moveStepAction,
  updateStepAction,
} from "@/lib/actions/intensity-spheres-editor-actions";
import type { StepPatch } from "@/lib/services/intensity-spheres-editor-service";
import { SpheresStepRow } from "./spheres-step-row";
import { SpheresStrandScale, type StrandScaleRole } from "./spheres-strand-scale";
import { SpheresDeleteDialog } from "./spheres-delete-dialog";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresStepsTabProps = {
  strand: SpheresStrand;
  boundaries: SpheresCatalog["boundaries"];
  max: number;
};

// The strand's steps (S4a; scale + accordion 2026-12-08): the strand on the scale for a role on top — are the
// distances right? — then a line per step; one opens to edit its values, roles, boundary and description. Values
// save on Enter or blur and recompute every act; the toast names what moved and can undo it.
export function SpheresStepsTab({ strand, boundaries, max }: SpheresStepsTabProps) {
  const { save, run } = useSpheresEdit();
  const [deleting, setDeleting] = useState<SpheresStep | null>(null);
  const [adding, setAdding] = useState({ code: "", name: "" });
  const [role, setRole] = useState<StrandScaleRole>(strand.kind === "OPENINGS" || strand.kind === "PLACES" ? "RECEIVES" : "SELF");
  // one step open — by id, or by code right after it was added
  const [openStep, setOpenStep] = useState<{ id?: string; code?: string } | null>(null);
  const isOpen = (st: SpheresStep) => openStep != null && (openStep.id === st.id || (openStep.id == null && openStep.code === st.code));
  const own = boundaries.filter((b) => b.sphere === strand.sphere);

  const patch = (step: SpheresStep, p: StepPatch, old: StepPatch, withUndo = true) =>
    save(() => updateStepAction(step.id, p), withUndo ? () => updateStepAction(step.id, old) : undefined);
  const loadUsage = useCallback(() => getStepUsageAction(deleting?.id ?? ""), [deleting]);

  async function add() {
    if (!adding.code.trim() || !adding.name.trim()) return;
    const code = adding.code.trim();
    await save(() => createStepAction(strand.id, adding)).then(() => { setAdding({ code: "", name: "" }); setOpenStep({ code }); }).catch(() => {});
  }

  return (
    <div className="space-y-3">
      <SpheresStrandScale strand={strand} boundaries={boundaries} max={max} role={role} onRole={setRole}
        openId={strand.steps.find(isOpen)?.id ?? null} onOpen={(id) => setOpenStep({ id })} />

      <ul className="space-y-0.5" aria-label={`Steps of ${strand.name}`}>
        {strand.steps.map((st, i) => (
          <SpheresStepRow key={st.id} step={st} index={i} count={strand.steps.length} max={max} boundaries={own} frame={strand.sphere === "ABUSE"} open={isOpen(st)}
            onToggle={() => setOpenStep(isOpen(st) ? null : { id: st.id })}
            onPatch={(p, old, withUndo) => patch(st, p, old, withUndo)}
            onMove={(to) => run(() => moveStepAction(st.id, to))}
            onDelete={() => setDeleting(st)} />
        ))}
      </ul>

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <input value={adding.code} onChange={(e) => setAdding((a) => ({ ...a, code: e.target.value }))} placeholder="Code" aria-label="New step code"
          className="h-8 w-20 rounded-md border border-white/15 bg-muted/30 px-2 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-ring" />
        <input value={adding.name} onChange={(e) => setAdding((a) => ({ ...a, name: e.target.value }))} placeholder="Name of a new step" aria-label="New step name"
          className="h-8 min-w-0 flex-1 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring sm:max-w-xs" />
        <button type="submit" disabled={!adding.code.trim() || !adding.name.trim()}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-white/15 px-3 text-xs font-semibold transition-colors duration-150 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40">
          <Plus size={14} /> Step
        </button>
        <span className="text-xs text-muted-foreground">New steps go last; move them into place. Modifiers limited to some steps leave a new one out until you tick it.</span>
      </form>

      {deleting && (
        <SpheresDeleteDialog
          what={`step ${deleting.code} ${deleting.name}`}
          targets={strand.steps.filter((s) => s.id !== deleting.id).map((s) => ({ id: s.id, label: `${s.code} ${s.name}` }))}
          loadUsage={loadUsage}
          onDelete={(to) => save(() => deleteStepAction(deleting.id, to), undefined)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
