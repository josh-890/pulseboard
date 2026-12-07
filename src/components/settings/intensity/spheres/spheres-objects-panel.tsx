"use client";

import { useCallback, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Search, Trash2 } from "lucide-react";
import type { SpheresCatalog, SpheresObject } from "@/lib/services/intensity-spheres-catalog-service";
import { objectLoad, OBJECT_KIND_LABEL, OBJECT_KINDS, type ObjectKind } from "@/lib/intensity-objects";
import { OPENINGS, type Opening } from "@/lib/intensity-spheres";
import {
  createObjectAction, createObjectGroupAction, deleteObjectAction, deleteObjectGroupAction, getObjectUsageAction,
  moveObjectGroupAction, renameObjectGroupAction, updateObjectAction,
} from "@/lib/actions/intensity-spheres-editor-actions";
import { cn } from "@/lib/utils";
import { SpheresValueInput } from "./spheres-value-input";
import { SpheresTextInput } from "./spheres-text-input";
import { SpheresDeleteDialog } from "./spheres-delete-dialog";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresObjectsPanelProps = { catalog: SpheresCatalog };

const ICON_BTN =
  "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const SELECT = "h-7 max-w-[8.5rem] rounded-md border border-white/15 bg-muted/30 px-1 text-xs focus:outline-none focus:ring-1 focus:ring-ring";
const OPENING_SHORT: Record<Opening, string> = { PUSSY: "V", ANUS: "A", MOUTH: "M" };
const OPENING_NAME: Record<Opening, string> = { PUSSY: "vaginal", ANUS: "anal", MOUTH: "mouth" };
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

// The object catalogue (2026-12-07): every object with its diameter, form, texture and weird; its load per opening
// is computed from the scale. Grouped as the card's picker groups them. A change of a load field writes the values
// again (toast with Undo); a delete moves its acts and presets to another object.
export function SpheresObjectsPanel({ catalog }: SpheresObjectsPanelProps) {
  const { save, run } = useSpheresEdit();
  const { objects, objectGroups: groups, objectScale: scale } = catalog;
  const [q, setQ] = useState("");
  const [deleting, setDeleting] = useState<SpheresObject | null>(null);
  const [adding, setAdding] = useState({ name: "", diameter: "", groupId: groups[0]?.id ?? "" });
  const [newGroup, setNewGroup] = useState("");
  const loadUsage = useCallback(() => getObjectUsageAction(deleting?.id ?? ""), [deleting]);

  const t = q.trim().toLowerCase();
  const shown = t ? objects.filter((o) => `${o.name} ${o.aliases.join(" ")}`.toLowerCase().includes(t)) : objects;
  const sections = [...groups, { id: "", name: "No group", sortOrder: 9999 }]
    .map((g) => ({ g, list: shown.filter((o) => (o.groupId ?? "") === g.id) }))
    .filter((x) => x.list.length || (x.g.id && !t));

  const upd = (o: SpheresObject, patch: Parameters<typeof updateObjectAction>[1], undo: Parameters<typeof updateObjectAction>[1]) =>
    save(() => updateObjectAction(o.id, patch), () => updateObjectAction(o.id, undo));

  const row = (o: SpheresObject) => (
    <tr key={o.id} className="border-t border-white/5 align-middle" data-testid={`object-${o.name}`}>
      <td className="py-1 pr-2"><SpheresTextInput value={o.name} label={`Name of ${o.name}`} onCommit={(v) => save(() => updateObjectAction(o.id, { name: v ?? "" }))} className="min-w-[11rem]" /></td>
      <td className="pr-2"><SpheresValueInput value={o.diameterCm} label={`Diameter of ${o.name} in cm`} max={40} onCommit={(v) => upd(o, { diameterCm: v ?? o.diameterCm }, { diameterCm: o.diameterCm })} className="w-14" /></td>
      {(["form", "texture"] as const).map((f) => (
        <td key={f} className="pr-2">
          <select value={o[f]} aria-label={`${f === "form" ? "Form" : "Texture"} of ${o.name}`} title={(f === "form" ? scale.formGrades : scale.textureGrades)[o[f] - 1]} className={SELECT}
            onChange={(e) => upd(o, { [f]: Number(e.target.value) }, { [f]: o[f] }).catch(() => {})}>
            {[1, 2, 3, 4, 5].map((g) => <option key={g} value={g}>{g} · {(f === "form" ? scale.formGrades : scale.textureGrades)[g - 1]}</option>)}
          </select>
        </td>
      ))}
      <td className="pr-2">
        <select value={o.weird} aria-label={`Weird of ${o.name}`} className={SELECT} onChange={(e) => upd(o, { weird: Number(e.target.value) }, { weird: o.weird }).catch(() => {})}>
          {[0, 1, 2, 3].map((g) => <option key={g} value={g}>{g} · {scale.weirdGrades[g]}</option>)}
        </select>
      </td>
      <td className="whitespace-nowrap pr-2 font-mono text-[11px] tabular-nums text-muted-foreground">
        {o.openings.map((op) => {
          const l = objectLoad(o, op, scale);
          return <span key={op} className="mr-2" title={`${OPENING_NAME[op]}: D ${l.d} · BI ${fmt(l.bi)} · ${l.label} +${fmt(l.classPoints)}${l.weirdPoints ? ` · weird +${fmt(l.weirdPoints)}` : ""}`}>{OPENING_SHORT[op]} {fmt(l.bi)} <span className="text-foreground">+{fmt(l.points)}</span></span>;
        })}
      </td>
      <td className="pr-2">
        <span className="inline-flex gap-0.5" role="group" aria-label={`Openings of ${o.name}`}>
          {OPENINGS.map((op) => {
            const on = o.openings.includes(op);
            return (
              <button key={op} type="button" aria-pressed={on} title={`Offered ${OPENING_NAME[op]}`}
                disabled={on && o.openings.length === 1}
                onClick={() => run(() => updateObjectAction(o.id, { openings: on ? o.openings.filter((x) => x !== op) : [...o.openings, op] }))}
                className={cn("h-6 w-6 rounded border text-[11px] disabled:cursor-not-allowed", on ? "border-primary bg-primary/20" : "border-white/15 text-muted-foreground")}>{OPENING_SHORT[op]}</button>
            );
          })}
        </span>
      </td>
      <td className="pr-2">
        <select value={o.kind} aria-label={`Kind of ${o.name}`} className={SELECT} onChange={(e) => run(() => updateObjectAction(o.id, { kind: e.target.value as ObjectKind }))}>
          {OBJECT_KINDS.map((k) => <option key={k} value={k}>{OBJECT_KIND_LABEL[k]}</option>)}
        </select>
      </td>
      <td className="pr-2">
        <select value={o.groupId ?? ""} aria-label={`Group of ${o.name}`} className={SELECT} onChange={(e) => run(() => updateObjectAction(o.id, { groupId: e.target.value || null }))}>
          <option value="">—</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </td>
      <td className="pr-2 text-center">
        <input type="checkbox" checked={o.isGeneric} aria-label={`${o.name} is generic`} title="Generic: for unknown objects, first in its group" onChange={() => run(() => updateObjectAction(o.id, { isGeneric: !o.isGeneric }))} />
      </td>
      <td className="whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground" title="Acts and fillings using it">{o.uses || ""}</td>
      <td><button type="button" className={ICON_BTN} aria-label={`Delete ${o.name}`} title="Delete…" onClick={() => setDeleting(o)}><Trash2 size={14} /></button></td>
    </tr>
  );

  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-muted-foreground">
        What she takes in an opening, besides a man. Its load: the diameter at its thickest against the opening’s table
        (D), plus form and texture, gives the load index (BI); its class adds points, and weird adds its own. V · A · M
        show the BI and the points per opening. The scale is under <em>Object scale</em>.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={13} className="absolute left-2 top-2 text-muted-foreground" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search objects" aria-label="Search objects"
            className="h-8 w-56 max-w-full rounded-md border border-white/15 bg-muted/30 pl-7 pr-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
        </div>
        <span className="text-xs text-muted-foreground">{shown.length} of {objects.length} objects</span>
      </div>

      {sections.map(({ g, list }) => {
        const gi = groups.findIndex((x) => x.id === g.id);
        return (
          <details key={g.id || "none"} open={!!t || list.length <= 12} className="rounded-lg border border-white/10 px-3 py-2">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
              {g.id ? (
                <span onClick={(e) => e.preventDefault()} className="inline-flex items-center gap-1">
                  <SpheresTextInput value={g.name} label={`Name of group ${g.name}`} onCommit={(v) => save(() => renameObjectGroupAction(g.id, v ?? ""))} className="w-44 font-semibold" />
                  <button type="button" className={ICON_BTN} disabled={gi === 0} aria-label={`Move group ${g.name} up`} onClick={() => run(() => moveObjectGroupAction(g.id, -1))}><ArrowUp size={14} /></button>
                  <button type="button" className={ICON_BTN} disabled={gi === groups.length - 1} aria-label={`Move group ${g.name} down`} onClick={() => run(() => moveObjectGroupAction(g.id, 1))}><ArrowDown size={14} /></button>
                  <button type="button" className={ICON_BTN} aria-label={`Delete group ${g.name}`} title="Delete the group — its objects stay, without a group"
                    onClick={() => { if (confirm(`Delete the group “${g.name}”? Its objects stay, without a group.`)) run(() => deleteObjectGroupAction(g.id)); }}><Trash2 size={14} /></button>
                </span>
              ) : <span>{g.name}</span>}
              <span className="ml-auto text-xs font-normal text-muted-foreground">{list.length}</span>
            </summary>
            {list.length ? (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-[10px] uppercase tracking-wide text-muted-foreground">
                      <th className="pr-2 font-medium">Name</th><th className="pr-2 font-medium">Ø cm</th><th className="pr-2 font-medium">Form</th>
                      <th className="pr-2 font-medium">Texture</th><th className="pr-2 font-medium">Weird</th><th className="pr-2 font-medium">BI +points</th>
                      <th className="pr-2 font-medium">Openings</th><th className="pr-2 font-medium">Kind</th><th className="pr-2 font-medium">Group</th>
                      <th className="pr-2 font-medium">Generic</th><th className="pr-2 text-right font-medium">Used</th><th />
                    </tr>
                  </thead>
                  <tbody>{list.map(row)}</tbody>
                </table>
              </div>
            ) : <p className="mt-1 text-xs text-muted-foreground">No objects in this group yet.</p>}
          </details>
        );
      })}

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const d = Number(adding.diameter.replace(",", "."));
          if (!adding.name.trim() || !(d > 0)) return;
          save(() => createObjectAction({ name: adding.name, kind: "TOY", groupId: adding.groupId || null, diameterCm: d, form: 1, texture: 1, weird: 0 }))
            .then(() => setAdding((a) => ({ ...a, name: "", diameter: "" }))).catch(() => {});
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
