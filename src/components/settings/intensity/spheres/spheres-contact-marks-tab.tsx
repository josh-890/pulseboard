"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import type { ContactCatalogData, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import {
  addMarkRowAction, createMarkAction, deleteMarkAction, moveMarkAction, removeMarkRowAction, updateMarkAction, updateMarkRowAction,
} from "@/lib/actions/intensity-spheres-editor-actions";
import { SpheresBringsFrameSelect } from "./spheres-brings-frame-select";
import { SpheresTextInput } from "./spheres-text-input";
import { SpheresValueInput } from "./spheres-value-input";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresContactMarksTabProps = { contacts: ContactCatalogData; strands: SpheresStrand[] };

const ICON_BTN =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const SELECT = "h-7 rounded-md border border-muted-foreground/30 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring";

// The person marks (scene-description, 2026-12-15): markers on a woman beside her mood — several at once (ass to mouth,
// orgasm). Set on the Szene (inherited by its photos, off per photo) or on a photo. Each row adds points on her acts in
// a strand, or on her acts that touch a port of hers, by her role; the highest row of a mark counts.
export function SpheresContactMarksTab({ contacts, strands }: SpheresContactMarksTabProps) {
  const { save, run } = useSpheresEdit();
  const [adding, setAdding] = useState("");
  const strandName = (id: string | null) => strands.find((s) => s.id === id)?.name;
  const siteName = (id: string | null) => contacts.sites.find((s) => s.id === id)?.name;

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        A mark is something about her beside her mood — several at once: <em>ass to mouth</em>, <em>orgasm</em>. It is set per woman on the Szene (each of its
        photos inherits it, a photo can switch it off) or on a single photo. Each row counts on her acts in a strand, or on her acts at a port of hers; empty =
        0. Then the opening rule acts on her strongest act. A mark can bring an abuse frame (resists → C2): her frame is the
        highest of the one set and the ones brought.
      </p>
      <ul className="space-y-1.5">
        {contacts.marks.map((m, i) => (
          <li key={m.id} className="space-y-1 rounded-md border border-white/10 p-2" data-testid={`mark-${m.name}`}>
            <div className="flex flex-wrap items-center gap-1.5">
              <SpheresTextInput value={m.name} label={`Name ${m.name}`} onCommit={(v) => save(() => updateMarkAction(m.id, { name: v ?? "" }))} className="w-40 font-semibold" />
              <SpheresTextInput value={m.description} optional placeholder="What it means" label={`Description of ${m.name}`} onCommit={(v) => save(() => updateMarkAction(m.id, { description: v }))} className="min-w-0 flex-1 text-xs" />
              <SpheresBringsFrameSelect strands={strands} value={m.bringsAbuseStepId} label={`Frame ${m.name} brings`}
                onChange={(v) => save(() => updateMarkAction(m.id, { bringsAbuseStepId: v }))} />
              <button type="button" className={ICON_BTN} disabled={i === 0} aria-label={`Move ${m.name} up`} onClick={() => run(() => moveMarkAction(m.id, -1))}><ArrowUp size={14} /></button>
              <button type="button" className={ICON_BTN} disabled={i === contacts.marks.length - 1} aria-label={`Move ${m.name} down`} onClick={() => run(() => moveMarkAction(m.id, 1))}><ArrowDown size={14} /></button>
              <button type="button" className={ICON_BTN} aria-label={`Delete ${m.name}`} onClick={() => { if (confirm(`Delete the mark “${m.name}”? Photos and Szenen lose it.`)) run(() => deleteMarkAction(m.id)); }}><Trash2 size={14} /></button>
            </div>
            <ul className="space-y-0.5 pl-1 text-xs">
              {m.rows.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-1.5">
                  <span className="w-40 truncate text-muted-foreground">{r.strandId ? `in ${strandName(r.strandId) ?? "?"}` : `at ${siteName(r.siteId) ?? "?"}`}</span>
                  {(["pointsSelf", "pointsReceives", "pointsGives"] as const).map((k) => (
                    <label key={k} className="inline-flex items-center gap-1 text-muted-foreground">
                      {k === "pointsSelf" ? "self" : k === "pointsReceives" ? "receives" : "gives"}
                      <SpheresValueInput value={r[k]} allowNull allowNegative label={`${m.name} ${k}`} onCommit={(v) => save(() => updateMarkRowAction(r.id, { [k]: v }))} className="w-14" />
                    </label>
                  ))}
                  <button type="button" className={ICON_BTN} aria-label="Remove the row" onClick={() => run(() => removeMarkRowAction(r.id))}><X size={13} /></button>
                </li>
              ))}
              <li className="flex items-center gap-1">
                <select className={SELECT} value="" aria-label={`Add a row to ${m.name}`}
                  onChange={(e) => { const [k, id] = e.target.value.split(":"); if (id) run(() => addMarkRowAction(m.id, k === "s" ? { strandId: id } : { siteId: id })); }}>
                  <option value="">+ where it counts…</option>
                  <optgroup label="in a strand">{strands.map((s) => <option key={s.id} value={`s:${s.id}`}>{s.name}</option>)}</optgroup>
                  <optgroup label="at a port of hers">{contacts.sites.filter((s) => s.owner !== "MAN").map((s) => <option key={s.id} value={`p:${s.id}`}>{s.name}</option>)}</optgroup>
                </select>
              </li>
            </ul>
          </li>
        ))}
      </ul>
      {contacts.marks.length === 0 && <p className="text-xs italic text-muted-foreground">No mark yet.</p>}
      <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); if (adding.trim()) save(() => createMarkAction(adding)).then(() => setAdding("")).catch(() => {}); }}>
        <Plus size={14} className="text-muted-foreground" aria-hidden="true" />
        <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="New mark" aria-label="The new mark"
          className="h-8 w-44 rounded-md border border-muted-foreground/30 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
        <button type="submit" disabled={!adding.trim()} className="h-8 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted/40 hover:text-foreground disabled:opacity-40">Add</button>
      </form>
    </div>
  );
}
