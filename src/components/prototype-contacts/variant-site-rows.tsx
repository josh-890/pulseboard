"use client";

// PROTOTYPE (2026-12-08) — Variant B: fixed rows like a seat plan. Every site is a row with its contacts; "+" opens
// an inline line: action → who → with what (tap adds). The openings come first.
import { useState } from "react";
import { ACTIONS, ACTORS, actorName, defaultWho, newId, SITE_ACTIONS, SITES, whatFor } from "./contact-model";
import { chipCls } from "./proto-frame";
import type { VariantProps } from "./variant-body-map";

export function VariantSiteRows({ objects, contacts, setContacts }: VariantProps) {
  const [adding, setAdding] = useState<{ site: string; action: string | null; who: string } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const order = [...SITES].sort((a, b) => Number(!!b.opening) - Number(!!a.opening));
  const shown = showAll ? order : order.filter((s) => s.opening || contacts.some((c) => c.site === s.id) || adding?.site === s.id);

  return (
    <div className="space-y-1">
      {shown.map((s) => {
        const mine = contacts.filter((c) => c.site === s.id);
        const open = adding?.site === s.id;
        const whats = open && adding.action ? whatFor(adding.action, ACTORS.find((a) => a.id === adding.who), objects) : [];
        return (
          <div key={s.id} className="rounded-md border border-muted-foreground/20 px-2 py-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-24 shrink-0 text-sm font-medium">{s.name}</span>
              {mine.map((c) => (
                <span key={c.id} className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-xs">
                  {c.action === "insert" ? "" : `${c.action} · `}{actorName(c.who)} · {c.what}
                  <button type="button" aria-label="Remove" onClick={() => setContacts(contacts.filter((x) => x.id !== c.id))}>✕</button>
                </span>
              ))}
              {mine.length > 0 && mine.filter((c) => c.action === "insert").length >= 2 && <span className="rounded bg-rose-500/20 px-1 text-[10px]">same opening</span>}
              <button type="button" className={chipCls(open)} onClick={() => setAdding(open ? null : { site: s.id, action: s.opening ? "insert" : null, who: s.opening ? defaultWho(s.id, "insert") : "W1" })}>+</button>
            </div>
            {open && (
              <div className="mt-1.5 space-y-1 pl-24">
                <div className="flex flex-wrap gap-1">
                  {SITE_ACTIONS[s.id]!.map((a) => (
                    <button key={a} type="button" className={chipCls(adding.action === a)} onClick={() => setAdding({ ...adding, action: a, who: defaultWho(s.id, a) })}>{ACTIONS.find((x) => x.id === a)!.name}</button>
                  ))}
                </div>
                {adding.action && (
                  <>
                    <div className="flex flex-wrap gap-1">
                      {ACTORS.map((a) => <button key={a.id} type="button" className={chipCls(adding.who === a.id)} onClick={() => setAdding({ ...adding, who: a.id })}>{a.name}</button>)}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {whats.slice(0, 8).map((w) => (
                        <button key={w} type="button" className={chipCls(false)} onClick={() => { setContacts([...contacts, { id: newId(), site: s.id, action: adding.action!, who: adding.who, what: w }]); setAdding(null); }}>{w}</button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
      <button type="button" className="text-xs underline" onClick={() => setShowAll(!showAll)}>{showAll ? "only the openings and what is used" : "all places (nipples, clitoris, labia …)"}</button>
    </div>
  );
}
