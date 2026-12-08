"use client";

import { ArrowDown, ArrowUp, Info, Pencil, Trash2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { SpheresModifier, SpheresOption } from "@/lib/services/intensity-spheres-catalog-service";
import { moveOptionAction, updateOptionAction } from "@/lib/actions/intensity-spheres-editor-actions";
import type { OptionPatch } from "@/lib/services/intensity-spheres-editor-service";
import { cn } from "@/lib/utils";
import { SpheresValueInput } from "./spheres-value-input";
import { SpheresTextInput } from "./spheres-text-input";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresOptionRowProps = {
  modifier: SpheresModifier;
  option: SpheresOption;
  index: number;
  onDelete: () => void;
};

/** The role columns, edited behind ✎ — empty = the same as Points */
export const ROLE_COLS = [
  { key: "pointsReceiver", label: "Receiver", hint: "For the receiver when it differs from herself (an anal origin counts for the one expelling) — empty: the same" },
  { key: "pointsGiver", label: "Giver", hint: "For the giver — empty: the same" },
  { key: "pointsGiverMan", label: "Giver · man", hint: "For the giver when a man is the counterpart (Rimming) — empty: as the giver" },
] as const;

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
/** "+1.5", "−1", "0" */
export const signed = (v: number) => (v > 0 ? `+${fmt(v)}` : v < 0 ? `−${fmt(-v)}` : "0");

/** What differs by role, in words: "giver +0.5 · needs a man" — empty when nothing does */
export function roleDiffs(o: SpheresOption): string[] {
  const out: string[] = [];
  if (o.pointsReceiver != null) out.push(`receiver ${signed(o.pointsReceiver)}`);
  if (o.pointsGiver != null) out.push(`giver ${signed(o.pointsGiver)}`);
  if (o.pointsGiverMan != null) out.push(`giver·man ${signed(o.pointsGiverMan)}`);
  if (o.needsMen) out.push("needs a man");
  return out;
}

const ICON_BTN =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";

// One option of a modifier (S4b, quieter 2026-12-08): its name with the hint behind ⓘ, its points, what differs by
// role behind ✎ (shown only when something does), whether it is chosen by default.
export function SpheresOptionRow({ modifier, option: o, index, onDelete }: SpheresOptionRowProps) {
  const { save, run } = useSpheresEdit();
  const patch = (p: OptionPatch, old?: OptionPatch) => save(() => updateOptionAction(o.id, p), old ? () => updateOptionAction(o.id, old) : undefined);
  const last = modifier.options.length - 1;
  const diffs = roleDiffs(o);
  return (
    <tr className="group border-t border-white/5" data-testid={`option-${modifier.name}-${o.name}`}>
      <td className="whitespace-nowrap py-1 pr-1">
        <span className="opacity-40 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100">
          <button type="button" className={ICON_BTN} disabled={index === 0} aria-label={`Move ${o.name} up`} onClick={() => run(() => moveOptionAction(o.id, -1))}><ArrowUp size={13} /></button>
          <button type="button" className={ICON_BTN} disabled={index === last} aria-label={`Move ${o.name} down`} onClick={() => run(() => moveOptionAction(o.id, 1))}><ArrowDown size={13} /></button>
        </span>
      </td>
      <td className="px-1 py-1">
        <div className="flex items-center gap-1">
          <SpheresTextInput value={o.name} label={`Name of option ${o.name}`} onCommit={(v) => patch({ name: v ?? "" })} className="font-medium" />
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" className={cn(ICON_BTN, o.hint ? "text-primary" : "opacity-40 group-hover:opacity-100")} aria-label={`Hint of ${o.name}${o.hint ? `: ${o.hint}` : " (none)"}`} title={o.hint ?? "Add a hint"}>
                <Info size={13} />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 space-y-1 p-3">
              <p className="text-xs font-semibold">Hint for {o.name}</p>
              <SpheresTextInput value={o.hint} label={`Hint of option ${o.name}`} placeholder="Shown in the card on hover…" optional onCommit={(v) => patch({ hint: v })} className="text-xs" />
            </PopoverContent>
          </Popover>
        </div>
      </td>
      <td className="w-16 px-1 py-1 text-right">
        <SpheresValueInput value={o.points} label={`Points of ${o.name}`} allowNegative onCommit={(v) => patch({ points: v ?? 0 }, { points: o.points })} />
      </td>
      <td className="px-1 py-1">
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Roles of ${o.name}${diffs.length ? `: ${diffs.join(", ")}` : ": the same for all"}`}
              className="inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-1 text-left text-xs text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {diffs.length ? <span className="truncate text-foreground">{diffs.join(" · ")}</span> : <span className="opacity-0 transition-opacity group-hover:opacity-100">same for all</span>}
              <Pencil size={11} className="shrink-0 opacity-60" aria-hidden="true" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 space-y-2 p-3">
            <p className="text-xs font-semibold">{o.name} by role</p>
            <p className="text-[11px] text-muted-foreground">Points {signed(o.points)} count for herself and the receiver. Fill a field only where a role differs.</p>
            {ROLE_COLS.map((c) => (
              <label key={c.key} className="flex items-center justify-between gap-2 text-xs" title={c.hint}>
                <span>{c.label}</span>
                <SpheresValueInput value={o[c.key]} label={`${c.label} of ${o.name}`} allowNull allowNegative className="w-16"
                  onCommit={(v) => patch({ [c.key]: v }, { [c.key]: o[c.key] })} />
              </label>
            ))}
            <label className="flex items-center justify-between gap-2 text-xs" title="Offered only with a man among the people chosen (Cum, Penis)">
              <span>Needs a man</span>
              <input type="checkbox" checked={o.needsMen} aria-label={`${o.name} needs a man`} className="h-4 w-4 accent-primary"
                onChange={(e) => patch({ needsMen: e.target.checked }).catch(() => {})} />
            </label>
          </PopoverContent>
        </Popover>
      </td>
      <td className="w-16 px-1 py-1 text-center">
        <input type="checkbox" checked={o.isDefault} aria-label={`${o.name} is the default`} title="Chosen when the act starts" className="h-4 w-4 accent-primary"
          onChange={(e) => patch({ isDefault: e.target.checked }, { isDefault: o.isDefault }).catch(() => {})} />
      </td>
      <td className="w-8 py-1">
        <button type="button" className={cn(ICON_BTN, "opacity-40 group-focus-within:opacity-100 group-hover:opacity-100")} aria-label={`Delete option ${o.name}`} title="Delete…" onClick={onDelete}><Trash2 size={13} /></button>
      </td>
    </tr>
  );
}
