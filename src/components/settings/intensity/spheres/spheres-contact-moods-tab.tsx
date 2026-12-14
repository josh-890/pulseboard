"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import type { ContactCatalogData, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import {
  createMoodAction,
  deleteMoodAction,
  moveMoodAction,
  removeMoodPointsAction,
  setMoodPointsAction,
  updateMoodAction,
} from "@/lib/actions/intensity-spheres-editor-actions";
import { SpheresStepScope } from "./spheres-step-scope";
import { SpheresTextInput } from "./spheres-text-input";
import { SpheresValueInput } from "./spheres-value-input";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresContactMoodsTabProps = { contacts: ContactCatalogData; strands: SpheresStrand[] };

const ICON_BTN =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const SELECT = "h-7 rounded-md border border-muted-foreground/30 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring";

// The moods (scene-description model S2c, 2026-12-14): how she is in it — a frame per woman, set on the Szene and
// overridable per photo. Each mood adds points in the strands it counts in; empty points = "?" (open, counts 0).
export function SpheresContactMoodsTab({ contacts, strands }: SpheresContactMoodsTabProps) {
  const { save, run } = useSpheresEdit();
  const [adding, setAdding] = useState("");
  const strandName = (id: string) => strands.find((s) => s.id === id)?.name ?? "?";

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        A mood is how she is in it — playful, experimenting, seductive. It is set per woman on the Szene and can change on any photo. Its points are added to
        her act in the strands listed; an empty value is <em>?</em> — open, it counts 0 until calibrated.
      </p>
      <ul className="space-y-1">
        {contacts.moods.map((m, i) => {
          const missing = strands.filter((s) => !m.points.some((p) => p.strandId === s.id));
          return (
            <li key={m.id} className="space-y-1.5 rounded-md border border-white/10 p-2" data-testid={`mood-${m.name}`}>
              <div className="flex flex-wrap items-center gap-1.5">
                <SpheresTextInput value={m.name} label={`Name of the mood ${m.name}`} onCommit={(v) => save(() => updateMoodAction(m.id, { name: v ?? "" }))} className="w-40 font-semibold" />
                <span className="ml-auto flex items-center">
                  <button type="button" className={ICON_BTN} disabled={i === 0} aria-label={`Move ${m.name} up`} onClick={() => run(() => moveMoodAction(m.id, -1))}><ArrowUp size={14} /></button>
                  <button type="button" className={ICON_BTN} disabled={i === contacts.moods.length - 1} aria-label={`Move ${m.name} down`} onClick={() => run(() => moveMoodAction(m.id, 1))}><ArrowDown size={14} /></button>
                  <button type="button" className={ICON_BTN} aria-label={`Delete mood ${m.name}`} title="Delete the mood"
                    onClick={() => { if (confirm(`Delete the mood “${m.name}”?`)) run(() => deleteMoodAction(m.id)); }}>
                    <Trash2 size={14} />
                  </button>
                </span>
              </div>
              <SpheresTextInput value={m.description} optional placeholder="What it means — shown on hover" label={`Description of ${m.name}`}
                onCommit={(v) => save(() => updateMoodAction(m.id, { description: v }))} className="w-full text-xs" />
              {m.points.length > 0 && (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="py-0.5 font-normal">Strand</th>
                      <th className="w-20 py-0.5 font-normal">points</th>
                      <th className="py-0.5 font-normal">at steps</th>
                      <th className="w-8" />
                    </tr>
                  </thead>
                  <tbody>
                    {m.points.map((p) => {
                      const strand = strands.find((s) => s.id === p.strandId);
                      return (
                        <tr key={p.strandId} data-testid={`mood-${m.name}-${strandName(p.strandId)}`}>
                          <td className="py-0.5 pr-1">{strandName(p.strandId)}</td>
                          <td className="py-0.5 pr-1">
                            <SpheresValueInput value={p.points} allowNull allowNegative label={`${m.name} in ${strandName(p.strandId)}: points`}
                              onCommit={(v) => save(() => setMoodPointsAction(m.id, p.strandId, { points: v, stepIds: p.stepIds }), () => setMoodPointsAction(m.id, p.strandId, p))} />
                          </td>
                          <td className="py-0.5 pr-1">
                            {strand && (
                              <SpheresStepScope steps={strand.steps} value={p.stepIds} label={`${m.name} in ${strand.name}`}
                                onChange={(ids) => run(() => setMoodPointsAction(m.id, p.strandId, { points: p.points, stepIds: ids }), () => setMoodPointsAction(m.id, p.strandId, p))} />
                            )}
                          </td>
                          <td className="py-0.5 text-right">
                            <button type="button" className={ICON_BTN} aria-label={`Take ${m.name} out of ${strandName(p.strandId)}`} onClick={() => run(() => removeMoodPointsAction(m.id, p.strandId))}>
                              <X size={13} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              {missing.length > 0 && (
                <select className={SELECT} value="" aria-label={`Add a strand to ${m.name}`}
                  onChange={(e) => e.target.value && run(() => setMoodPointsAction(m.id, e.target.value, { points: null, stepIds: [] }))}>
                  <option value="">+ counts in …</option>
                  {missing.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              )}
            </li>
          );
        })}
      </ul>
      {contacts.moods.length === 0 && <p className="text-xs italic text-muted-foreground">No mood yet.</p>}
      <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); if (adding.trim()) save(() => createMoodAction(adding)).then(() => setAdding("")).catch(() => {}); }}>
        <Plus size={14} className="text-muted-foreground" aria-hidden="true" />
        <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="New mood" aria-label="Name of the new mood"
          className="h-8 w-48 rounded-md border border-muted-foreground/30 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
        <button type="submit" disabled={!adding.trim()} className="h-8 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted/40 hover:text-foreground disabled:opacity-40">Add</button>
      </form>
    </div>
  );
}
