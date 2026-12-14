"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { ContactCatalogData, ContactPlayedRole } from "@/lib/services/intensity-spheres-catalog-service";
import { createPlayedRoleAction, deletePlayedRoleAction, movePlayedRoleAction, updatePlayedRoleAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { SpheresTextInput } from "./spheres-text-input";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresContactPlayedRolesTabProps = { contacts: ContactCatalogData };

const ICON_BTN =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const SELECT = "h-7 rounded-md border border-muted-foreground/30 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring";
const INPUT = "h-8 w-36 rounded-md border border-muted-foreground/30 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring";

// The played role pairs (scene-description model S2a, 2026-12-14): a role someone plays towards another in a Szene —
// staged, not real (real relations are the people's Connections). Value 0 — context: the side that leads gives the
// default ● on arrows between them and is the counterpart of an abuse frame.
export function SpheresContactPlayedRolesTab({ contacts }: SpheresContactPlayedRolesTabProps) {
  const { save, run } = useSpheresEdit();
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const leadsLabel = (r: ContactPlayedRole) => (r.leads === "A" ? r.sideA : r.leads === "B" ? r.sideB : null);

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        A role someone <em>plays</em> towards another in a Szene — Dom / Sub, teacher / student. Staged, not real: real relations are the people&apos;s
        Connections. It counts nothing (value 0); the side that <em>leads</em> leads on the arrows between them unless a sentence says otherwise, and is the
        counterpart of an abuse frame.
      </p>
      <ul className="space-y-1">
        {contacts.playedRoles.map((r, i) => (
          <li key={r.id} className="space-y-1 rounded-md border border-white/10 p-2" data-testid={`played-${r.sideA}-${r.sideB}`}>
            <div className="flex flex-wrap items-center gap-1.5">
              <SpheresTextInput value={r.sideA} label={`First side of ${r.sideA} / ${r.sideB}`} onCommit={(v) => save(() => updatePlayedRoleAction(r.id, { sideA: v ?? "" }))} className="w-32 font-semibold" />
              <span className="text-muted-foreground">/</span>
              <SpheresTextInput value={r.sideB} label={`Second side of ${r.sideA} / ${r.sideB}`} onCommit={(v) => save(() => updatePlayedRoleAction(r.id, { sideB: v ?? "" }))} className="w-32 font-semibold" />
              <label className="inline-flex items-center gap-1 text-xs text-muted-foreground" title="The side that leads on the arrows between them">
                leads
                <select className={SELECT} value={r.leads ?? ""} aria-label={`Who leads in ${r.sideA} / ${r.sideB}`}
                  onChange={(e) => run(() => updatePlayedRoleAction(r.id, { leads: (e.target.value || null) as "A" | "B" | null }), () => updatePlayedRoleAction(r.id, { leads: r.leads }))}>
                  <option value="">—</option>
                  <option value="A">{r.sideA}</option>
                  <option value="B">{r.sideB}</option>
                </select>
              </label>
              {r.used > 0 && <span className="text-[11px] tabular-nums text-muted-foreground">in {r.used} Szene{r.used === 1 ? "" : "n"}</span>}
              <span className="ml-auto flex items-center">
                <button type="button" className={ICON_BTN} disabled={i === 0} aria-label={`Move ${r.sideA} / ${r.sideB} up`} onClick={() => run(() => movePlayedRoleAction(r.id, -1))}><ArrowUp size={14} /></button>
                <button type="button" className={ICON_BTN} disabled={i === contacts.playedRoles.length - 1} aria-label={`Move ${r.sideA} / ${r.sideB} down`} onClick={() => run(() => movePlayedRoleAction(r.id, 1))}><ArrowDown size={14} /></button>
                <button type="button" className={ICON_BTN} disabled={r.used > 0} aria-label={`Delete ${r.sideA} / ${r.sideB}`}
                  title={r.used ? "It is played in a Szene — it cannot be deleted" : "Delete the pair"}
                  onClick={() => { if (confirm(`Delete “${r.sideA} / ${r.sideB}”?`)) run(() => deletePlayedRoleAction(r.id)); }}>
                  <Trash2 size={14} />
                </button>
              </span>
            </div>
            <SpheresTextInput value={r.description} optional placeholder="What it means" label={`Description of ${r.sideA} / ${r.sideB}`}
              onCommit={(v) => save(() => updatePlayedRoleAction(r.id, { description: v }))} className="w-full text-xs" />
            {leadsLabel(r) && <p className="text-[11px] text-muted-foreground">{leadsLabel(r)} leads ●</p>}
          </li>
        ))}
      </ul>
      {contacts.playedRoles.length === 0 && <p className="text-xs italic text-muted-foreground">No played role yet.</p>}
      <form className="flex flex-wrap items-center gap-1"
        onSubmit={(e) => { e.preventDefault(); if (a.trim() && b.trim()) save(() => createPlayedRoleAction(a, b)).then(() => { setA(""); setB(""); }).catch(() => {}); }}>
        <Plus size={14} className="text-muted-foreground" aria-hidden="true" />
        <input value={a} onChange={(e) => setA(e.target.value)} placeholder="Dom" aria-label="First side of the new pair" className={INPUT} />
        <span className="text-muted-foreground">/</span>
        <input value={b} onChange={(e) => setB(e.target.value)} placeholder="Sub" aria-label="Second side of the new pair" className={INPUT} />
        <button type="submit" disabled={!a.trim() || !b.trim()} className="h-8 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted/40 hover:text-foreground disabled:opacity-40">Add</button>
      </form>
    </div>
  );
}
