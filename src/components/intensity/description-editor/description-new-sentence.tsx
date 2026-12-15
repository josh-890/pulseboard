"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Plus, Search } from "lucide-react";
import type { EditorData, Ref, SentenceDraft } from "@/lib/services/description-editor-service";
import { cn } from "@/lib/utils";
import { actionsFor, meansPortsOf, parseSentence, portsOf, sentenceFromName, targetsFor } from "./description-model";

export type DescriptionNewSentenceProps = { data: EditorData; onAdd: (s: SentenceDraft) => void };

type Partial_ = { from?: Ref | null; fromSiteId?: string | null; actionId?: string; to?: Ref };

const chip = (on = false) =>
  cn("rounded-full border px-2 py-0.5 text-[12px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 [@media(pointer:coarse)]:min-h-8",
    on ? "border-sky-400/70 bg-sky-400/20 text-white" : "border-white/15 bg-white/[0.04] text-white/80 hover:border-white/40 hover:text-white");

// A new sentence (S4, decided 2026-12-14): a search field that completes a whole sentence from words ("m1 penis anna
// mouth"), and below it the guided chain who → with → does → to whom → where — each step offers only what the
// previous allows. Names and templates join the search with S4b.
export function DescriptionNewSentence({ data, onAdd }: DescriptionNewSentenceProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [p, setP] = useState<Partial_>({});
  const parsed = useMemo(() => (text.trim() ? parseSentence(data, text) : null), [data, text]);
  // names and their aliases (S4b): "blo" → Blowjob, filled with the photo's people
  const named = useMemo(() => {
    const t = text.trim().toLowerCase();
    if (t.length < 2) return [];
    return data.names
      .filter((n) => [n.name, ...n.aliases].some((x) => x.toLowerCase().startsWith(t) || x.toLowerCase().split(/\s+/).some((w) => w.startsWith(t))))
      .flatMap((n) => { const s = sentenceFromName(data, n); return s ? [{ name: n.name, s }] : []; })
      .slice(0, 5);
  }, [data, text]);
  const reset = () => { setText(""); setP({}); setOpen(false); };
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
    <div className="space-y-2 rounded-lg border border-sky-400/30 bg-sky-400/[0.05] p-2" data-testid="description-new-sentence">
      <label className="flex items-center gap-1.5 rounded-md border border-white/15 bg-black/30 px-2">
        <Search size={13} className="text-white/40" aria-hidden="true" />
        <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="m1 penis anna mouth · anna fingers anus …" aria-label="Describe the sentence in words"
          onKeyDown={(e) => {
            if (e.key === "Enter" && (named[0] || parsed?.sentence)) { e.preventDefault(); add(named[0]?.s ?? parsed!.sentence!); }
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); reset(); }
          }}
          className="h-8 w-full bg-transparent text-[12px] text-white placeholder:text-white/30 focus:outline-none" />
      </label>
      {named.length > 0 && (
        <ul className="space-y-0.5" aria-label="Names">
          {named.map((n, i) => (
            <li key={n.name}>
              <button type="button" onClick={() => add(n.s)} className={cn("w-full rounded px-2 py-0.5 text-left text-[12px] hover:bg-white/10", i === 0 && "bg-sky-400/15 text-sky-100")}>
                {i === 0 && "⏎ "}{n.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {parsed && !named.length && <p className={cn("text-[11px]", parsed.sentence ? "text-sky-200" : "text-white/50")}>{parsed.sentence ? `⏎ ${parsed.label}` : parsed.label}</p>}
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
