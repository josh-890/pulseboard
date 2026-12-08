"use client";

import { useCallback, useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { SpheresCatalog, SpheresObject } from "@/lib/services/intensity-spheres-catalog-service";
import {
  createObjectAction, createObjectGroupAction, deleteObjectAction, deleteObjectGroupAction, getObjectUsageAction,
  moveObjectGroupAction, renameObjectGroupAction,
} from "@/lib/actions/intensity-spheres-editor-actions";
import { cn } from "@/lib/utils";
import { SpheresObjectRow } from "./spheres-object-row";
import { SpheresTextInput } from "./spheres-text-input";
import { SpheresDeleteDialog } from "./spheres-delete-dialog";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresObjectsPanelProps = { catalog: SpheresCatalog };

const ICON_BTN =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

// The object catalogue (2026-12-07; accordion 2026-12-08): groups start closed (a search opens those with hits),
// each object one line with its load per opening; one opens to edit — its examples, measures, grades and openings.
// A change of a load field writes the values again (toast with Undo); a delete moves its acts and presets.
export function SpheresObjectsPanel({ catalog }: SpheresObjectsPanelProps) {
  const { save, run } = useSpheresEdit();
  const { objects, objectGroups: groups, objectScale: scale } = catalog;
  const [q, setQ] = useState("");
  const [deleting, setDeleting] = useState<SpheresObject | null>(null);
  const [adding, setAdding] = useState({ name: "", diameter: "", groupId: groups[0]?.id ?? "" });
  const [newGroup, setNewGroup] = useState("");
  const loadUsage = useCallback(() => getObjectUsageAction(deleting?.id ?? ""), [deleting]);
  // Groups start closed; one object open at a time — by id, or by name right after it was added
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const [openObject, setOpenObject] = useState<{ id?: string; name?: string } | null>(null);
  const toggleGroup = (key: string) => setOpenGroups((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const isObjectOpen = (o: SpheresObject) => openObject != null && (openObject.id === o.id || (openObject.id == null && openObject.name === o.name));

  const t = q.trim().toLowerCase();
  const shown = t ? objects.filter((o) => `${o.name} ${o.aliases.join(" ")}`.toLowerCase().includes(t)) : objects;
  const sections = [...groups, { id: "", name: "No group", sortOrder: 9999 }]
    .map((g) => ({ g, list: shown.filter((o) => (o.groupId ?? "") === g.id) }))
    .filter((x) => x.list.length || (x.g.id && !t));

  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-muted-foreground">
        What she takes in an opening, besides a man. Its load: the diameter at its thickest against the opening’s table
        (D), plus form and texture, gives the load index (BI); its class adds points, and weird adds its own. V · A · M
        show the points per opening (the BI on hover). The scale is under <em>Object scale</em>.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={13} className="absolute left-2 top-2 text-muted-foreground" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search objects" aria-label="Search objects"
            className="h-8 w-56 max-w-full rounded-md border border-white/15 bg-muted/30 pl-7 pr-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
        </div>
        <span className="text-xs text-muted-foreground">{shown.length} of {objects.length} objects</span>
      </div>

      <div className="space-y-1" data-testid="object-groups">
        {sections.map(({ g, list }) => {
          const gi = groups.findIndex((x) => x.id === g.id);
          const key = g.id || "none";
          const isOpen = !!t || openGroups.has(key);
          return (
            <section key={key} className="rounded-lg border border-white/10" aria-label={`Group ${g.name}`}>
              <div className="group/head flex items-center gap-1 pr-2">
                <button type="button" onClick={() => toggleGroup(key)} aria-expanded={isOpen}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <ChevronRight size={15} aria-hidden="true" className={cn("shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none", isOpen && "rotate-90")} />
                  <span className="truncate">{g.name}</span>
                  <span className="text-xs font-normal tabular-nums text-muted-foreground">{list.length}</span>
                </button>
                {g.id && (
                  <span className="flex items-center opacity-40 transition-opacity duration-150 group-focus-within/head:opacity-100 group-hover/head:opacity-100">
                    <Popover>
                      <PopoverTrigger asChild>
                        <button type="button" className={ICON_BTN} aria-label={`Rename group ${g.name}`}><Pencil size={13} /></button>
                      </PopoverTrigger>
                      <PopoverContent align="end" className="w-64 p-3">
                        <SpheresTextInput value={g.name} label={`Name of group ${g.name}`} onCommit={(v) => save(() => renameObjectGroupAction(g.id, v ?? ""))} className="font-semibold" />
                      </PopoverContent>
                    </Popover>
                    <button type="button" className={ICON_BTN} disabled={gi === 0} aria-label={`Move group ${g.name} up`} onClick={() => run(() => moveObjectGroupAction(g.id, -1))}><ArrowUp size={14} /></button>
                    <button type="button" className={ICON_BTN} disabled={gi === groups.length - 1} aria-label={`Move group ${g.name} down`} onClick={() => run(() => moveObjectGroupAction(g.id, 1))}><ArrowDown size={14} /></button>
                    <button type="button" className={ICON_BTN} aria-label={`Delete group ${g.name}`} title="Delete the group — its objects stay, without a group"
                      onClick={() => { if (confirm(`Delete the group “${g.name}”? Its objects stay, without a group.`)) run(() => deleteObjectGroupAction(g.id)); }}><Trash2 size={14} /></button>
                  </span>
                )}
              </div>
              {isOpen && (
                list.length ? (
                  <ul className="space-y-0.5 px-1 pb-2">
                    {list.map((o) => (
                      <SpheresObjectRow key={o.id} object={o} scale={scale} groups={groups} open={isObjectOpen(o)}
                        onToggle={() => setOpenObject(isObjectOpen(o) ? null : { id: o.id })} onDelete={() => setDeleting(o)} />
                    ))}
                  </ul>
                ) : <p className="px-3 pb-2 text-xs text-muted-foreground">No objects in this group yet.</p>
              )}
            </section>
          );
        })}
      </div>

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const d = Number(adding.diameter.replace(",", "."));
          if (!adding.name.trim() || !(d > 0)) return;
          const name = adding.name.trim(), groupKey = adding.groupId || "none";
          save(() => createObjectAction({ name, kind: "TOY", groupId: adding.groupId || null, diameterCm: d, form: 1, texture: 1, weird: 0 }))
            .then(() => {
              setAdding((a) => ({ ...a, name: "", diameter: "" }));
              setOpenGroups((g) => new Set(g).add(groupKey));
              setOpenObject({ name });
            }).catch(() => {});
        }}
      >
        <input value={adding.name} onChange={(e) => setAdding((a) => ({ ...a, name: e.target.value }))} placeholder="New object" aria-label="New object name"
          className="h-8 min-w-0 flex-1 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring sm:max-w-xs" />
        <input value={adding.diameter} onChange={(e) => setAdding((a) => ({ ...a, diameter: e.target.value }))} placeholder="Ø cm" inputMode="decimal" aria-label="New object diameter in cm"
          className="h-8 w-20 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
        <select value={adding.groupId} onChange={(e) => setAdding((a) => ({ ...a, groupId: e.target.value }))} aria-label="New object group" className="h-8 rounded-md border border-white/15 bg-muted/30 px-2 text-sm">
          <option value="">No group</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <button type="submit" disabled={!adding.name.trim() || !(Number(adding.diameter.replace(",", ".")) > 0)}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-white/15 px-3 text-xs font-semibold transition-colors duration-150 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40">
          <Plus size={14} /> Object
        </button>
      </form>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newGroup.trim()) return;
          save(() => createObjectGroupAction(newGroup)).then(() => setNewGroup("")).catch(() => {});
        }}
      >
        <input value={newGroup} onChange={(e) => setNewGroup(e.target.value)} placeholder="New group" aria-label="New group name"
          className="h-8 min-w-0 flex-1 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring sm:max-w-xs" />
        <button type="submit" disabled={!newGroup.trim()}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-white/15 px-3 text-xs font-semibold transition-colors duration-150 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40">
          <Plus size={14} /> Group
        </button>
      </form>

      {deleting && (
        <SpheresDeleteDialog
          what={`object “${deleting.name}”`}
          targets={objects.filter((o) => o.id !== deleting.id).map((o) => ({ id: o.id, label: `${o.name} (Ø ${fmt(o.diameterCm)})` }))}
          loadUsage={loadUsage}
          onDelete={(to) => save(() => deleteObjectAction(deleting.id, to))}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
