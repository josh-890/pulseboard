"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, MoveRight, Plus, Settings2, Trash2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { SpheresObject, SpheresObjectGroup } from "@/lib/services/intensity-spheres-catalog-service";
import type { ObjectScale } from "@/lib/intensity-objects";
import { ancestry, childrenOf, groupOptions, MAX_GROUP_DEPTH, parentProblem } from "@/lib/object-groups";
import {
  createObjectGroupAction, deleteObjectGroupAction, moveObjectGroupAction, renameObjectGroupAction, setObjectGroupParentAction,
} from "@/lib/actions/intensity-spheres-editor-actions";
import { cn } from "@/lib/utils";
import { SpheresObjectRow } from "./spheres-object-row";
import { SpheresTextInput } from "./spheres-text-input";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresObjectGroupProps = {
  /** null = the objects without a group */
  group: SpheresObjectGroup | null;
  groups: SpheresObjectGroup[];
  /** The objects shown (the search applied), by group id ("" = none) */
  byGroup: Map<string, SpheresObject[]>;
  searching: boolean;
  scale: ObjectScale;
  isOpen: (key: string) => boolean;
  toggle: (key: string) => void;
  objectOpen: (o: SpheresObject) => boolean;
  toggleObject: (o: SpheresObject) => void;
  onDeleteObject: (o: SpheresObject) => void;
  onMoveObjects: (group: SpheresObjectGroup | null) => void;
  onSubgroupAdded: (parentKey: string) => void;
};

const ICON_BTN =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const SELECT = "h-7 w-full rounded-md border border-white/15 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring";

/** Objects in the group and all its subgroups */
export function countUnder(groups: SpheresObjectGroup[], byGroup: Map<string, SpheresObject[]>, id: string): number {
  return (byGroup.get(id)?.length ?? 0) + childrenOf(groups, id).reduce((n, c) => n + countUnder(groups, byGroup, c.id), 0);
}

// A group of the object catalogue (subgroups 2026-12-08): its head opens it; ⚙ holds name, parent, "+ Subgroup",
// "Move objects…" and delete; inside, its subgroups (indented) and then its own objects.
export function SpheresObjectGroup(props: SpheresObjectGroupProps) {
  const { group: g, groups, byGroup, searching, scale, isOpen, toggle, objectOpen, toggleObject, onDeleteObject, onMoveObjects, onSubgroupAdded } = props;
  const { save, run } = useSpheresEdit();
  const [sub, setSub] = useState("");
  const key = g?.id ?? "none";
  const own = byGroup.get(g?.id ?? "") ?? [];
  const kids = g ? childrenOf(groups, g.id) : [];
  const total = g ? countUnder(groups, byGroup, g.id) : own.length;
  if (searching && total === 0) return null;
  const open = searching || isOpen(key);
  const siblings = g ? childrenOf(groups, g.parentId) : [];
  const si = g ? siblings.findIndex((x) => x.id === g.id) : -1;
  const level = g ? ancestry(groups, g.id).length : 1;
  const parents = g ? groupOptions(groups).filter((o) => o.group.id !== g.parentId && !parentProblem(groups, g.id, o.group.id)) : [];
  const name = g?.name ?? "No group";

  return (
    <section className={cn("rounded-lg", level === 1 ? "border border-white/10" : "")} aria-label={`Group ${name}`} data-testid={`object-group-${name}`}>
      <div className="group/head flex items-center gap-1 pr-2">
        <button type="button" onClick={() => toggle(key)} aria-expanded={open}
          className={cn("flex min-w-0 flex-1 items-center gap-2 rounded-lg px-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            level === 1 ? "py-2 text-sm font-semibold" : "py-1.5 text-sm font-medium")}>
          <ChevronRight size={15} aria-hidden="true" className={cn("shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none", open && "rotate-90")} />
          <span className="truncate">{name}</span>
          <span className="text-xs font-normal tabular-nums text-muted-foreground">{total}</span>
          {kids.length > 0 && !open && <span className="truncate text-xs font-normal text-muted-foreground">· {kids.map((k) => k.name).join(" · ")}</span>}
        </button>
        {g && (
          <span className="flex items-center opacity-40 transition-opacity duration-150 group-focus-within/head:opacity-100 group-hover/head:opacity-100">
            <button type="button" className={ICON_BTN} disabled={si <= 0} aria-label={`Move group ${g.name} up`} onClick={() => run(() => moveObjectGroupAction(g.id, -1))}><ArrowUp size={14} /></button>
            <button type="button" className={ICON_BTN} disabled={si < 0 || si === siblings.length - 1} aria-label={`Move group ${g.name} down`} onClick={() => run(() => moveObjectGroupAction(g.id, 1))}><ArrowDown size={14} /></button>
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" className={ICON_BTN} aria-label={`Settings of group ${g.name}`} title="Name, parent, subgroup, move objects, delete"><Settings2 size={14} /></button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72 space-y-3 p-3">
                <label className="block space-y-1 text-xs">
                  <span className="text-muted-foreground">Name</span>
                  <SpheresTextInput value={g.name} label={`Name of group ${g.name}`} onCommit={(v) => save(() => renameObjectGroupAction(g.id, v ?? ""))} className="font-semibold" />
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="text-muted-foreground">Under</span>
                  <select className={SELECT} value={g.parentId ?? ""} aria-label={`Parent of group ${g.name}`}
                    onChange={(e) => run(() => setObjectGroupParentAction(g.id, e.target.value || null))}>
                    <option value="">— the top</option>
                    {g.parentId && <option value={g.parentId}>{ancestry(groups, g.parentId).map((x) => x.name).join(" › ")}</option>}
                    {parents.map((o) => <option key={o.group.id} value={o.group.id}>{o.path}</option>)}
                  </select>
                </label>
                {level < MAX_GROUP_DEPTH ? (
                  <form className="flex items-center gap-1" onSubmit={(e) => {
                    e.preventDefault();
                    if (!sub.trim()) return;
                    save(() => createObjectGroupAction(sub, g.id)).then(() => { setSub(""); onSubgroupAdded(key); }).catch(() => {});
                  }}>
                    <input value={sub} onChange={(e) => setSub(e.target.value)} placeholder="New subgroup" aria-label={`New subgroup of ${g.name}`}
                      className="h-7 min-w-0 flex-1 rounded-md border border-white/15 bg-muted/30 px-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring" />
                    <button type="submit" disabled={!sub.trim()} className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 px-2 text-xs font-semibold hover:bg-muted/50 disabled:opacity-40"><Plus size={12} /> Subgroup</button>
                  </form>
                ) : <p className="text-[11px] text-muted-foreground">The third level — no further subgroups.</p>}
                <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <button type="button" disabled={own.length === 0} onClick={() => onMoveObjects(g)}
                    className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-xs hover:bg-muted/50 disabled:opacity-40"><MoveRight size={12} /> Move objects…</button>
                  <button type="button" className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                    aria-label={`Delete group ${g.name}`}
                    onClick={() => { if (confirm(`Delete the group “${g.name}”? Its objects and subgroups move one level up.`)) run(() => deleteObjectGroupAction(g.id)); }}>
                    <Trash2 size={12} /> Delete
                  </button>
                </div>
              </PopoverContent>
            </Popover>
          </span>
        )}
        {!g && own.length > 0 && (
          <button type="button" className={ICON_BTN} aria-label="Move objects without a group" title="Move objects…" onClick={() => onMoveObjects(null)}><MoveRight size={14} /></button>
        )}
      </div>
      {open && (
        <div className={cn("pb-1", level === 1 ? "px-1" : "")}>
          {kids.length > 0 && (
            <div className="ml-4 space-y-0.5 border-l border-white/10 pl-2">
              {kids.map((k) => <SpheresObjectGroup key={k.id} {...props} group={k} />)}
            </div>
          )}
          {own.length > 0 ? (
            <ul className={cn("space-y-0.5", kids.length > 0 && "mt-1")}>
              {own.map((o) => (
                <SpheresObjectRow key={o.id} object={o} scale={scale} groups={groups} open={objectOpen(o)} onToggle={() => toggleObject(o)} onDelete={() => onDeleteObject(o)} />
              ))}
            </ul>
          ) : kids.length === 0 ? <p className="px-3 pb-1 text-xs text-muted-foreground">No objects in this group yet.</p> : null}
        </div>
      )}
    </section>
  );
}
