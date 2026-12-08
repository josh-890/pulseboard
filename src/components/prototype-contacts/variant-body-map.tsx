"use client";

// PROTOTYPE (2026-12-08) — Variant A: a body map. Tap a site → its actions → who (preset by the action) → with what
// (tapping it adds the contact).
import { useState } from "react";
import { cn } from "@/lib/utils";
import { ACTIONS, ACTORS, defaultWho, newId, SITE_ACTIONS, SITES, whatFor, type Contact, type ProtoObject } from "./contact-model";
import { chipCls } from "./proto-frame";

export type VariantProps = { objects: ProtoObject[]; contacts: Contact[]; setContacts: (c: Contact[]) => void };

export function VariantBodyMap({ objects, contacts, setContacts }: VariantProps) {
  const [site, setSite] = useState<string | null>(null);
  const [action, setAction] = useState<string | null>(null);
  const [who, setWho] = useState("W1");
  const [more, setMore] = useState(false);
  const count = (id: string) => contacts.filter((c) => c.site === id).length;
  const whats = action ? whatFor(action, ACTORS.find((a) => a.id === who), objects) : [];

  return (
    <div className="flex flex-col gap-4 sm:flex-row">
      <div className="relative mx-auto h-[420px] w-[220px] shrink-0 rounded-[110px_110px_60px_60px] border border-muted-foreground/25 bg-muted/20" aria-label="Body map">
        <div className="absolute left-1/2 top-2 h-16 w-16 -translate-x-1/2 rounded-full border border-muted-foreground/25" aria-hidden="true" />
        {SITES.map((s) => (
          <button key={s.id} type="button" onClick={() => { setSite(s.id); setAction(null); }}
            style={{ left: `${s.x}%`, top: `${s.y}%` }}
            className={cn("absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[10px] shadow-sm",
              site === s.id ? "border-sky-500 bg-sky-500 text-white" : s.opening ? "border-rose-400 bg-background" : "border-muted-foreground/40 bg-background")}>
            {s.name}{count(s.id) ? ` ·${count(s.id)}` : ""}
          </button>
        ))}
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        {!site && <p className="text-sm text-muted-foreground">Tap a place on the body.</p>}
        {site && (
          <>
            <p className="text-sm font-semibold">{SITES.find((s) => s.id === site)!.name}</p>
            <div className="flex flex-wrap gap-1">
              {SITE_ACTIONS[site]!.map((a) => (
                <button key={a} type="button" className={chipCls(action === a)} onClick={() => { setAction(a); setWho(defaultWho(site, a)); setMore(false); }}>
                  {ACTIONS.find((x) => x.id === a)!.name}
                </button>
              ))}
            </div>
            {action && (
              <>
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-xs text-muted-foreground">who</span>
                  {ACTORS.map((a) => <button key={a.id} type="button" className={chipCls(who === a.id)} onClick={() => setWho(a.id)}>{a.name}</button>)}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-xs text-muted-foreground">with — tap to add</span>
                  {(more ? whats : whats.slice(0, 6)).map((w) => (
                    <button key={w} type="button" className={chipCls(false)} onClick={() => setContacts([...contacts, { id: newId(), site, action, who, what: w }])}>{w}</button>
                  ))}
                  {whats.length > 6 && !more && <button type="button" className="text-xs underline" onClick={() => setMore(true)}>+{whats.length - 6} more…</button>}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
