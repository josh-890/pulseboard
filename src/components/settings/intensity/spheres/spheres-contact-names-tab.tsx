"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Plus, Trash2 } from "lucide-react";
import type { ContactCatalogData, ContactSentenceName, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import { createSentenceNameAction, deleteSentenceNameAction, moveSentenceNameAction, updateSentenceNameAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { cn } from "@/lib/utils";
import { SpheresTextInput } from "./spheres-text-input";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresContactNamesTabProps = { contacts: ContactCatalogData; strands: SpheresStrand[] };

const ICON_BTN =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const SELECT = "h-7 rounded-md border border-muted-foreground/30 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring";
const toggle = (on: boolean) =>
  cn("rounded-md border px-1.5 py-0.5 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    on ? "border-primary/60 bg-primary/20 font-semibold text-foreground" : "border-muted-foreground/30 text-muted-foreground hover:bg-muted/50 hover:text-foreground");
const LEADS = { SOURCE: "the means end", TARGET: "the receiving end", BOTH: "both" } as const;
/** The strand whose steps grade a verb of this rule (as the description editor) */
const GRADE_STRAND: Record<string, string> = { SHOW: "Showing herself", INSERT: "Openings", MANIPULATE: "On the body" };

// The sentence names (scene-description S4b, 2026-12-15): a name is a pattern of optional conditions on a canonical
// sentence — empty means any. The most specific match names a row in the description editor (most conditions set),
// ties by this list's order; the editor's search finds names and their aliases.
export function SpheresContactNamesTab({ contacts, strands }: SpheresContactNamesTabProps) {
  const { save, run } = useSpheresEdit();
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState("");
  const [addVerb, setAddVerb] = useState(contacts.actions.find((a) => a.name === "insert")?.id ?? contacts.actions[0]?.id ?? "");
  const siteName = (id: string) => contacts.sites.find((s) => s.id === id)?.name ?? "?";
  const verbName = (id: string) => contacts.actions.find((a) => a.id === id)?.name ?? "?";
  const grades = [...new Set(contacts.sites.flatMap((s) => s.depthReach))];
  const gradeSteps = (actionId: string) => {
    const rule = contacts.families.find((f) => f.id === contacts.actions.find((a) => a.id === actionId)?.familyId)?.rule;
    return (rule && strands.find((s) => s.name === GRADE_STRAND[rule])?.steps) || [];
  };
  const stepCode = (id: string) => strands.flatMap((s) => s.steps).find((x) => x.id === id)?.code ?? "?";
  const upd = (n: ContactSentenceName, patch: Parameters<typeof updateSentenceNameAction>[1], undo: Parameters<typeof updateSentenceNameAction>[1]) =>
    run(() => updateSentenceNameAction(n.id, patch), () => updateSentenceNameAction(n.id, undo));
  const summary = (n: ContactSentenceName) =>
    [
      verbName(n.actionId),
      n.fromSiteIds.length ? `with ${n.fromSiteIds.map(siteName).join("/")}` : "",
      n.sizes.length ? n.sizes.join("/") : "",
      n.object ? `object ${n.object}` : "",
      n.toSiteIds.length ? `at ${n.toSiteIds.map(siteName).join("/")}` : "",
      n.leads ? `● ${LEADS[n.leads]}` : "",
      n.otherPerson == null ? "" : n.otherPerson ? "another person" : "herself",
      n.depth ? n.depth : "",
      n.gradeStepIds.length ? n.gradeStepIds.map(stepCode).join("/") : "",
    ].filter(Boolean).join(" · ");

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        A name is a pattern on a sentence (stored in its canonical form — <em>M1 · Penis ─insert→ Anna · Mouth, ● Anna</em>): every condition is optional, empty
        means any. The most specific match names the sentence; a tie goes to the one higher in this list. The editor&apos;s search finds the names and their
        aliases.
      </p>
      <ul className="space-y-1">
        {contacts.sentenceNames.map((n, i) => {
          const means = contacts.sites.filter((s) => contacts.means.some((m) => m.siteId === s.id && m.actionId === n.actionId));
          const targets = contacts.sites.filter((s) => contacts.siteActions.some((p) => p.siteId === s.id && p.actionId === n.actionId));
          const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
          const isOpen = open === n.id;
          return (
            <li key={n.id} className="rounded-md border border-white/10" data-testid={`name-${n.name}`}>
              <div className="flex flex-wrap items-center gap-1.5 p-1.5">
                <button type="button" className={ICON_BTN} aria-expanded={isOpen} aria-label={`${isOpen ? "Close" : "Open"} ${n.name}`} onClick={() => setOpen(isOpen ? null : n.id)}>
                  <ChevronRight size={14} className={cn("transition-transform duration-150", isOpen && "rotate-90")} />
                </button>
                <span className="w-32 truncate text-sm font-semibold">{n.name}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{summary(n)}{n.aliases.length ? ` — also ${n.aliases.join(", ")}` : ""}</span>
                <button type="button" className={ICON_BTN} disabled={i === 0} aria-label={`Move ${n.name} up`} onClick={() => run(() => moveSentenceNameAction(n.id, -1))}><ArrowUp size={14} /></button>
                <button type="button" className={ICON_BTN} disabled={i === contacts.sentenceNames.length - 1} aria-label={`Move ${n.name} down`} onClick={() => run(() => moveSentenceNameAction(n.id, 1))}><ArrowDown size={14} /></button>
                <button type="button" className={ICON_BTN} aria-label={`Delete ${n.name}`} onClick={() => { if (confirm(`Delete the name “${n.name}”?`)) run(() => deleteSentenceNameAction(n.id)); }}><Trash2 size={14} /></button>
              </div>
              {isOpen && (
                <div className="space-y-1.5 border-t border-white/10 p-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="w-16 text-muted-foreground">name</span>
                    <SpheresTextInput value={n.name} label={`Name ${n.name}`} onCommit={(v) => save(() => updateSentenceNameAction(n.id, { name: v ?? "" }))} className="w-36" />
                    <span className="text-muted-foreground">also</span>
                    <SpheresTextInput value={n.aliases.join(", ") || null} optional placeholder="aliases, comma-separated" label={`Aliases of ${n.name}`}
                      onCommit={(v) => save(() => updateSentenceNameAction(n.id, { aliases: (v ?? "").split(",") }))} className="min-w-0 flex-1" />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="w-16 text-muted-foreground">verb</span>
                    <select className={SELECT} value={n.actionId} aria-label={`Verb of ${n.name}`} onChange={(e) => upd(n, { actionId: e.target.value, fromSiteIds: [], toSiteIds: [], gradeStepIds: [] }, { actionId: n.actionId, fromSiteIds: n.fromSiteIds, toSiteIds: n.toSiteIds, gradeStepIds: n.gradeStepIds })}>
                      {contacts.actions.filter((a) => !a.inverseOfId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                    <span className="text-muted-foreground">object</span>
                    <select className={SELECT} value={n.object ?? ""} aria-label={`Object of ${n.name}`} onChange={(e) => upd(n, { object: (e.target.value || null) as NonNullable<Parameters<typeof updateSentenceNameAction>[1]["object"]> | null }, { object: n.object as "none" | "held" | "worn" | null })}>
                      <option value="">any</option><option value="none">none</option><option value="held">held</option><option value="worn">worn</option>
                    </select>
                    <span className="text-muted-foreground">leads</span>
                    <select className={SELECT} value={n.leads ?? ""} aria-label={`Who leads in ${n.name}`} onChange={(e) => upd(n, { leads: (e.target.value || null) as ContactSentenceName["leads"] }, { leads: n.leads })}>
                      <option value="">any</option>{Object.entries(LEADS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <span className="text-muted-foreground">people</span>
                    <select className={SELECT} value={n.otherPerson == null ? "" : n.otherPerson ? "other" : "same"} aria-label={`People in ${n.name}`}
                      onChange={(e) => upd(n, { otherPerson: e.target.value === "" ? null : e.target.value === "other" }, { otherPerson: n.otherPerson })}>
                      <option value="">any</option><option value="other">another person</option><option value="same">herself</option>
                    </select>
                    <span className="text-muted-foreground">depth</span>
                    <select className={SELECT} value={n.depth ?? ""} aria-label={`Depth of ${n.name}`} onChange={(e) => upd(n, { depth: e.target.value || null }, { depth: n.depth })}>
                      <option value="">any</option>{grades.map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="w-16 text-muted-foreground">with</span>
                    <button type="button" className={toggle(!n.fromSiteIds.length)} onClick={() => n.fromSiteIds.length && upd(n, { fromSiteIds: [] }, { fromSiteIds: n.fromSiteIds })}>any</button>
                    {means.map((s) => <button key={s.id} type="button" className={toggle(n.fromSiteIds.includes(s.id))} onClick={() => upd(n, { fromSiteIds: flip(n.fromSiteIds, s.id) }, { fromSiteIds: n.fromSiteIds })}>{s.name}</button>)}
                    <span className="ml-2 text-muted-foreground">size</span>
                    <SpheresTextInput value={n.sizes.join(", ") || null} optional placeholder="any" label={`Sizes of ${n.name}`}
                      onCommit={(v) => save(() => updateSentenceNameAction(n.id, { sizes: (v ?? "").split(",") }))} className="w-40" />
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="w-16 text-muted-foreground">at</span>
                    <button type="button" className={toggle(!n.toSiteIds.length)} onClick={() => n.toSiteIds.length && upd(n, { toSiteIds: [] }, { toSiteIds: n.toSiteIds })}>any</button>
                    {targets.map((s) => <button key={s.id} type="button" className={toggle(n.toSiteIds.includes(s.id))} onClick={() => upd(n, { toSiteIds: flip(n.toSiteIds, s.id) }, { toSiteIds: n.toSiteIds })}>{s.name}</button>)}
                  </div>
                  {gradeSteps(n.actionId).length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="w-16 text-muted-foreground">grade</span>
                      <button type="button" className={toggle(!n.gradeStepIds.length)} onClick={() => n.gradeStepIds.length && upd(n, { gradeStepIds: [] }, { gradeStepIds: n.gradeStepIds })}>any</button>
                      {gradeSteps(n.actionId).map((st) => (
                        <button key={st.id} type="button" title={st.name} className={toggle(n.gradeStepIds.includes(st.id))}
                          onClick={() => upd(n, { gradeStepIds: flip(n.gradeStepIds, st.id) }, { gradeStepIds: n.gradeStepIds })}>{st.code}</button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {contacts.sentenceNames.length === 0 && <p className="text-xs italic text-muted-foreground">No name yet.</p>}
      <form className="flex flex-wrap items-center gap-1" onSubmit={(e) => { e.preventDefault(); if (adding.trim() && addVerb) save(() => createSentenceNameAction(adding, addVerb)).then((r) => { setAdding(""); if (r.id) setOpen(r.id); }).catch(() => {}); }}>
        <Plus size={14} className="text-muted-foreground" aria-hidden="true" />
        <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="New name" aria-label="The new name"
          className="h-8 w-40 rounded-md border border-muted-foreground/30 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
        <select className={SELECT} value={addVerb} aria-label="Its verb" onChange={(e) => setAddVerb(e.target.value)}>
          {contacts.actions.filter((a) => !a.inverseOfId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <button type="submit" disabled={!adding.trim()} className="h-8 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted/40 hover:text-foreground disabled:opacity-40">Add</button>
      </form>
    </div>
  );
}
