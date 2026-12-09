"use client";

import { useState } from "react";
import { Plus, Settings } from "lucide-react";
import type { ContactSite, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import { createModifierAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { SpheresModifierCard, MODIFIER_KINDS } from "./spheres-modifier-card";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresModifiersTabProps = { strand: SpheresStrand; sites: ContactSite[] };

// The strand's modifiers (S4b), in the card's order — an accordion (2026-12-08): each closed card sums itself up in a
// line, one is open to edit. A rename of a modifier or option rewrites the strand's presets.
export function SpheresModifiersTab({ strand, sites }: SpheresModifiersTabProps) {
  const { save } = useSpheresEdit();
  const [adding, setAdding] = useState<{ name: string; kind: (typeof MODIFIER_KINDS)[number]["id"] }>({ name: "", kind: "ONE" });
  // The open card, by id — or by name right after adding it (the id arrives with the refresh)
  const [open, setOpen] = useState<{ id?: string; name?: string } | null>(null);
  const isOpen = (m: { id: string; name: string }) => open != null && (open.id === m.id || (open.id == null && open.name === m.name));
  return (
    <div className="space-y-3">
      {!strand.modifiers.length && <p className="text-sm text-muted-foreground">No modifiers yet.</p>}
      {strand.modifiers.length > 1 && (
        <p className="text-xs text-muted-foreground">{strand.modifiers.length} modifiers — click one to edit its options;{" "}
          <Settings size={12} className="inline-block align-[-2px]" aria-label="the settings button" /> holds its settings.</p>
      )}
      {strand.modifiers.map((m, i) => (
        <SpheresModifierCard key={m.id} strand={strand} sites={sites} modifier={m} index={i} open={isOpen(m)} onToggle={() => setOpen(isOpen(m) ? null : { id: m.id })} />
      ))}
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!adding.name.trim()) return;
          const name = adding.name.trim();
          save(() => createModifierAction(strand.id, adding)).then(() => { setAdding({ name: "", kind: "ONE" }); setOpen({ name }); }).catch(() => {});
        }}
      >
        <input value={adding.name} onChange={(e) => setAdding((a) => ({ ...a, name: e.target.value }))} placeholder="New modifier" aria-label="New modifier name"
          className="h-8 min-w-0 flex-1 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring sm:max-w-xs" />
        <select value={adding.kind} onChange={(e) => setAdding((a) => ({ ...a, kind: e.target.value as typeof a.kind }))} aria-label="New modifier kind"
          className="h-8 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring">
          {MODIFIER_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
        </select>
        <button type="submit" disabled={!adding.name.trim()}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-white/15 px-3 text-xs font-semibold transition-colors duration-150 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40">
          <Plus size={14} /> Modifier
        </button>
      </form>
    </div>
  );
}
