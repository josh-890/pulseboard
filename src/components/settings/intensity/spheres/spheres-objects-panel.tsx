"use client";

import { useCallback, useState } from "react";
import { Plus, Search, Settings } from "lucide-react";
import type { SpheresCatalog, SpheresObject, SpheresObjectGroup as Group } from "@/lib/services/intensity-spheres-catalog-service";
import { ancestry, childrenOf, groupOptions } from "@/lib/object-groups";
import { createObjectAction, createObjectGroupAction, deleteObjectAction, getObjectUsageAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { SpheresObjectGroup } from "./spheres-object-group";
import { SpheresObjectMoveDialog } from "./spheres-object-move-dialog";
import { SpheresDeleteDialog } from "./spheres-delete-dialog";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresObjectsPanelProps = { catalog: SpheresCatalog };

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

// The object catalogue (2026-12-07; accordion 2026-12-08): groups start closed (a search opens those with hits),
// each object one line with its load per opening; one opens to edit — its examples, measures, grades and openings.
// A change of a load field writes the values again (toast with Undo); a delete moves its acts and presets.
export function SpheresObjectsPanel({ catalog }: SpheresObjectsPanelProps) {
  const { save } = useSpheresEdit();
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

  const [moving, setMoving] = useState<{ from: Group | null } | null>(null);
  const openKey = (key: string) => setOpenGroups((g) => new Set(g).add(key));
  /** A group and its ancestors open — after adding into it */
  const openPath = (groupId: string | null) => setOpenGroups((g) => {
    const n = new Set(g);
    if (!groupId) n.add("none");
    else for (const x of ancestry(groups, groupId)) n.add(x.id);
    return n;
  });

  const t = q.trim().toLowerCase();
  const shown = t ? objects.filter((o) => `${o.name} ${o.aliases.join(" ")}`.toLowerCase().includes(t)) : objects;
  const byGroup = new Map<string, SpheresObject[]>();
  for (const o of shown) byGroup.set(o.groupId ?? "", [...(byGroup.get(o.groupId ?? "") ?? []), o]);
  const shared = {
    groups, byGroup, searching: !!t, scale,
    isOpen: (key: string) => openGroups.has(key),
    toggle: toggleGroup,
    objectOpen: isObjectOpen,
    toggleObject: (o: SpheresObject) => setOpenObject(isObjectOpen(o) ? null : { id: o.id }),
    onDeleteObject: (o: SpheresObject) => setDeleting(o),
    onMoveObjects: (from: Group | null) => setMoving({ from }),
    onSubgroupAdded: openKey,
  };

  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-muted-foreground">
        What she takes in an opening, besides a man. Its load: the diameter at its thickest against the opening’s table
        (D), plus form and texture, gives the load index (BI); its class adds points, and weird adds its own. V · A · M
        show the points per opening (the BI on hover). The scale is under <em>Object scale</em>. Groups nest up to three
        levels;{" "}
        <Settings size={13} className="inline-block align-[-2px]" aria-label="the settings button" /> on a group adds a subgroup, hangs it
        under another or moves several objects at once.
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
        {childrenOf(groups, null).map((g) => <SpheresObjectGroup key={g.id} {...shared} group={g} />)}
        {(byGroup.get("")?.length ?? 0) > 0 && <SpheresObjectGroup {...shared} group={null} />}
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
              openPath(groupKey === "none" ? null : groupKey);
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
          {groupOptions(groups).map((o) => <option key={o.group.id} value={o.group.id}>{o.path}</option>)}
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

      {moving && (
        <SpheresObjectMoveDialog
          from={moving.from}
          objects={objects.filter((o) => (o.groupId ?? null) === (moving.from?.id ?? null))}
          groups={groups}
          onClose={() => setMoving(null)}
          onMoved={(id) => openPath(id || null)}
        />
      )}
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
