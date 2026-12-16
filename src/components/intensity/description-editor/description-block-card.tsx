"use client";

import type { ReactNode } from "react";
import { ChevronDown, ChevronRight, Link2, Save, Star, Ungroup, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type DescriptionBlockCardProps = {
  name: string;
  /** one line of its key parameters, shown while collapsed ("Pussy D5 · Anus D4 · spread Buttocks") */
  summary: string;
  open: boolean;
  onToggle: () => void;
  onRename: (name: string) => void;
  onDissolve: () => void;
  onRemove: () => void;
  /** Save the block as a template (photo mode only) */
  onSaveTemplate?: () => void;
  children: ReactNode;
  /** collapsed: the details that vary, editable in place (2026-12-16) */
  params?: ReactNode;
  /** linked to a template: this photo as one of its favourites (good examples) */
  favorite?: { on: boolean; onToggle: () => void };
  /** against what is saved: ghost = suggested, changed = something inside is new or changed (2026-12-16) */
  marked?: "ghost" | "changed" | null;
  /** it comes from a template or was saved as one (violet + 🔗 = a template, 2026-12-16) */
  template?: boolean;
};

const ICON = "rounded p-0.5 text-white/45 transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60";

// A block (decided 2026-12-16 — Simulink subsystems, Blender node groups): a named group of sentences on this photo,
// open or collapsed to one line with its key parameters. It counts nothing of its own — the sentences do.
export function DescriptionBlockCard({ name, summary, open, onToggle, onRename, onDissolve, onRemove, onSaveTemplate, children, params, favorite, marked, template }: DescriptionBlockCardProps) {
  return (
    <div className={cn("rounded-md border", template ? "border-l-4 bg-violet-500/[0.12]" : "bg-sky-300/[0.04]",
      marked === "ghost" ? "border-2 border-dashed border-sky-300" : marked === "changed" ? "border-2 border-amber-300" : template ? "border-violet-400/70" : "border-sky-300/25",
      template && "border-l-violet-400")}
      data-testid="description-block" data-mark={marked ?? undefined} data-template={template || undefined}>
      <div className={cn("flex items-center gap-1 px-1 py-0.5", template && "rounded-t-md bg-violet-500/20")}>
        <button type="button" onClick={onToggle} aria-expanded={open} aria-label={open ? `Collapse ${name}` : `Open ${name}`} className={ICON}>
          {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>
        <input defaultValue={name} key={name} aria-label="Name of the block" onBlur={(e) => { if (e.target.value.trim() && e.target.value !== name) onRename(e.target.value); }}
          className="h-6 w-36 min-w-0 rounded border border-transparent bg-transparent px-1 text-[12px] font-semibold text-white hover:border-white/15 focus:border-white/30 focus:outline-none" />
        {template && <Link2 size={12} className="shrink-0 text-violet-300" aria-label="from a template" />}
        {marked === "changed" && <span className="text-[11px] text-amber-300" aria-label="changed" title="Something inside is new or changed — not saved yet">●</span>}
        {!open && !params && <span className="min-w-0 flex-1 truncate text-[11px] text-white/55" data-testid="description-block-summary">{summary}</span>}
        <span className={cn("ml-auto flex items-center gap-0.5", !open && "ml-0")}>
          {favorite && (
            <button type="button" onClick={favorite.onToggle} aria-pressed={favorite.on} aria-label={favorite.on ? `This photo is a favourite of ${name} — take it off` : `Mark this photo as a favourite of ${name}`}
              title={favorite.on ? "A favourite of the template — shown first in its preview (click: take off)" : "Mark as a favourite of the template — a good example (at most three)"}
              className={cn(ICON, favorite.on && "text-amber-300 hover:text-amber-200")}>
              <Star size={12} fill={favorite.on ? "currentColor" : "none"} />
            </button>
          )}
          {onSaveTemplate && <button type="button" onClick={onSaveTemplate} aria-label={`Save ${name} as a template`} title="Save as a template" className={ICON}><Save size={12} /></button>}
          <button type="button" onClick={onDissolve} aria-label={`Dissolve ${name}`} title="Dissolve — the sentences stay" className={ICON}><Ungroup size={12} /></button>
          <button type="button" onClick={onRemove} aria-label={`Remove ${name}`} title="Remove the block with its sentences" className={ICON}><X size={12} /></button>
        </span>
      </div>
      {open && <div className="space-y-1 px-1.5 pb-1.5">{children}</div>}
      {!open && params && <div className="space-y-0.5 px-1.5 pb-1.5 pl-6">{params}</div>}
    </div>
  );
}
