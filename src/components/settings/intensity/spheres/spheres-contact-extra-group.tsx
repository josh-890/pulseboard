"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import type { ContactAction, ContactSite, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import {
  createExtraOptionAction,
  deleteExtraGroupAction,
  deleteExtraOptionAction,
  moveExtraGroupAction,
  moveExtraOptionAction,
  updateExtraGroupAction,
  updateExtraOptionAction,
} from "@/lib/actions/intensity-spheres-editor-actions";
import { cn } from "@/lib/utils";
import { SpheresStepScope } from "./spheres-step-scope";
import { SpheresTextInput } from "./spheres-text-input";
import { SpheresValueInput } from "./spheres-value-input";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresContactExtraGroupProps = {
  action: ContactAction;
  group: ContactAction["extraGroups"][number];
  index: number;
  /** The sites the action takes — the group can be limited to some of them */
  sites: ContactSite[];
  /** Sentences per extra option id */
  use: Record<string, number>;
  /** The strands whose steps it can be limited to (S2c) */
  strands: SpheresStrand[];
};

const ICON_BTN =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const toggle = (on: boolean) =>
  cn("rounded-md border px-2 py-0.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    on ? "border-primary/60 bg-primary/20 font-semibold text-foreground" : "border-muted-foreground/30 text-muted-foreground hover:bg-muted/50 hover:text-foreground");

// An extra of an action (slice 4, 2026-12-09): one option at a time, each with points for her and for the giver;
// offered at all of the action's sites or only some, and only with certain things (Condom ← Penis).
export function SpheresContactExtraGroup({ action, group: g, index, sites, use, strands }: SpheresContactExtraGroupProps) {
  const { save, run } = useSpheresEdit();
  const [adding, setAdding] = useState("");
  // the strand whose steps it is limited to: the one its chosen steps belong to, or picked here
  const [stepStrand, setStepStrand] = useState(() => strands.find((s) => s.steps.some((t) => g.stepIds.includes(t.id)))?.id ?? "");
  const scopeStrand = strands.find((s) => s.id === stepStrand);
  const setSteps = (ids: string[]) => run(() => updateExtraGroupAction(g.id, { stepIds: ids }), () => updateExtraGroupAction(g.id, { stepIds: g.stepIds }));
  const flipSite = (id: string) => {
    const next = g.siteIds.includes(id) ? g.siteIds.filter((x) => x !== id) : [...g.siteIds, id];
    run(() => updateExtraGroupAction(g.id, { siteIds: next }), () => updateExtraGroupAction(g.id, { siteIds: g.siteIds }));
  };
  const used = g.options.reduce((n, o) => n + (use[o.id] ?? 0), 0);

  return (
    <div className="space-y-1.5 rounded-md border border-white/10 p-2" data-testid={`extra-group-${g.name}`} aria-label={`Extra ${g.name}`} role="group">
      <div className="flex flex-wrap items-center gap-1">
        <SpheresTextInput value={g.name} label={`Name of the extra ${g.name}`} onCommit={(v) => save(() => updateExtraGroupAction(g.id, { name: v ?? "" }))} className="w-40 font-semibold" />
        <span className="ml-auto flex items-center">
          <button type="button" className={ICON_BTN} disabled={index === 0} aria-label={`Move extra ${g.name} up`} onClick={() => run(() => moveExtraGroupAction(g.id, -1))}><ArrowUp size={14} /></button>
          <button type="button" className={ICON_BTN} disabled={index === action.extraGroups.length - 1} aria-label={`Move extra ${g.name} down`} onClick={() => run(() => moveExtraGroupAction(g.id, 1))}><ArrowDown size={14} /></button>
          <button type="button" className={ICON_BTN} disabled={used > 0} aria-label={`Delete extra ${g.name}`}
            title={used ? `${used} sentences use it — it cannot be deleted` : "Delete the extra with its options"}
            onClick={() => { if (confirm(`Delete the extra “${g.name}” of “${action.name}”?`)) run(() => deleteExtraGroupAction(g.id)); }}>
            <Trash2 size={14} />
          </button>
        </span>
      </div>

      <SpheresTextInput value={g.hint} optional placeholder="What the extra means — shown in the card on hover…" label={`Hint of the extra ${g.name}`}
        onCommit={(v) => save(() => updateExtraGroupAction(g.id, { hint: v }))} className="w-full text-xs" />
      <div className="flex flex-wrap items-center gap-1 text-xs">
        <span className="w-10 shrink-0 text-muted-foreground">at</span>
        <button type="button" aria-pressed={g.siteIds.length === 0} onClick={() => g.siteIds.length && run(() => updateExtraGroupAction(g.id, { siteIds: [] }), () => updateExtraGroupAction(g.id, { siteIds: g.siteIds }))} className={toggle(g.siteIds.length === 0)}>every site</button>
        {sites.map((s) => <button key={s.id} type="button" aria-pressed={g.siteIds.includes(s.id)} onClick={() => flipSite(s.id)} className={toggle(g.siteIds.includes(s.id))}>{s.name}</button>)}
      </div>
      <div className="flex flex-wrap items-center gap-1 text-xs">
        <span className="w-10 shrink-0 text-muted-foreground">with</span>
        <SpheresTextInput
          value={g.withWhat.join(", ") || null}
          optional
          placeholder="anything — or names, comma-separated (Penis)"
          label={`${g.name} only with`}
          onCommit={(v) => save(() => updateExtraGroupAction(g.id, { withWhat: (v ?? "").split(",") }))}
          className="min-w-0 flex-1"
        />
      </div>

      <div className="flex flex-wrap items-center gap-1 text-xs" title="Offered only when the act it derives is at one of these steps (Lips… on show D4–D6)">
        <span className="w-10 shrink-0 text-muted-foreground">steps</span>
        <select className="h-7 rounded-md border border-muted-foreground/30 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring" value={stepStrand}
          aria-label={`${g.name}: limited to steps of`}
          onChange={(e) => { setStepStrand(e.target.value); if (g.stepIds.length) setSteps([]); }}>
          <option value="">every step</option>
          {strands.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {scopeStrand && <SpheresStepScope steps={scopeStrand.steps} value={g.stepIds} label={g.name} onChange={setSteps} />}
      </div>

      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-muted-foreground">
            <th className="py-0.5 font-normal">Option</th>
            <th className="py-0.5 font-normal">Meaning</th>
            <th className="w-20 py-0.5 font-normal" title="For the one at whose site it happens">her</th>
            <th className="w-20 py-0.5 font-normal" title="For the one who acts — empty: nothing">giver</th>
            <th className="w-12 py-0.5 text-right font-normal">uses</th>
            <th className="w-24" />
          </tr>
        </thead>
        <tbody>
          {g.options.map((o, i) => (
            <tr key={o.id} data-testid={`extra-option-${o.name}`}>
              <td className="py-0.5 pr-1"><SpheresTextInput value={o.name} label={`Name of ${g.name} ${o.name}`} onCommit={(v) => save(() => updateExtraOptionAction(o.id, { name: v ?? "" }))} /></td>
              <td className="py-0.5 pr-1"><SpheresTextInput value={o.hint} optional placeholder="—" label={`Meaning of ${g.name} ${o.name}`} onCommit={(v) => save(() => updateExtraOptionAction(o.id, { hint: v }))} className="text-xs" /></td>
              <td className="py-0.5 pr-1">
                <SpheresValueInput value={o.points} allowNegative label={`${g.name} ${o.name}: points for her`}
                  onCommit={(v) => save(() => updateExtraOptionAction(o.id, { points: v ?? 0 }), () => updateExtraOptionAction(o.id, { points: o.points }))} />
              </td>
              <td className="py-0.5 pr-1">
                <SpheresValueInput value={o.pointsGiver} allowNull allowNegative label={`${g.name} ${o.name}: points for the giver`}
                  onCommit={(v) => save(() => updateExtraOptionAction(o.id, { pointsGiver: v }), () => updateExtraOptionAction(o.id, { pointsGiver: o.pointsGiver }))} />
              </td>
              <td className="py-0.5 text-right tabular-nums text-muted-foreground">{use[o.id] || ""}</td>
              <td className="py-0.5 text-right">
                <button type="button" className={ICON_BTN} disabled={i === 0} aria-label={`Move ${o.name} up`} onClick={() => run(() => moveExtraOptionAction(o.id, -1))}><ArrowUp size={13} /></button>
                <button type="button" className={ICON_BTN} disabled={i === g.options.length - 1} aria-label={`Move ${o.name} down`} onClick={() => run(() => moveExtraOptionAction(o.id, 1))}><ArrowDown size={13} /></button>
                <button type="button" className={ICON_BTN} disabled={!!use[o.id] || g.options.length === 1} aria-label={`Delete ${g.name} ${o.name}`}
                  title={use[o.id] ? `${use[o.id]} sentences use it` : g.options.length === 1 ? "The only option — delete the extra instead" : "Delete the option"}
                  onClick={() => run(() => deleteExtraOptionAction(o.id))}>
                  <X size={13} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); if (adding.trim()) save(() => createExtraOptionAction(g.id, adding)).then(() => setAdding("")).catch(() => {}); }}>
        <Plus size={12} className="text-muted-foreground" aria-hidden="true" />
        <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="New option" aria-label={`New option of ${g.name}`}
          className="h-7 w-40 rounded-md border border-muted-foreground/30 bg-muted/30 px-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring" />
        <button type="submit" disabled={!adding.trim()} className="h-7 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted/40 hover:text-foreground disabled:opacity-40">Add</button>
      </form>
    </div>
  );
}
