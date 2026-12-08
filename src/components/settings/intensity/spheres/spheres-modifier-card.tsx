"use client";

import { useCallback, useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Plus, Settings2, Trash2 } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { SpheresTextInput } from "./spheres-text-input";
import { SpheresDeleteDialog } from "./spheres-delete-dialog";
import { SpheresOptionRow, roleDiffs, signed } from "./spheres-option-row";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresModifierCardProps = {
  strand: SpheresStrand;
  modifier: SpheresModifier;
  index: number;
  open: boolean;
  onToggle: () => void;
};

export const MODIFIER_KINDS = [
  { id: "TOGGLE", label: "Toggle", hint: "On or off" },
  { id: "ONE", label: "One of", hint: "One option at a time" },
  { id: "MULTI", label: "Several", hint: "Any number of options; the highest counts" },
] as const;

const FLAGS = [
  { key: "load", label: "Load", chip: "load on her", hint: "A load on her body: counts for herself and the receiver, never for the giver" },
  { key: "giverOnly", label: "Giver only", chip: "giver only", hint: "Counts for the giver only (Deep)" },
  { key: "perPerson", label: "Per person", chip: "per woman", hint: "Belongs to each woman, not to the act (Climax: per receiving woman)" },
  { key: "required", label: "Required", chip: "required", hint: "One option must be chosen — no “—” (Oral: the target)" },
  { key: "isTbd", label: "Value open", chip: "value open ?", hint: "Its value is still open — the card shows “?”" },
] as const;

const KIND_CHIP: Record<SpheresModifier["kind"], string> = { TOGGLE: "toggle", ONE: "one of", MULTI: "several · highest counts" };
const OPENING: Record<string, string> = { PUSSY: "pussy", ANUS: "anus", MOUTH: "mouth" };

const ICON_BTN =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const SELECT = "h-7 rounded-md border border-white/15 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring";
const CHIP = "rounded-full border border-white/15 px-1.5 py-px text-[11px] leading-4 text-muted-foreground";

/** The chips that say how a modifier behaves — only what differs from the plain case */
function behaviourChips(strand: SpheresStrand, m: SpheresModifier): string[] {
  const out = [KIND_CHIP[m.kind]];
  for (const f of FLAGS) if (m[f.key]) out.push(f.chip);
  const code = (i: number | null) => (i == null ? null : strand.steps[i]?.code ?? `#${i + 1}`);
  if (m.fromStep != null || m.toStep != null) {
    const from = code(m.fromStep) ?? strand.steps[0]?.code ?? "";
    const to = code(m.toStep) ?? strand.steps[strand.steps.length - 1]?.code ?? "";
    out.push(from === to ? `only ${from}` : `${from}–${to}`);
  }
  if (m.requiresOptionId) {
    const req = strand.modifiers.flatMap((x) => x.options.map((o) => ({ id: o.id, label: o.name }))).find((o) => o.id === m.requiresOptionId);
    out.push(`only with ${req?.label ?? "an option"}`);
  }
  if (m.requiresOpening) out.push(`only with a filled ${OPENING[m.requiresOpening]}`);
  return out;
}

/** "0 … +1", "+2", "−1 … +1.5" */
function pointRange(m: SpheresModifier): string {
  if (!m.options.length) return "";
  const pts = m.options.map((o) => o.points);
  const lo = Math.min(...pts), hi = Math.max(...pts);
  return lo === hi ? signed(hi) : `${signed(lo)} … ${signed(hi)}`;
}

// A modifier of the strand (S4b; accordion 2026-12-08): closed, one line says how it behaves and the options stand
// as chips with their points; open, the options become a slim table and the settings wait behind ⚙.
export function SpheresModifierCard({ strand, modifier: m, index, open, onToggle }: SpheresModifierCardProps) {
  const { save, run } = useSpheresEdit();
  const [deleting, setDeleting] = useState<"modifier" | SpheresOption | null>(null);
  const [adding, setAdding] = useState("");
  const [settings, setSettings] = useState(false);
  const patch = (p: ModifierPatch, old?: ModifierPatch) => save(() => updateModifierAction(m.id, p), old ? () => updateModifierAction(m.id, old) : undefined);
  const last = strand.modifiers.length - 1;
  const requirable = strand.modifiers.filter((x) => x.id !== m.id).flatMap((x) => x.options.map((o) => ({ id: o.id, label: `${x.name} · ${o.name}` })));
  const deletingOption = deleting && deleting !== "modifier" ? deleting : null;
  const loadUsage = useCallback(
    () => (deleting === "modifier" ? getModifierUsageAction(m.id) : getOptionUsageAction(deletingOption?.id ?? "")),
    [deleting, deletingOption, m.id],
  );
  const bodyId = `modifier-body-${m.id}`;
  // A toggle whose one option is itself says everything in its range: no chip line
  const lone = m.options.length === 1 && m.options[0]!.name === m.name && roleDiffs(m.options[0]!).length === 0;

  return (
    <section
      className={cn("rounded-lg border transition-colors duration-150", open ? "border-primary/30 bg-muted/20" : "border-white/10 hover:border-white/20")}
      data-testid={`modifier-${m.name}`}
      aria-label={`Modifier ${m.name}`}
    >
      <div className="flex items-start gap-1 p-2">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={bodyId}
          className="flex min-w-0 flex-1 items-start gap-2 rounded-md p-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronRight size={16} aria-hidden="true" className={cn("mt-0.5 shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none", open && "rotate-90")} />
          <span className="min-w-0 flex-1 space-y-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold">{m.name}</span>
              {behaviourChips(strand, m).map((c) => <span key={c} className={CHIP}>{c}</span>)}
            </span>
            {!open && !lone && (
              <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                {m.options.length === 0 && <span className="italic">no options yet</span>}
                {m.options.map((o) => {
                  const d = roleDiffs(o);
                  return (
                    <span key={o.id} className="whitespace-nowrap">
                      <span className={cn("text-foreground/90", o.isDefault && "underline decoration-dotted underline-offset-2")} title={o.isDefault ? "Default" : undefined}>{o.name}</span>{" "}
                      <span className="tabular-nums">{signed(o.points)}</span>
                      {d.length > 0 && <span className="opacity-70"> ({d.join(", ")})</span>}
                    </span>
                  );
                })}
              </span>
            )}
          </span>
          <span className="shrink-0 pt-0.5 text-xs font-medium tabular-nums text-muted-foreground">{pointRange(m)}</span>
        </button>
        {open && (
          <span className="flex shrink-0 items-center">
            <button type="button" className={ICON_BTN} disabled={index === 0} aria-label={`Move modifier ${m.name} up`} onClick={() => run(() => moveModifierAction(m.id, -1))}><ArrowUp size={14} /></button>
            <button type="button" className={ICON_BTN} disabled={index === last} aria-label={`Move modifier ${m.name} down`} onClick={() => run(() => moveModifierAction(m.id, 1))}><ArrowDown size={14} /></button>
            <button type="button" className={cn(ICON_BTN, settings && "bg-muted/60 text-foreground")} aria-pressed={settings} aria-label={`Settings of ${m.name}`} title="Name, kind, where it applies, flags, hint" onClick={() => setSettings((s) => !s)}><Settings2 size={14} /></button>
            <button type="button" className={ICON_BTN} aria-label={`Delete modifier ${m.name}`} title="Delete…" onClick={() => setDeleting("modifier")}><Trash2 size={14} /></button>
          </span>
        )}
      </div>

      {open && (
        <div id={bodyId} className="space-y-3 px-3 pb-3">
          {settings && (
            <div className="grid gap-3 rounded-md border border-white/10 bg-background/40 p-3 text-xs sm:grid-cols-2" data-testid={`modifier-settings-${m.name}`}>
              <label className="flex items-center gap-2">
                <span className="w-16 text-muted-foreground">Name</span>
                <SpheresTextInput value={m.name} label={`Name of modifier ${m.name}`} onCommit={(v) => patch({ name: v ?? "" })} className="flex-1 font-semibold" />
              </label>
              <label className="flex items-center gap-2">
                <span className="w-16 text-muted-foreground">Kind</span>
                <select className={SELECT} value={m.kind} aria-label={`Kind of ${m.name}`}
                  onChange={(e) => patch({ kind: e.target.value as SpheresModifier["kind"] }, { kind: m.kind }).catch(() => {})}>
                  {MODIFIER_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label} — {k.hint}</option>)}
                </select>
              </label>
              <div className="flex flex-wrap items-center gap-2 sm:col-span-2" title="The steps it applies on">
                <span className="w-16 text-muted-foreground">Applies</span>
                <select className={SELECT} value={m.fromStep ?? ""} aria-label={`${m.name} applies from step`}
                  onChange={(e) => patch({ fromStep: e.target.value === "" ? null : Number(e.target.value) }, { fromStep: m.fromStep }).catch(() => {})}>
                  <option value="">from the first step</option>
                  {strand.steps.map((s, i) => <option key={s.id} value={i}>from {s.code} {s.name}</option>)}
                </select>
                <select className={SELECT} value={m.toStep ?? ""} aria-label={`${m.name} applies to step`}
                  onChange={(e) => patch({ toStep: e.target.value === "" ? null : Number(e.target.value) }, { toStep: m.toStep }).catch(() => {})}>
                  <option value="">to the last step</option>
                  {strand.steps.map((s, i) => <option key={s.id} value={i}>to {s.code} {s.name}</option>)}
                </select>
                <select className={SELECT} value={m.requiresOptionId ?? ""} aria-label={`${m.name} needs option`} title="Offered only while this option is chosen (Throat ← Region Mouth)"
                  onChange={(e) => patch({ requiresOptionId: e.target.value || null }, { requiresOptionId: m.requiresOptionId }).catch(() => {})}>
                  <option value="">always</option>
                  {requirable.map((o) => <option key={o.id} value={o.id}>only with {o.label}</option>)}
                </select>
                {strand.kind === "OPENINGS" && (
                  <select className={SELECT} value={m.requiresOpening ?? ""} aria-label={`${m.name} needs a filled opening`} title="Offered only while this opening is filled (Anal focus ← a filled anus)"
                    onChange={(e) => patch({ requiresOpening: (e.target.value || null) as "PUSSY" | "ANUS" | "MOUTH" | null }, { requiresOpening: m.requiresOpening }).catch(() => {})}>
                    <option value="">any opening</option>
                    <option value="PUSSY">only with a filled pussy</option>
                    <option value="ANUS">only with a filled anus</option>
                    <option value="MOUTH">only with a filled mouth</option>
                  </select>
                )}
              </div>
              <fieldset className="space-y-1.5 sm:col-span-2">
                <legend className="mb-1 text-muted-foreground">Behaviour</legend>
                {FLAGS.map((f) => (
                  <label key={f.key} className="flex items-start gap-2">
                    <input type="checkbox" checked={m[f.key]} className="mt-0.5 h-3.5 w-3.5 accent-primary" aria-label={`${f.label} (${m.name})`}
                      onChange={(e) => patch({ [f.key]: e.target.checked }, { [f.key]: m[f.key] }).catch(() => {})} />
                    <span><span className="font-medium">{f.label}</span> <span className="text-muted-foreground">— {f.hint}</span></span>
                  </label>
                ))}
              </fieldset>
              <label className="flex items-center gap-2 sm:col-span-2">
                <span className="w-16 text-muted-foreground">Hint</span>
                <SpheresTextInput value={m.hint} label={`Hint of ${m.name}`} placeholder="Shown in the card on hover…" optional onCommit={(v) => patch({ hint: v })} className="flex-1 text-xs" />
              </label>
            </div>
          )}
          {!settings && m.hint && <p className="text-xs text-muted-foreground">{m.hint}</p>}

          <div className="overflow-x-auto border-l-2 border-primary/20 pl-2">
            <table className="w-full min-w-[460px] text-sm">
              <thead>
                <tr className="text-left text-[11px] text-muted-foreground">
                  <th className="w-[4.25rem] font-medium"><span className="sr-only">Order</span></th>
                  <th className="px-1 font-medium">Option</th>
                  <th className="w-16 px-1 text-right font-medium" title="For herself and the receiver">Points</th>
                  <th className="px-1 font-medium" title="Where a role counts differently, and whether it needs a man">By role</th>
                  <th className="w-16 px-1 text-center font-medium" title="Chosen when the act starts">Default</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody>
                {m.options.map((o, i) => <SpheresOptionRow key={o.id} modifier={m} option={o} index={i} onDelete={() => setDeleting(o)} />)}
              </tbody>
            </table>
            <form
              className="mt-1 flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!adding.trim()) return;
                save(() => createOptionAction(m.id, { name: adding, points: 0 })).then(() => setAdding("")).catch(() => {});
              }}
            >
              <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="New option" aria-label={`New option of ${m.name}`}
                className="h-7 min-w-0 flex-1 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring sm:max-w-xs" />
              <button type="submit" disabled={!adding.trim()} className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 px-2 text-xs font-semibold transition-colors duration-150 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40">
                <Plus size={13} /> Option
              </button>
            </form>
          </div>
        </div>
      )}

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
