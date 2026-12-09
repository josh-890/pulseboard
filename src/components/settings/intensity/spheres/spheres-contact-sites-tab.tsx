"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { ContactCatalogData, ContactSite } from "@/lib/services/intensity-spheres-catalog-service";
import { createSiteAction, deleteSiteAction, moveSiteAction, updateSiteAction } from "@/lib/actions/intensity-spheres-editor-actions";
import type { Opening } from "@/lib/intensity-spheres";
import { SpheresTextInput } from "./spheres-text-input";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresContactSitesTabProps = { contacts: ContactCatalogData };

const ICON_BTN =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const SELECT = "h-7 rounded-md border border-muted-foreground/30 bg-muted/30 px-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring";
const OWNERS = [
  { id: "WOMAN", label: "Hers", hint: "Sites of a woman" },
  { id: "MAN", label: "His", hint: "Sites of a man" },
  { id: "BOTH", label: "Anyone's", hint: "Sites of either" },
] as const;
const OPENINGS: { id: Opening | ""; label: string }[] = [{ id: "", label: "—" }, { id: "PUSSY", label: "Pussy" }, { id: "ANUS", label: "Anus" }, { id: "MOUTH", label: "Mouth" }];

// The sites of the contact model (slice 4, 2026-12-09), by whose they are. An opening reads the load of what fills
// it by that opening's table; the area groups them in the card.
export function SpheresContactSitesTab({ contacts }: SpheresContactSitesTabProps) {
  const { save, run } = useSpheresEdit();
  const [adding, setAdding] = useState<{ name: string; owner: ContactSite["owner"] } | null>(null);
  const actionsAt = (id: string) => contacts.siteActions.filter((p) => p.siteId === id).map((p) => contacts.actions.find((a) => a.id === p.actionId)?.name).filter(Boolean);

  return (
    <div className="space-y-4">
      {OWNERS.map((o) => {
        const list = contacts.sites.filter((s) => s.owner === o.id);
        if (!list.length) return null;
        return (
          <section key={o.id} className="space-y-1" aria-label={o.hint}>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{o.label}</h3>
            <ul className="space-y-1">
              {list.map((s) => {
                const i = contacts.sites.indexOf(s);
                const used = contacts.use.sites[s.id] ?? 0;
                const acts = actionsAt(s.id);
                return (
                  <li key={s.id} className="space-y-1 rounded-md border border-white/10 p-2" data-testid={`site-${s.name}`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SpheresTextInput value={s.name} label={`Name of the site ${s.name}`} onCommit={(v) => save(() => updateSiteAction(s.id, { name: v ?? "" }))} className="w-36 font-semibold" />
                      <select className={SELECT} value={s.owner} aria-label={`Whose ${s.name} is`}
                        onChange={(e) => run(() => updateSiteAction(s.id, { owner: e.target.value as ContactSite["owner"] }), () => updateSiteAction(s.id, { owner: s.owner }))}>
                        {OWNERS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                      </select>
                      <label className="inline-flex items-center gap-1 text-xs text-muted-foreground" title="An opening reads the load of what fills it">
                        opening
                        <select className={SELECT} value={s.opening ?? ""} aria-label={`Opening of ${s.name}`}
                          onChange={(e) => run(() => updateSiteAction(s.id, { opening: (e.target.value || null) as Opening | null }), () => updateSiteAction(s.id, { opening: s.opening }))}>
                          {OPENINGS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                        </select>
                      </label>
                      <label className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        area
                        <SpheresTextInput value={s.area} label={`Area of ${s.name}`} onCommit={(v) => save(() => updateSiteAction(s.id, { area: v ?? "" }))} className="w-24" />
                      </label>
                      {used > 0 && <span className="text-[11px] tabular-nums text-muted-foreground">{used} sentences</span>}
                      <span className="ml-auto flex items-center">
                        <button type="button" className={ICON_BTN} disabled={i === 0} aria-label={`Move ${s.name} up`} onClick={() => run(() => moveSiteAction(s.id, -1))}><ArrowUp size={14} /></button>
                        <button type="button" className={ICON_BTN} disabled={i === contacts.sites.length - 1} aria-label={`Move ${s.name} down`} onClick={() => run(() => moveSiteAction(s.id, 1))}><ArrowDown size={14} /></button>
                        <button type="button" className={ICON_BTN} disabled={used > 0} aria-label={`Delete site ${s.name}`}
                          title={used ? `${used} sentences use it — it cannot be deleted` : "Delete the site"}
                          onClick={() => { if (confirm(`Delete the site “${s.name}”? Its actions go with it.`)) run(() => deleteSiteAction(s.id)); }}>
                          <Trash2 size={14} />
                        </button>
                      </span>
                    </div>
                    <SpheresTextInput value={s.description} optional placeholder="Description" label={`Description of ${s.name}`} onCommit={(v) => save(() => updateSiteAction(s.id, { description: v }))} className="w-full text-xs" />
                    <p className="text-[11px] text-muted-foreground">{acts.length ? `takes ${acts.join(", ")}` : "takes no action yet — add it under Actions"}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {adding ? (
        <form className="flex flex-wrap items-center gap-1" onSubmit={(e) => { e.preventDefault(); if (adding.name.trim()) save(() => createSiteAction(adding)).then(() => setAdding(null)).catch(() => {}); }}>
          <input autoFocus value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} placeholder="Name" aria-label="Name of the new site"
            className="h-7 w-40 rounded-md border border-muted-foreground/30 bg-muted/30 px-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring" />
          <select className={SELECT} value={adding.owner} aria-label="Whose the new site is" onChange={(e) => setAdding({ ...adding, owner: e.target.value as ContactSite["owner"] })}>
            {OWNERS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
          <button type="submit" disabled={!adding.name.trim()} className="h-7 rounded-md bg-primary px-2 text-xs font-semibold text-primary-foreground disabled:opacity-40">Add site</button>
          <button type="button" onClick={() => setAdding(null)} className="h-7 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted/40">Cancel</button>
        </form>
      ) : (
        <button type="button" onClick={() => setAdding({ name: "", owner: "WOMAN" })} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted/40 hover:text-foreground">
          <Plus size={14} /> Site
        </button>
      )}
    </div>
  );
}
