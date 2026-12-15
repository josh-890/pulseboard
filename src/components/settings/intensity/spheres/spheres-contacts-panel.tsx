"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import type { ContactCatalogData, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import { createContactActionAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { cn } from "@/lib/utils";
import { SpheresContactActionRow } from "./spheres-contact-action-row";
import { SpheresContactSitesTab } from "./spheres-contact-sites-tab";
import { SpheresContactBonusTab } from "./spheres-contact-bonus-tab";
import { SpheresContactFamiliesTab } from "./spheres-contact-families-tab";
import { SpheresContactMoodsTab } from "./spheres-contact-moods-tab";
import { SpheresContactPlayedRolesTab } from "./spheres-contact-played-roles-tab";
import { SpheresContactNamesTab } from "./spheres-contact-names-tab";
import { SpheresContactPosesTab } from "./spheres-contact-poses-tab";
import { SpheresContactMarksTab } from "./spheres-contact-marks-tab";
import { SpheresTemplateReferencesTab } from "./spheres-template-references-tab";
import { SpheresStaleDescriptions } from "./spheres-stale-descriptions";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresContactsPanelProps = { contacts: ContactCatalogData; strands: SpheresStrand[] };

const TABS = [
  { id: "actions", label: "Actions" },
  { id: "families", label: "Families" },
  { id: "names", label: "Names" },
  { id: "poses", label: "Poses" },
  { id: "references", label: "References" },
  { id: "sites", label: "Ports" },
  { id: "moods", label: "Moods" },
  { id: "marks", label: "Marks" },
  { id: "played", label: "Played roles" },
  { id: "bonus", label: "Bonus" },
] as const;

// "Places & actions" (contact model, slice 4, 2026-12-09): what the sentences of the rating card are made of.
export function SpheresContactsPanel({ contacts, strands }: SpheresContactsPanelProps) {
  const { save } = useSpheresEdit();
  const params = useSearchParams();
  const asked = params.get("ctab");
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>(TABS.find((t) => t.id === asked)?.id ?? "actions");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState("");

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        A sentence is <em>who · does · where · with what</em>. Its value: per site of hers the strongest sentence (the action at the site, its extras, the
        load of what fills an opening), plus the connection bonuses.
      </p>
      <SpheresStaleDescriptions count={contacts.staleDescriptions} />
      <div role="tablist" aria-label="Places & actions" className="flex gap-1 border-b border-white/10">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={cn("-mb-px border-b-2 px-3 py-1.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              tab === t.id ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {t.label}
            <span className="ml-1 text-xs tabular-nums text-muted-foreground">{t.id === "actions" ? contacts.actions.length : t.id === "sites" ? contacts.sites.length : t.id === "families" ? contacts.families.length : t.id === "moods" ? contacts.moods.length : t.id === "marks" ? contacts.marks.length : t.id === "played" ? contacts.playedRoles.length : t.id === "names" ? contacts.sentenceNames.length : t.id === "poses" ? contacts.poses.length : ""}</span>
          </button>
        ))}
      </div>

      {tab === "actions" && (
        <div className="space-y-2">
          {contacts.actions.map((a, i) => (
            <SpheresContactActionRow key={a.id} contacts={contacts} strands={strands} action={a} index={i} open={open === a.id} onToggle={() => setOpen(open === a.id ? null : a.id)} />
          ))}
          <form className="flex items-center gap-1" onSubmit={(e) => {
            e.preventDefault();
            if (adding.trim()) save(() => createContactActionAction(adding)).then((r) => { setAdding(""); if (r.id) setOpen(r.id); }).catch(() => {});
          }}>
            <Plus size={14} className="text-muted-foreground" aria-hidden="true" />
            <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="New action" aria-label="Name of the new action"
              className="h-8 w-48 rounded-md border border-muted-foreground/30 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
            <button type="submit" disabled={!adding.trim()} className="h-8 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted/40 hover:text-foreground disabled:opacity-40">Add</button>
          </form>
        </div>
      )}
      {tab === "families" && <SpheresContactFamiliesTab contacts={contacts} />}
      {tab === "names" && <SpheresContactNamesTab contacts={contacts} strands={strands} />}
      {tab === "poses" && <SpheresContactPosesTab contacts={contacts} />}
      {tab === "references" && <SpheresTemplateReferencesTab strands={strands} />}
      {tab === "sites" && <SpheresContactSitesTab contacts={contacts} />}
      {tab === "moods" && <SpheresContactMoodsTab contacts={contacts} strands={strands} />}
      {tab === "marks" && <SpheresContactMarksTab contacts={contacts} strands={strands} />}
      {tab === "played" && <SpheresContactPlayedRolesTab contacts={contacts} />}
      {tab === "bonus" && <SpheresContactBonusTab bonus={contacts.bonus} />}
    </div>
  );
}
