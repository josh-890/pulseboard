"use client";

import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import type { SpheresModifier, SpheresOption } from "@/lib/services/intensity-spheres-catalog-service";
import { moveOptionAction, updateOptionAction } from "@/lib/actions/intensity-spheres-editor-actions";
import type { OptionPatch } from "@/lib/services/intensity-spheres-editor-service";
import { SpheresValueInput } from "./spheres-value-input";
import { SpheresTextInput } from "./spheres-text-input";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresOptionRowProps = {
  modifier: SpheresModifier;
  option: SpheresOption;
  index: number;
  onDelete: () => void;
};

export const OPTION_COLS = [
  { key: "points", label: "Points", hint: "For herself and the receiver", nullable: false },
  { key: "pointsReceiver", label: "Receiver", hint: "For the receiver when it differs from herself (an anal origin counts for the one expelling) — empty: the same", nullable: true },
  { key: "pointsGiver", label: "Giver", hint: "For the giver — empty: the same", nullable: true },
  { key: "pointsGiverMan", label: "Giver · man", hint: "For the giver when a man is the counterpart (Rimming) — empty: as the giver", nullable: true },
] as const;

const ICON_BTN =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";

// One option of a modifier (S4b): its points per role, whether it needs a man, whether it is chosen by default.
export function SpheresOptionRow({ modifier, option: o, index, onDelete }: SpheresOptionRowProps) {
  const { save, run } = useSpheresEdit();
  const patch = (p: OptionPatch, old?: OptionPatch) => save(() => updateOptionAction(o.id, p), old ? () => updateOptionAction(o.id, old) : undefined);
  const last = modifier.options.length - 1;
  return (
    <tr className="border-t border-white/5 align-top" data-testid={`option-${modifier.name}-${o.name}`}>
      <td className="whitespace-nowrap px-1 py-1">
        <button type="button" className={ICON_BTN} disabled={index === 0} aria-label={`Move ${o.name} up`} onClick={() => run(() => moveOptionAction(o.id, -1))}><ArrowUp size={14} /></button>
        <button type="button" className={ICON_BTN} disabled={index === last} aria-label={`Move ${o.name} down`} onClick={() => run(() => moveOptionAction(o.id, 1))}><ArrowDown size={14} /></button>
      </td>
      <td className="px-1 py-1">
        <SpheresTextInput value={o.name} label={`Name of option ${o.name}`} onCommit={(v) => patch({ name: v ?? "" })} className="font-medium" />
        <SpheresTextInput value={o.hint} label={`Hint of option ${o.name}`} placeholder="Hint…" optional onCommit={(v) => patch({ hint: v })} className="text-xs text-muted-foreground" />
      </td>
      {OPTION_COLS.map((c) => (
        <td key={c.key} className="px-1 py-1 text-right">
          <SpheresValueInput value={o[c.key]} label={`${c.label} of ${o.name}`} allowNull={c.nullable} allowNegative
            onCommit={(v) => patch({ [c.key]: c.nullable ? v : (v ?? 0) }, { [c.key]: o[c.key] })} />
        </td>
      ))}
      <td className="px-1 py-1 text-center">
        <input type="checkbox" checked={o.needsMen} aria-label={`${o.name} needs a man`} className="mt-1.5 h-4 w-4 accent-primary"
          onChange={(e) => patch({ needsMen: e.target.checked }).catch(() => {})} />
      </td>
      <td className="px-1 py-1 text-center">
        <input type="checkbox" checked={o.isDefault} aria-label={`${o.name} is the default`} className="mt-1.5 h-4 w-4 accent-primary"
          onChange={(e) => patch({ isDefault: e.target.checked }, { isDefault: o.isDefault }).catch(() => {})} />
      </td>
      <td className="px-1 py-1">
        <button type="button" className={ICON_BTN} aria-label={`Delete option ${o.name}`} title="Delete…" onClick={onDelete}><Trash2 size={14} /></button>
      </td>
    </tr>
  );
}
