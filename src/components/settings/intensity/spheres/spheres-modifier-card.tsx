"use client";

import { useCallback, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { SpheresModifier, SpheresOption, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import {
  createOptionAction,
  deleteModifierAction,
  deleteOptionAction,
  getModifierUsageAction,
  getOptionUsageAction,
  moveModifierAction,
  updateModifierAction,
} from "@/lib/actions/intensity-spheres-editor-actions";
import type { ModifierPatch } from "@/lib/services/intensity-spheres-editor-service";
import { SpheresTextInput } from "./spheres-text-input";
import { SpheresDeleteDialog } from "./spheres-delete-dialog";
import { SpheresOptionRow, OPTION_COLS } from "./spheres-option-row";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresModifierCardProps = {
  strand: SpheresStrand;
  modifier: SpheresModifier;
  index: number;
};

export const MODIFIER_KINDS = [
  { id: "TOGGLE", label: "Toggle", hint: "On or off" },
  { id: "ONE", label: "One of", hint: "One option at a time" },
  { id: "MULTI", label: "Several", hint: "Any number of options; the highest counts" },
] as const;

const FLAGS = [
  { key: "load", label: "Load", hint: "A load on her body: counts for herself and the receiver, never for the giver" },
  { key: "giverOnly", label: "Giver only", hint: "Counts for the giver only (Deep)" },
  { key: "perPerson", label: "Per person", hint: "Belongs to each woman, not to the act (Climax: per receiving woman)" },
  { key: "required", label: "Required", hint: "One option must be chosen — no “—” (Oral: the target)" },
  { key: "isTbd", label: "Value open", hint: "Its value is still open — the card shows “?”" },
] as const;

const ICON_BTN =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const SELECT = "h-7 rounded-md border border-white/15 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring";

// A modifier of the strand (S4b): its kind, flags, the steps it applies on, the option it needs, and its options.
export function SpheresModifierCard({ strand, modifier: m, index }: SpheresModifierCardProps) {
  const { save, run } = useSpheresEdit();
  const [deleting, setDeleting] = useState<"modifier" | SpheresOption | null>(null);
  const [adding, setAdding] = useState("");
  const patch = (p: ModifierPatch, old?: ModifierPatch) => save(() => updateModifierAction(m.id, p), old ? () => updateModifierAction(m.id, old) : undefined);
  const last = strand.modifiers.length - 1;
  const requirable = strand.modifiers.filter((x) => x.id !== m.id).flatMap((x) => x.options.map((o) => ({ id: o.id, label: `${x.name} · ${o.name}` })));
  const deletingOption = deleting && deleting !== "modifier" ? deleting : null;
  const loadUsage = useCallback(
    () => (deleting === "modifier" ? getModifierUsageAction(m.id) : getOptionUsageAction(deletingOption?.id ?? "")),
    [deleting, deletingOption, m.id],
  );

  return (
    <section className="space-y-2 rounded-lg border border-white/10 p-3" data-testid={`modifier-${m.name}`} aria-label={`Modifier ${m.name}`}>
      <header className="flex flex-wrap items-center gap-2">
        <span className="whitespace-nowrap">
          <button type="button" className={ICON_BTN} disabled={index === 0} aria-label={`Move modifier ${m.name} up`} onClick={() => run(() => moveModifierAction(m.id, -1))}><ArrowUp size={14} /></button>
          <button type="button" className={ICON_BTN} disabled={index === last} aria-label={`Move modifier ${m.name} down`} onClick={() => run(() => moveModifierAction(m.id, 1))}><ArrowDown size={14} /></button>
        </span>
        <SpheresTextInput value={m.name} label={`Name of modifier ${m.name}`} onCommit={(v) => patch({ name: v ?? "" })} className="max-w-[12rem] font-semibold" />
        <select className={SELECT} value={m.kind} aria-label={`Kind of ${m.name}`} title={MODIFIER_KINDS.find((k) => k.id === m.kind)?.hint}
          onChange={(e) => patch({ kind: e.target.value as SpheresModifier["kind"] }, { kind: m.kind }).catch(() => {})}>
          {MODIFIER_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
        </select>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {FLAGS.map((f) => (
            <label key={f.key} className="flex items-center gap-1 text-xs" title={f.hint}>
              <input type="checkbox" checked={m[f.key]} className="h-3.5 w-3.5 accent-primary" aria-label={`${f.label} (${m.name})`}
                onChange={(e) => patch({ [f.key]: e.target.checked }, { [f.key]: m[f.key] }).catch(() => {})} />
              {f.label}
            </label>
          ))}
        </span>
        <button type="button" className={`${ICON_BTN} ml-auto`} aria-label={`Delete modifier ${m.name}`} title="Delete…" onClick={() => setDeleting("modifier")}><Trash2 size={14} /></button>
      </header>

      <div className="flex flex-wrap items-center gap-3 text-xs">
        <label className="flex items-center gap-1" title="The steps it applies on">
          <span className="text-muted-foreground">From</span>
          <select className={SELECT} value={m.fromStep ?? ""} aria-label={`${m.name} applies from step`}
            onChange={(e) => patch({ fromStep: e.target.value === "" ? null : Number(e.target.value) }, { fromStep: m.fromStep }).catch(() => {})}>
            <option value="">the first step</option>
            {strand.steps.map((s, i) => <option key={s.id} value={i}>{s.code} {s.name}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1">
          <span className="text-muted-foreground">to</span>
          <select className={SELECT} value={m.toStep ?? ""} aria-label={`${m.name} applies to step`}
            onChange={(e) => patch({ toStep: e.target.value === "" ? null : Number(e.target.value) }, { toStep: m.toStep }).catch(() => {})}>
            <option value="">the last step</option>
            {strand.steps.map((s, i) => <option key={s.id} value={i}>{s.code} {s.name}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1" title="Offered only while this option is chosen (Throat ← Region Mouth)">
          <span className="text-muted-foreground">Only with</span>
          <select className={SELECT} value={m.requiresOptionId ?? ""} aria-label={`${m.name} needs option`}
            onChange={(e) => patch({ requiresOptionId: e.target.value || null }, { requiresOptionId: m.requiresOptionId }).catch(() => {})}>
            <option value="">— always</option>
            {requirable.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
        {strand.kind === "OPENINGS" && (
          <label className="flex items-center gap-1" title="Offered only while this opening is filled (Anal focus ← a filled anus)">
            <span className="text-muted-foreground">Only with filled</span>
            <select className={SELECT} value={m.requiresOpening ?? ""} aria-label={`${m.name} needs a filled opening`}
              onChange={(e) => patch({ requiresOpening: (e.target.value || null) as "PUSSY" | "ANUS" | "MOUTH" | null }, { requiresOpening: m.requiresOpening }).catch(() => {})}>
              <option value="">— any</option>
              <option value="PUSSY">pussy</option>
              <option value="ANUS">anus</option>
              <option value="MOUTH">mouth</option>
            </select>
          </label>
        )}
        <SpheresTextInput value={m.hint} label={`Hint of ${m.name}`} placeholder="Hint…" optional onCommit={(v) => patch({ hint: v })} className="min-w-[12rem] flex-1 text-xs" />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="w-[4.5rem] px-1 font-medium">Order</th>
              <th className="min-w-[10rem] px-1 font-medium">Option</th>
              {OPTION_COLS.map((c) => <th key={c.key} className="w-14 px-1 text-right font-medium" title={c.hint}>{c.label}</th>)}
              <th className="w-12 px-1 text-center font-medium" title="Needs a man among the people chosen (Cum, Penis)">Man</th>
              <th className="w-14 px-1 text-center font-medium" title="Chosen when the act starts">Default</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {m.options.map((o, i) => <SpheresOptionRow key={o.id} modifier={m} option={o} index={i} onDelete={() => setDeleting(o)} />)}
          </tbody>
        </table>
      </div>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!adding.trim()) return;
          save(() => createOptionAction(m.id, { name: adding, points: 0 })).then(() => setAdding("")).catch(() => {});
        }}
      >
        <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="New option" aria-label={`New option of ${m.name}`}
          className="h-7 min-w-0 flex-1 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring sm:max-w-xs" />
        <button type="submit" disabled={!adding.trim()} className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 px-2 text-xs font-semibold hover:bg-muted/50 disabled:opacity-40">
          <Plus size={13} /> Option
        </button>
      </form>

      {deleting === "modifier" && (
        <SpheresDeleteDialog
          what={`modifier “${m.name}”`}
          targets={[]}
          allowNone
          loadUsage={loadUsage}
          onDelete={() => save(() => deleteModifierAction(m.id))}
          onClose={() => setDeleting(null)}
        />
      )}
      {deletingOption && (
        <SpheresDeleteDialog
          what={`option “${deletingOption.name}”`}
          targets={m.options.filter((o) => o.id !== deletingOption.id).map((o) => ({ id: o.id, label: o.name }))}
          allowNone
          loadUsage={loadUsage}
          onDelete={(to) => save(() => deleteOptionAction(deletingOption.id, to))}
          onClose={() => setDeleting(null)}
        />
      )}
    </section>
  );
}
