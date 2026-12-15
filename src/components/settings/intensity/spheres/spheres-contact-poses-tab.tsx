"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Plus, Trash2 } from "lucide-react";
import type { ContactCatalogData, ContactPose } from "@/lib/services/intensity-spheres-catalog-service";
import { createPoseAction, deletePoseAction, movePoseAction, updatePoseAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { cn } from "@/lib/utils";
import { SpheresTextInput } from "./spheres-text-input";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresContactPosesTabProps = { contacts: ContactCatalogData };

const ICON_BTN =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const toggle = (on: boolean) =>
  cn("rounded-md border px-1.5 py-0.5 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    on ? "border-primary/60 bg-primary/20 font-semibold text-foreground" : "border-muted-foreground/30 text-muted-foreground hover:bg-muted/50 hover:text-foreground");

// The pose names (scene-description, 2026-12-15): an industry name for a posture, read from the photo's tags. Within a
// tag group the pose asks for one of its tags, across groups for all; the most groups met wins, ties by this list's
// order. A hint beside the sentences — no points.
export function SpheresContactPosesTab({ contacts }: SpheresContactPosesTabProps) {
  const { save, run } = useSpheresEdit();
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState("");
  const groups = [...new Set(contacts.poseTags.map((t) => t.groupName))];
  const tagName = (id: string) => contacts.poseTags.find((t) => t.id === id)?.name ?? "?";
  const summary = (p: ContactPose) =>
    groups
      .map((g) => p.tagIds.filter((id) => contacts.poseTags.find((t) => t.id === id)?.groupName === g).map(tagName))
      .filter((x) => x.length)
      .map((x) => x.join(" | "))
      .join(" + ");
  const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        A pose is read from the photo&apos;s tags ({groups.join(", ") || "no posture groups yet"}): within a group it asks for <em>one of</em> its tags,
        across groups for <em>all</em>. The most groups met names her pose; a tie goes to the one higher in this list. It joins the title of her showing
        sentences in the description editor — a hint, no points.
      </p>
      <ul className="space-y-1">
        {contacts.poses.map((p, i) => {
          const isOpen = open === p.id;
          return (
            <li key={p.id} className="rounded-md border border-white/10" data-testid={`pose-${p.name}`}>
              <div className="flex flex-wrap items-center gap-1.5 p-1.5">
                <button type="button" className={ICON_BTN} aria-expanded={isOpen} aria-label={`${isOpen ? "Close" : "Open"} ${p.name}`} onClick={() => setOpen(isOpen ? null : p.id)}>
                  <ChevronRight size={14} className={cn("transition-transform duration-150", isOpen && "rotate-90")} />
                </button>
                <span className="w-40 truncate text-sm font-semibold">{p.name}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {summary(p) || <em>no tag yet — never matches</em>}{p.aliases.length ? ` — also ${p.aliases.join(", ")}` : ""}
                </span>
                <button type="button" className={ICON_BTN} disabled={i === 0} aria-label={`Move ${p.name} up`} onClick={() => run(() => movePoseAction(p.id, -1))}><ArrowUp size={14} /></button>
                <button type="button" className={ICON_BTN} disabled={i === contacts.poses.length - 1} aria-label={`Move ${p.name} down`} onClick={() => run(() => movePoseAction(p.id, 1))}><ArrowDown size={14} /></button>
                <button type="button" className={ICON_BTN} aria-label={`Delete ${p.name}`} onClick={() => { if (confirm(`Delete the pose “${p.name}”?`)) run(() => deletePoseAction(p.id)); }}><Trash2 size={14} /></button>
              </div>
              {isOpen && (
                <div className="space-y-1.5 border-t border-white/10 p-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="w-24 text-muted-foreground">name</span>
                    <SpheresTextInput value={p.name} label={`Name ${p.name}`} onCommit={(v) => save(() => updatePoseAction(p.id, { name: v ?? "" }))} className="w-44" />
                    <span className="text-muted-foreground">also</span>
                    <SpheresTextInput value={p.aliases.join(", ") || null} optional placeholder="aliases, comma-separated" label={`Aliases of ${p.name}`}
                      onCommit={(v) => save(() => updatePoseAction(p.id, { aliases: (v ?? "").split(",") }))} className="min-w-0 flex-1" />
                  </div>
                  {groups.map((g) => (
                    <div key={g} className="flex flex-wrap items-center gap-1">
                      <span className="w-24 text-muted-foreground">{g}</span>
                      {contacts.poseTags.filter((t) => t.groupName === g).map((t) => (
                        <button key={t.id} type="button" className={toggle(p.tagIds.includes(t.id))}
                          onClick={() => run(() => updatePoseAction(p.id, { tagIds: flip(p.tagIds, t.id) }), () => updatePoseAction(p.id, { tagIds: p.tagIds }))}>
                          {t.name}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {contacts.poses.length === 0 && <p className="text-xs italic text-muted-foreground">No pose yet.</p>}
      <form className="flex flex-wrap items-center gap-1" onSubmit={(e) => { e.preventDefault(); if (adding.trim()) save(() => createPoseAction(adding)).then((r) => { setAdding(""); if (r.id) setOpen(r.id); }).catch(() => {}); }}>
        <Plus size={14} className="text-muted-foreground" aria-hidden="true" />
        <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="New pose" aria-label="The new pose"
          className="h-8 w-44 rounded-md border border-muted-foreground/30 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
        <button type="submit" disabled={!adding.trim()} className="h-8 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted/40 hover:text-foreground disabled:opacity-40">Add</button>
      </form>
    </div>
  );
}
