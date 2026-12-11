"use client";

import { useState } from "react";
import Link from "next/link";
import { Ban, Plus, Settings } from "lucide-react";
import { replacedBySentences } from "@/lib/intensity-spheres";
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
  // a strand that reads sentences says Region, Depth, … in them — such modifiers stay listed, but as what they are
  // now: without effect (2026-12-11 — a value set there looked set and counted nothing)
  const live = strand.modifiers.filter((m) => !replacedBySentences(strand, m));
  const dead = strand.modifiers.filter((m) => replacedBySentences(strand, m));
  const fmt = (v: number) => (v > 0 ? `+${v}` : String(v));
  return (
    <div className="space-y-3">
      {!strand.modifiers.length && <p className="text-sm text-muted-foreground">No modifiers yet.</p>}
      {live.length > 1 && (
        <p className="text-xs text-muted-foreground">{live.length} modifiers — click one to edit its options;{" "}
          <Settings size={12} className="inline-block align-[-2px]" aria-label="the settings button" /> holds its settings.</p>
      )}
      {live.map((m) => (
        <SpheresModifierCard key={m.id} strand={strand} sites={sites} modifier={m} index={strand.modifiers.indexOf(m)} open={isOpen(m)} onToggle={() => setOpen(isOpen(m) ? null : { id: m.id })} />
      ))}
      {dead.length > 0 && (
        <section aria-label="Replaced by sentences — without effect" className="space-y-2 rounded-lg border border-dashed border-white/15 p-3" data-testid="modifiers-replaced">
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <Ban size={14} className="mt-px shrink-0 text-amber-300" aria-hidden="true" />
            <span>
              <strong className="text-foreground">Without effect — replaced by sentences.</strong> This strand reads sentences (<em>who · does · where</em>);
              where and how are said there, and their values are set under{" "}
              <Link href="?part=contacts&ctab=sites" className="underline underline-offset-2 hover:text-foreground">Places &amp; actions › Sites</Link>
              {" "}and{" "}<Link href="?part=contacts&ctab=actions" className="underline underline-offset-2 hover:text-foreground">Actions</Link>.
              The values below are not counted and not offered on the card.
            </span>
          </p>
          {dead.map((m) => (
            <div key={m.id} className="text-xs text-muted-foreground/70" data-testid="modifier-replaced">
              <span className="font-semibold line-through decoration-white/30">{m.name}</span>
              {m.options.length > 0 && <span> — {m.options.map((o) => `${o.name} ${fmt(o.points)}`).join(" · ")}</span>}
            </div>
          ))}
        </section>
      )}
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
