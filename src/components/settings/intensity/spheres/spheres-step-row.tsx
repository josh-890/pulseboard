"use client";

import { ArrowDown, ArrowUp, ChevronRight, Trash2 } from "lucide-react";
import { IntensityValue } from "@/components/intensity/intensity-value";
import type { SpheresCatalog, SpheresStep } from "@/lib/services/intensity-spheres-catalog-service";
import type { StepPatch } from "@/lib/services/intensity-spheres-editor-service";
import { cn } from "@/lib/utils";
import { SpheresValueInput } from "./spheres-value-input";
import { SpheresTextInput } from "./spheres-text-input";

export type SpheresStepRowProps = {
  step: SpheresStep;
  index: number;
  count: number;
  max: number;
  boundaries: SpheresCatalog["boundaries"];
  /** An abuse strand's step: a frame, with its surcharge (2026-12-10) */
  frame?: boolean;
  open: boolean;
  onToggle: () => void;
  onPatch: (p: StepPatch, old: StepPatch, withUndo?: boolean) => Promise<unknown>;
  onMove: (toIndex: number) => void;
  onDelete: () => void;
};

const VALUE_COLS = [
  { key: "valueSelf", label: "Self", hint: "Alone, by herself — empty: she cannot do it alone" },
  { key: "valueReceives", label: "Receives", hint: "Done to her by another — empty: no such role" },
  { key: "valueGives", label: "Gives", hint: "She does it to another — empty: no such role" },
] as const;

const ICON_BTN =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const CHIP = "rounded-full border border-muted-foreground/30 px-1.5 py-px text-[11px] leading-4 text-muted-foreground";
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

// A step of the strand (accordion 2026-12-08): closed, one line — code, name, its description in grey, the three
// values as heat pills and chips for what is set (+man, both, needs others, the boundary it starts); open, every
// field to edit, ↑↓ and delete.
export function SpheresStepRow({ step: st, index, count, max, boundaries, frame = false, open, onToggle, onPatch, onMove, onDelete }: SpheresStepRowProps) {
  const bodyId = `step-body-${st.id}`;
  const chips = [
    ...(st.manBonus ? [`+man ${fmt(st.manBonus)}`] : []),
    ...(st.valueReceives != null && st.valueGives != null && st.bothAllowed ? ["both"] : []),
    ...(st.needsOthers ? ["needs others"] : []),
    ...(st.anusPoints ? [`anus ${st.anusPoints > 0 ? "+" : ""}${fmt(st.anusPoints)}`] : []),
    ...(st.includesSize ? ["is the size"] : []),
    ...(frame && st.frameSurcharge ? [`on top +${fmt(st.frameSurcharge)}`] : []),
  ];
  return (
    <li className={cn("rounded-md transition-colors duration-150", open ? "bg-muted/25 ring-1 ring-primary/30" : "hover:bg-muted/20")} data-testid={`step-${st.code}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={bodyId}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <ChevronRight size={14} aria-hidden="true" className={cn("shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none", open && "rotate-90")} />
        <span className="w-9 shrink-0 font-mono text-xs text-muted-foreground">{st.code}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{st.name}</span>
          {st.description && <span className="block truncate text-[11px] text-muted-foreground">{st.description}</span>}
        </span>
        <span className="hidden shrink-0 flex-wrap justify-end gap-1 md:flex">
          {chips.map((c) => <span key={c} className={CHIP}>{c}</span>)}
          {st.boundary && <span className={cn(CHIP, "border-dashed")} title="The boundary it starts">{st.boundary.title}</span>}
        </span>
        <span className="flex shrink-0 gap-1" aria-label="Self · Receives · Gives">
          {VALUE_COLS.map((c) => (
            <span key={c.key} title={`${c.label}: ${st[c.key] ?? "—"}`}><IntensityValue value={st[c.key]} max={max} className="text-xs" /></span>
          ))}
        </span>
      </button>

      {open && (
        <div id={bodyId} className="ml-4 space-y-3 border-l-2 border-primary/20 py-2 pl-4 pr-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex items-center gap-1">
              <span className="text-muted-foreground">Code</span>
              <SpheresTextInput value={st.code} label={`Code of ${st.name}`} onCommit={(v) => onPatch({ code: v ?? "" }, {}, false)} className="w-16 font-mono text-xs" />
            </label>
            <label className="flex min-w-[14rem] flex-1 items-center gap-1">
              <span className="text-muted-foreground">Name</span>
              <SpheresTextInput value={st.name} label={`Name of ${st.code}`} onCommit={(v) => onPatch({ name: v ?? "" }, {}, false)} className="font-medium" />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {VALUE_COLS.map((c) => (
              <label key={c.key} className="flex items-center gap-1" title={c.hint}>
                <span className="text-muted-foreground">{c.label}</span>
                <SpheresValueInput value={st[c.key]} label={`${c.label} of ${st.code}`} allowNull onCommit={(v) => onPatch({ [c.key]: v }, { [c.key]: st[c.key] })} className="w-14" />
              </label>
            ))}
            <label className="flex items-center gap-1" title="Added for her when a man is among the others (both roles)">
              <span className="text-muted-foreground">Man</span>
              <SpheresValueInput value={st.manBonus} label={`Man surcharge of ${st.code}`} allowNegative prefix="+" onCommit={(v) => onPatch({ manBonus: v ?? 0 }, { manBonus: st.manBonus })} className="w-14" />
            </label>
            <label className="flex items-center gap-1" title="Added for her when a sentence of the act touches her anus — high where the anus in the picture is a step of its own, empty where the whole region is shown anyway. On an abuse step: added to the frame.">
              <span className="text-muted-foreground">Anus</span>
              <SpheresValueInput value={st.anusPoints} label={`Anal premium of ${st.code}`} allowNull allowNegative prefix="+" onCommit={(v) => onPatch({ anusPoints: v }, { anusPoints: st.anusPoints })} className="w-14" />
            </label>
            <label className="flex items-center gap-1.5" title="The step already is the size (a fist, something very large): what fills an opening brings no load of its own">
              <input type="checkbox" checked={st.includesSize} aria-label={`${st.code} already is the size`} className="h-3.5 w-3.5 accent-primary"
                onChange={(e) => onPatch({ includesSize: e.target.checked }, { includesSize: st.includesSize }).catch(() => {})} />
              Is the size
            </label>
            {frame && (
              <label className="flex items-center gap-1" title="The frame lifts the act to this step's value — and adds this on top of the act; the higher counts. 0: the frame only lifts.">
                <span className="text-muted-foreground">On top</span>
                <SpheresValueInput value={st.frameSurcharge} label={`Frame surcharge of ${st.code}`} prefix="+" onCommit={(v) => onPatch({ frameSurcharge: v ?? 0 }, { frameSurcharge: st.frameSurcharge })} className="w-14" />
              </label>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {st.valueReceives != null && st.valueGives != null ? (
              <label className="flex items-center gap-1.5" title="“Both” (each gives and receives) is offered">
                <input type="checkbox" checked={st.bothAllowed} aria-label={`Both offered on ${st.code}`} className="h-3.5 w-3.5 accent-primary"
                  onChange={(e) => onPatch({ bothAllowed: e.target.checked }, { bothAllowed: st.bothAllowed }).catch(() => {})} />
                Both offered
              </label>
            ) : (
              <span className="text-[11px] text-muted-foreground" title="“Both” — each gives and receives — needs a Receives and a Gives value">Both: needs Receives and Gives</span>
            )}
            <label className="flex items-center gap-1.5" title="Only with another person (Kissing)">
              <input type="checkbox" checked={st.needsOthers} aria-label={`${st.code} needs another person`} className="h-3.5 w-3.5 accent-primary"
                onChange={(e) => onPatch({ needsOthers: e.target.checked }, { needsOthers: st.needsOthers }).catch(() => {})} />
              Needs others
            </label>
            <label className="flex items-center gap-1">
              <span className="text-muted-foreground">Starts the boundary</span>
              <select value={st.boundaryId ?? ""} aria-label={`Boundary of ${st.code}`} onChange={(e) => onPatch({ boundaryId: e.target.value || null }, {}, false).catch(() => {})}
                className="h-7 rounded-md border border-white/15 bg-muted/30 px-1 text-xs focus:outline-none focus:ring-1 focus:ring-ring">
                <option value="">—</option>
                {boundaries.map((b) => <option key={b.id} value={b.id}>{b.value} · {b.title}</option>)}
              </select>
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-muted-foreground">Description</span>
            <SpheresTextInput value={st.description} label={`Description of ${st.code}`} placeholder="What one sees on this step…" optional multiline onCommit={(v) => onPatch({ description: v }, {}, false)} />
          </label>
          <div className="flex items-center gap-1">
            <button type="button" className={ICON_BTN} disabled={index === 0} aria-label={`Move ${st.code} up`} title="Move up" onClick={() => onMove(index - 1)}><ArrowUp size={14} /></button>
            <button type="button" className={ICON_BTN} disabled={index === count - 1} aria-label={`Move ${st.code} down`} title="Move down" onClick={() => onMove(index + 1)}><ArrowDown size={14} /></button>
            <button type="button" className={ICON_BTN} aria-label={`Delete ${st.code}`} title="Delete…" onClick={onDelete}><Trash2 size={14} /></button>
          </div>
        </div>
      )}
    </li>
  );
}
