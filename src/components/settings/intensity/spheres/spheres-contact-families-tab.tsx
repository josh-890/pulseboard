"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { ContactCatalogData, ContactFamily } from "@/lib/services/intensity-spheres-catalog-service";
import { createFamilyAction, deleteFamilyAction, moveFamilyAction, updateFamilyAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { SENTENCE_DETAILS, SENTENCE_DETAIL_LABELS } from "@/lib/sentence-details";
import { cn } from "@/lib/utils";
import { SpheresTextInput } from "./spheres-text-input";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresContactFamiliesTabProps = { contacts: ContactCatalogData };

const ICON_BTN =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const SELECT = "h-7 rounded-md border border-muted-foreground/30 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring";

/** The rules the code derives by (scene-description model, decided 2026-12-14) */
export const RULES: { id: ContactFamily["rule"]; label: string; hint: string }[] = [
  { id: "SHOW", label: "show", hint: "Showing herself — the step is her show grade; spreading and arranging are hints" },
  { id: "CONTACT", label: "contact", hint: "By the port's closeness: Berühren / Küssen / Petting (Nähe), at a genital port play (hand) or Oral (mouth)" },
  { id: "INSERT", label: "insert", hint: "Openings, or Penetration for a penis in pussy or anus; a penis in the mouth by who leads" },
  { id: "MANIPULATE", label: "manipulate", hint: "On the body — playing, pulling, deforming" },
  { id: "FLUID", label: "fluid", hint: "Finish / Body function — where it lands is the step" },
  { id: "AUDIENCE", label: "audience", hint: "Someone watching: her acts at herself count as in front of someone" },
  { id: "CONTROL", label: "control", hint: "Restrained, held: On the body where the port × verb has points, else only the frame the verb brings" },
  { id: "NONE", label: "none yet", hint: "Recorded and shown, nothing derived yet" },
];

// The action families (scene-description model S1, 2026-12-14): kept by the user, each following one rule of the code.
export function SpheresContactFamiliesTab({ contacts }: SpheresContactFamiliesTabProps) {
  const { save, run } = useSpheresEdit();
  const [adding, setAdding] = useState("");
  const verbs = (id: string) => contacts.actions.filter((a) => a.familyId === id).map((a) => a.name);
  const unplaced = contacts.actions.filter((a) => !a.familyId).map((a) => a.name);

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        A family groups actions; its <em>rule</em> says what the code derives from a sentence with one of them. A new family without a rule is recorded but derives
        nothing until its rule is decided.
      </p>
      <ul className="space-y-1">
        {contacts.families.map((f, i) => {
          const vs = verbs(f.id);
          return (
            <li key={f.id} className="space-y-1 rounded-md border border-white/10 p-2" data-testid={`family-${f.name}`}>
              <div className="flex flex-wrap items-center gap-1.5">
                <SpheresTextInput value={f.name} label={`Name of the family ${f.name}`} onCommit={(v) => save(() => updateFamilyAction(f.id, { name: v ?? "" }))} className="w-40 font-semibold" />
                <label className="inline-flex items-center gap-1 text-xs text-muted-foreground" title={RULES.find((r) => r.id === f.rule)?.hint}>
                  rule
                  <select className={SELECT} value={f.rule} aria-label={`Rule of ${f.name}`}
                    onChange={(e) => run(() => updateFamilyAction(f.id, { rule: e.target.value as ContactFamily["rule"] }), () => updateFamilyAction(f.id, { rule: f.rule }))}>
                    {RULES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                  </select>
                </label>
                <span className="ml-auto flex items-center">
                  <button type="button" className={ICON_BTN} disabled={i === 0} aria-label={`Move ${f.name} up`} onClick={() => run(() => moveFamilyAction(f.id, -1))}><ArrowUp size={14} /></button>
                  <button type="button" className={ICON_BTN} disabled={i === contacts.families.length - 1} aria-label={`Move ${f.name} down`} onClick={() => run(() => moveFamilyAction(f.id, 1))}><ArrowDown size={14} /></button>
                  <button type="button" className={ICON_BTN} disabled={vs.length > 0} aria-label={`Delete family ${f.name}`}
                    title={vs.length ? "It still has actions — move them first" : "Delete the family"}
                    onClick={() => { if (confirm(`Delete the family “${f.name}”?`)) run(() => deleteFamilyAction(f.id)); }}>
                    <Trash2 size={14} />
                  </button>
                </span>
              </div>
              <SpheresTextInput value={f.description} optional placeholder="Description" label={`Description of ${f.name}`} onCommit={(v) => save(() => updateFamilyAction(f.id, { description: v }))} className="w-full text-xs" />
              <div className="flex flex-wrap items-center gap-1" data-testid={`details-${f.name}`}>
                <span className="mr-1 text-[11px] text-muted-foreground" title="What the description editor's + menus offer on a sentence with one of its verbs">details</span>
                {SENTENCE_DETAILS.map((d) => {
                  const isOn = f.details.includes(d);
                  return (
                    <button key={d} type="button" aria-pressed={isOn}
                      onClick={() => run(() => updateFamilyAction(f.id, { details: isOn ? f.details.filter((x) => x !== d) : [...f.details, d] }), () => updateFamilyAction(f.id, { details: f.details }))}
                      className={cn("rounded-md border px-1.5 py-0.5 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isOn ? "border-primary/60 bg-primary/20 font-semibold text-foreground" : "border-muted-foreground/30 text-muted-foreground hover:bg-muted/50 hover:text-foreground")}>
                      {SENTENCE_DETAIL_LABELS[d]}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-muted-foreground">{vs.length ? vs.join(", ") : <span className="italic">no action yet — place one under Actions</span>}</p>
            </li>
          );
        })}
      </ul>
      {unplaced.length > 0 && <p className="text-xs text-muted-foreground">Not placed: {unplaced.join(", ")}</p>}
      <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); if (adding.trim()) save(() => createFamilyAction(adding)).then(() => setAdding("")).catch(() => {}); }}>
        <Plus size={14} className="text-muted-foreground" aria-hidden="true" />
        <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="New family" aria-label="Name of the new family"
          className="h-8 w-48 rounded-md border border-muted-foreground/30 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
        <button type="submit" disabled={!adding.trim()} className="h-8 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted/40 hover:text-foreground disabled:opacity-40">Add</button>
      </form>
    </div>
  );
}
