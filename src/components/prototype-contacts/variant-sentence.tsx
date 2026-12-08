"use client";

// PROTOTYPE (2026-12-08) — Variant C: a sentence builder in reading order — who → does what → where → with what.
// After a contact, "again" keeps who and the action (DP: M1 penis pussy · again → M2 … anus).
import { useState } from "react";
import { ACTIONS, ACTORS, newId, SITE_ACTIONS, SITES, whatFor } from "./contact-model";
import { chipCls } from "./proto-frame";
import type { VariantProps } from "./variant-body-map";

type Draft = { who: string | null; action: string | null; site: string | null };

export function VariantSentence({ objects, contacts, setContacts }: VariantProps) {
  const [d, setD] = useState<Draft>({ who: null, action: null, site: null });
  const [last, setLast] = useState<Draft | null>(null);
  const sites = d.action ? SITES.filter((s) => SITE_ACTIONS[s.id]!.includes(d.action!)) : [];
  const whats = d.action && d.site ? whatFor(d.action, ACTORS.find((a) => a.id === d.who), objects) : [];
  const token = (label: string, value: string | null, clear: () => void) => (
    <button type="button" onClick={clear} className="rounded-md border border-dashed border-muted-foreground/40 px-2 py-1 text-sm" title="Change">
      <span className="text-[10px] uppercase text-muted-foreground">{label}</span> {value ?? "…"}
    </button>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-muted/30 p-2">
        {token("who", d.who ? ACTORS.find((a) => a.id === d.who)!.name : null, () => setD({ who: null, action: null, site: null }))}
        {token("does", d.action, () => setD({ ...d, action: null, site: null }))}
        {token("where", d.site ? SITES.find((s) => s.id === d.site)!.name : null, () => setD({ ...d, site: null }))}
        {token("with", null, () => {})}
        {last && !d.who && (
          <button type="button" className={chipCls(false)} onClick={() => setD({ who: null, action: last.action, site: null })}>again: {last.action}…</button>
        )}
      </div>
      <div className="flex flex-wrap gap-1">
        {!d.who && ACTORS.map((a) => <button key={a.id} type="button" className={chipCls(false)} onClick={() => setD({ ...d, who: a.id })}>{a.name}</button>)}
        {d.who && !d.action && ACTIONS.map((a) => <button key={a.id} type="button" className={chipCls(false)} onClick={() => setD({ ...d, action: a.id })}>{a.name}</button>)}
        {d.who && d.action && !d.site && sites.map((s) => <button key={s.id} type="button" className={chipCls(false)} onClick={() => setD({ ...d, site: s.id })}>{s.name}</button>)}
        {d.who && d.action && d.site && whats.slice(0, 10).map((w) => (
          <button key={w} type="button" className={chipCls(false)} onClick={() => {
            setContacts([...contacts, { id: newId(), site: d.site!, action: d.action!, who: d.who!, what: w }]);
            setLast(d);
            setD({ who: null, action: null, site: null });
          }}>{w}</button>
        ))}
      </div>
      {d.who && !d.action && <p className="text-xs text-muted-foreground">Tip: after a contact, “again” keeps the action — DP is M1 · insert · Pussy · penis, then again · M2 · Anus · penis.</p>}
    </div>
  );
}
