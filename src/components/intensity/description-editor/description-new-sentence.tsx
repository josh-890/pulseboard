"use client";

import { useCallback, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import type { EditorData, Ref, SentenceDraft } from "@/lib/services/description-editor-service";
import { cn } from "@/lib/utils";
import { actionsFor, meansPortsOf, portsOf, targetsFor } from "./description-model";

export type DescriptionNewSentenceProps = {
  data: EditorData;
  onAdd: (s: SentenceDraft) => void;
  /** opened from a person's row (2026-12-16 — "+ acts on …" at a man): the chain starts with them as who acts */
  startFrom?: Ref | null;
};

type Partial_ = { from?: Ref | null; fromSiteId?: string | null; actionId?: string; to?: Ref };

const chip = (on = false) =>
  cn("rounded-full border px-2 py-0.5 text-[12px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 [@media(pointer:coarse)]:min-h-8",
    on ? "border-sky-400/70 bg-sky-400/20 text-white" : "border-white/15 bg-white/[0.04] text-white/80 hover:border-white/40 hover:text-white");

// A new sentence by the guided chain (S4, decided 2026-12-14): who → with → does → to whom → where — each step offers
// only what the previous allows. The words, names and templates live in the search line at the top (2026-12-15).
export function DescriptionNewSentence({ data, onAdd, startFrom }: DescriptionNewSentenceProps) {
  const [open, setOpen] = useState(!!startFrom);
  const [p, setP] = useState<Partial_>(startFrom ? { from: startFrom } : {});
  // opened from a person's row: bring the chain into view
  const into = useCallback((el: HTMLDivElement | null) => { if (el && startFrom) el.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [startFrom]);
  const reset = () => { setP({}); setOpen(false); };
  const add = (s: SentenceDraft) => { onAdd(s); reset(); };
  const finish = (toSiteId: string) =>
    add({ from: p.from ?? null, fromSiteId: p.fromSiteId ?? null, objectId: null, size: null, fluid: null, to: p.to!, toSiteId, actionId: p.actionId!, leads: null, depth: null, manners: [], result: null, gradeStepId: null, extraOptionIds: [] });

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 rounded-md border border-dashed border-white/20 px-2 py-1 text-[12px] text-white/70 transition-colors duration-150 hover:border-white/50 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60">
        <Plus size={12} aria-hidden="true" /> sentence
      </button>
    );
  }
  const step = (title: string, body: ReactNode) => (
    <div className="flex flex-wrap items-center gap-1">
      <span className="w-12 shrink-0 text-[10px] uppercase tracking-wider text-white/40">{title}</span>
      {body}
    </div>
  );
  const whoDone = "from" in p;
  return (
    <div ref={into} className="space-y-2 rounded-lg border border-sky-400/30 bg-sky-400/[0.05] p-2" data-testid="description-new-sentence">
      <div className="space-y-1">
        {step("who", <>
          {data.people.map((x) => <button key={JSON.stringify(x.ref)} type="button" className={chip(whoDone && JSON.stringify(p.from) === JSON.stringify(x.ref))} onClick={() => setP({ from: x.ref })}>{x.label.replace(/\s*\(.*\)$/, "")}</button>)}
          <button type="button" className={chip(whoDone && !!p.from && "someone" in p.from)} onClick={() => setP({ from: { someone: true } })}>someone</button>
          <button type="button" className={chip(whoDone && p.from === null)} onClick={() => setP({ from: null, fromSiteId: null })} title="An object that sits — nobody holds it">— sits</button>
        </>)}
        {whoDone && p.from && !("fromSiteId" in p) && step("with", <>
          {meansPortsOf(data, p.from).map((x) => <button key={x.id} type="button" className={chip()} onClick={() => setP({ ...p, fromSiteId: x.id })}>{x.name}</button>)}
          <button type="button" className={chip()} onClick={() => setP({ ...p, fromSiteId: null })} title="She shows, he watches — no means">nothing</button>
        </>)}
        {whoDone && "fromSiteId" in p && !p.actionId && step("does", actionsFor(data, p.fromSiteId ?? null).map((a) => (
          <button key={a.id} type="button" className={chip()} onClick={() => setP({ ...p, actionId: a.id })}>{a.name}</button>
        )))}
        {p.actionId && !p.to && step("to", data.people.map((x) => (
          <button key={JSON.stringify(x.ref)} type="button" className={chip()} onClick={() => setP({ ...p, to: x.ref })}>{x.label.replace(/\s*\(.*\)$/, "")}</button>
        )))}
        {p.actionId && p.to && step("where", (targetsFor(data, p.to, p.actionId).length ? targetsFor(data, p.to, p.actionId) : portsOf(data, p.to)).map((x) => (
          <button key={x.id} type="button" className={chip()} onClick={() => finish(x.id)}>{x.name}</button>
        )))}
      </div>
      <div className="flex justify-end">
        <button type="button" onClick={reset} className="rounded px-2 py-0.5 text-[12px] text-white/50 hover:text-white">Cancel</button>
      </div>
    </div>
  );
}
