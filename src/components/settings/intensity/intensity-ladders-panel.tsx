"use client";

import { ChevronDown, ChevronUp, Trash2 } from "lucide-react";
import { InlineEditable } from "@/components/shared/inline-editable";
import {
  createIntensityLadderAction,
  deleteIntensityLadderAction,
  moveIntensityLadderAction,
  updateIntensityLadderAction,
} from "@/lib/actions/intensity-catalog-actions";
import { ladderColor, LADDER_COLORS, type LadderColor } from "@/lib/intensity-ladders";
import type { IntensityCatalog } from "@/lib/services/intensity-catalog-service";
import { cn } from "@/lib/utils";
import { IntensityAddInput } from "./intensity-add-input";
import { useCatalogCall } from "./use-catalog-call";

export type IntensityLaddersPanelProps = {
  ladders: IntensityCatalog["ladders"];
};

const ICON = "text-muted-foreground hover:text-foreground hover:bg-muted/60 rounded p-1 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

// The ladders (2026-12-01): families of acts rising over the levels across the
// columns. Name, colour (the tint of its acts on the board), order (the
// legend's). An act is put on its ladder in its panel.
export function IntensityLaddersPanel({ ladders }: IntensityLaddersPanelProps) {
  const { call, run } = useCatalogCall();
  // The next ladder takes the first colour no ladder has yet
  const used = new Set(ladders.map((l) => l.color));
  const nextColor = (Object.keys(LADDER_COLORS) as LadderColor[]).find((c) => !used.has(c)) ?? "slate";
  return (
    <div className="space-y-2 rounded-2xl border border-white/20 bg-card/70 p-3 shadow-sm backdrop-blur-md dark:border-white/10" data-testid="intensity-ladders">
      {ladders.length === 0 && <p className="text-muted-foreground px-1 text-xs italic">No ladders yet.</p>}
      <ul className="space-y-1">
        {ladders.map((l, i) => (
          <li key={l.id} className="flex items-center gap-2 rounded-md px-1 py-0.5">
            <span className={cn("rounded-md border px-2 py-0.5 text-xs font-medium", ladderColor(l.color).card)}>
              <InlineEditable value={l.name} onSave={(name) => call(() => updateIntensityLadderAction(l.id, { name }))}>
                <span>{l.name}</span>
              </InlineEditable>
            </span>
            <span className="text-muted-foreground text-[11px] tabular-nums">{l._count.acts} acts</span>
            <span className="ml-auto flex flex-wrap items-center gap-0.5" role="radiogroup" aria-label={`Colour of ${l.name}`}>
              {(Object.keys(LADDER_COLORS) as LadderColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={l.color === c}
                  aria-label={LADDER_COLORS[c].label}
                  title={LADDER_COLORS[c].label}
                  onClick={() => run(() => updateIntensityLadderAction(l.id, { color: c }))}
                  className={cn(
                    "h-3.5 w-3.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    LADDER_COLORS[c].dot,
                    l.color === c ? "ring-foreground ring-2 ring-offset-1 ring-offset-background" : "opacity-50 hover:opacity-100",
                  )}
                />
              ))}
            </span>
            <button type="button" className={ICON} disabled={i === 0} aria-label={`Move ${l.name} up`} onClick={() => run(() => moveIntensityLadderAction(l.id, -1))}>
              <ChevronUp size={13} aria-hidden />
            </button>
            <button type="button" className={ICON} disabled={i === ladders.length - 1} aria-label={`Move ${l.name} down`} onClick={() => run(() => moveIntensityLadderAction(l.id, 1))}>
              <ChevronDown size={13} aria-hidden />
            </button>
            <button type="button" className={ICON} aria-label={`Delete the ladder ${l.name}`} title="Its acts stay, without a ladder" onClick={() => run(() => deleteIntensityLadderAction(l.id))}>
              <Trash2 size={13} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <IntensityAddInput placeholder="New ladder…" label="Add a ladder" onAdd={(name) => call(() => createIntensityLadderAction(name, nextColor))} />
    </div>
  );
}
