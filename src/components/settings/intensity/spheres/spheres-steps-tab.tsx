"use client";

import { useCallback, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { SpheresCatalog, SpheresStep, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import {
  createStepAction,
  deleteStepAction,
  getStepUsageAction,
  moveStepAction,
  updateStepAction,
} from "@/lib/actions/intensity-spheres-editor-actions";
import type { StepPatch } from "@/lib/services/intensity-spheres-editor-service";
import { SpheresValueInput } from "./spheres-value-input";
import { SpheresTextInput } from "./spheres-text-input";
import { SpheresDeleteDialog } from "./spheres-delete-dialog";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresStepsTabProps = {
  strand: SpheresStrand;
  boundaries: SpheresCatalog["boundaries"];
};

const VALUE_COLS = [
  { key: "valueSelf", label: "Self", hint: "Alone, by herself — empty: she cannot do it alone" },
  { key: "valueReceives", label: "Receives", hint: "Done to her by another — empty: no such role" },
  { key: "valueGives", label: "Gives", hint: "She does it to another — empty: no such role" },
] as const;

const ICON_BTN =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";

// The strand's steps (S4a): the grades from the lowest, each with its value per role, the man's surcharge, whether
// "both" is offered and whether it needs another person, and the sphere boundary it starts. Values save on Enter or
// blur and recompute every act; the toast names what moved and can undo it.
export function SpheresStepsTab({ strand, boundaries }: SpheresStepsTabProps) {
  const { save, run } = useSpheresEdit();
  const [deleting, setDeleting] = useState<SpheresStep | null>(null);
  const [adding, setAdding] = useState({ code: "", name: "" });
  const own = boundaries.filter((b) => b.sphere === strand.sphere);

  const patch = (step: SpheresStep, p: StepPatch, old: StepPatch, withUndo = true) =>
    save(() => updateStepAction(step.id, p), withUndo ? () => updateStepAction(step.id, old) : undefined);
  const loadUsage = useCallback(() => getStepUsageAction(deleting?.id ?? ""), [deleting]);

  async function add() {
    if (!adding.code.trim() || !adding.name.trim()) return;
    await save(() => createStepAction(strand.id, adding)).then(() => setAdding({ code: "", name: "" })).catch(() => {});
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="w-[4.5rem] px-1 py-1 font-medium">Order</th>
              <th className="w-14 px-1 py-1 font-medium">Code</th>
              <th className="min-w-[14rem] px-1 py-1 font-medium">Name · description</th>
              {VALUE_COLS.map((c) => (
                <th key={c.key} className="w-14 px-1 py-1 text-right font-medium" title={c.hint}>{c.label}</th>
              ))}
              <th className="w-14 px-1 py-1 text-right font-medium" title="Added for her when a man is among the others (both roles)">Man +</th>
              <th className="w-12 px-1 py-1 text-center font-medium" title="“Both” (each gives and receives) is offered">Both</th>
              <th className="w-14 px-1 py-1 text-center font-medium" title="Only with another person (Kissing)">Others</th>
              <th className="w-40 px-1 py-1 font-medium" title="The sphere boundary this step starts">Boundary</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {strand.steps.map((st, i) => (
              <tr key={st.id} className="border-t border-white/5 align-top" data-testid={`step-${st.code}`}>
                <td className="whitespace-nowrap px-1 py-1">
                  <button type="button" className={ICON_BTN} disabled={i === 0} aria-label={`Move ${st.code} up`} title="Move up" onClick={() => run(() => moveStepAction(st.id, i - 1))}>
                    <ArrowUp size={14} />
                  </button>
                  <button type="button" className={ICON_BTN} disabled={i === strand.steps.length - 1} aria-label={`Move ${st.code} down`} title="Move down" onClick={() => run(() => moveStepAction(st.id, i + 1))}>
                    <ArrowDown size={14} />
                  </button>
                </td>
                <td className="px-1 py-1">
                  <SpheresTextInput value={st.code} label={`Code of ${st.name}`} onCommit={(v) => patch(st, { code: v ?? "" }, {}, false)} className="font-mono text-xs" />
                </td>
                <td className="px-1 py-1">
                  <SpheresTextInput value={st.name} label={`Name of ${st.code}`} onCommit={(v) => patch(st, { name: v ?? "" }, {}, false)} className="font-medium" />
                  <SpheresTextInput value={st.description} label={`Description of ${st.code}`} placeholder="Description…" optional multiline onCommit={(v) => patch(st, { description: v }, {}, false)} />
                </td>
                {VALUE_COLS.map((c) => (
                  <td key={c.key} className="px-1 py-1 text-right">
                    <SpheresValueInput value={st[c.key]} label={`${c.label} of ${st.code}`} allowNull onCommit={(v) => patch(st, { [c.key]: v }, { [c.key]: st[c.key] })} />
                  </td>
                ))}
                <td className="px-1 py-1 text-right">
                  <SpheresValueInput value={st.manBonus} label={`Man surcharge of ${st.code}`} allowNegative prefix="+" onCommit={(v) => patch(st, { manBonus: v ?? 0 }, { manBonus: st.manBonus })} />
                </td>
                <td className="px-1 py-1 text-center">
                  <input type="checkbox" checked={st.bothAllowed} aria-label={`Both offered on ${st.code}`} className="mt-1.5 h-4 w-4 accent-primary"
                    onChange={(e) => patch(st, { bothAllowed: e.target.checked }, { bothAllowed: st.bothAllowed }).catch(() => {})} />
                </td>
                <td className="px-1 py-1 text-center">
                  <input type="checkbox" checked={st.needsOthers} aria-label={`${st.code} needs another person`} className="mt-1.5 h-4 w-4 accent-primary"
                    onChange={(e) => patch(st, { needsOthers: e.target.checked }, { needsOthers: st.needsOthers }).catch(() => {})} />
                </td>
                <td className="px-1 py-1">
                  <select
                    value={st.boundaryId ?? ""}
                    aria-label={`Boundary of ${st.code}`}
                    onChange={(e) => patch(st, { boundaryId: e.target.value || null }, {}, false).catch(() => {})}
                    className="h-7 w-full rounded-md border border-white/15 bg-muted/30 px-1 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                  >
                    <option value="">—</option>
                    {own.map((b) => (
                      <option key={b.id} value={b.id}>{b.value} · {b.title}</option>
                    ))}
                  </select>
                </td>
                <td className="px-1 py-1">
                  <button type="button" className={ICON_BTN} aria-label={`Delete ${st.code}`} title="Delete…" onClick={() => setDeleting(st)}>
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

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
        <span className="text-xs text-muted-foreground">New steps go last; move them into place. A modifier&apos;s range follows its steps.</span>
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
