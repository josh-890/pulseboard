"use client";

// PROTOTYPE (2026-12-08) — throwaway. The frame every variant shares: presets, the contacts entered, what the app
// would derive, and a click counter to judge speed.
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { derive, newId, PRESETS, sentence, type Contact } from "./contact-model";

export type ProtoFrameProps = {
  contacts: Contact[];
  setContacts: (c: Contact[]) => void;
  clicks: number;
  resetClicks: () => void;
  children: ReactNode;
};

export const chipCls = (on: boolean) =>
  cn("rounded-md border px-2 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    on ? "border-sky-500 bg-sky-500/20 font-semibold" : "border-muted-foreground/30 hover:bg-muted/50");

export function ProtoFrame({ contacts, setContacts, clicks, resetClicks, children }: ProtoFrameProps) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-xs text-muted-foreground">Presets</span>
          {PRESETS.map((p) => (
            <button key={p.name} type="button" className={chipCls(false)} onClick={() => setContacts([...contacts, ...p.contacts.map((c) => ({ ...c, id: newId() }))])}>{p.name}</button>
          ))}
        </div>
        {children}
      </div>
      <aside className="space-y-3 rounded-lg border border-muted-foreground/20 p-3 text-sm">
        <div className="flex items-center justify-between">
          <span className="font-semibold">Contacts ({contacts.length})</span>
          <span className="flex items-center gap-2 text-xs">
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono" title="Clicks since the last reset">{clicks} clicks</span>
            <button type="button" className="underline" onClick={() => { setContacts([]); resetClicks(); }}>clear</button>
          </span>
        </div>
        <ul className="space-y-1">
          {contacts.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 rounded bg-muted/30 px-2 py-1 text-xs">
              <span>{sentence(c)}</span>
              <button type="button" aria-label="Remove" className="text-muted-foreground hover:text-foreground" onClick={() => setContacts(contacts.filter((x) => x.id !== c.id))}>✕</button>
            </li>
          ))}
          {!contacts.length && <li className="text-xs italic text-muted-foreground">Nothing yet — try a preset, or enter DP by hand and watch the clicks.</li>}
        </ul>
        <div>
          <p className="mb-1 text-xs font-semibold text-muted-foreground">The app would derive</p>
          <ul className="list-disc space-y-0.5 pl-4 text-xs">{derive(contacts).map((d) => <li key={d}>{d}</li>)}</ul>
        </div>
      </aside>
    </div>
  );
}
