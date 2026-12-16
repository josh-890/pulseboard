"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, Images, Plus, Trash2 } from "lucide-react";
import type { SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { SPHERES, type Sphere } from "@/lib/intensity-spheres";
import { createStrandAction, deleteStrandAction, moveStrandAction, updateStrandAction } from "@/lib/actions/intensity-spheres-editor-actions";
import { sphereName } from "@/components/intensity/rating-card/rating-card-model";
import { cn } from "@/lib/utils";
import { SpheresStepsTab } from "./spheres-steps-tab";
import { SpheresRolesTab, STRAND_KINDS } from "./spheres-roles-tab";
import { SpheresFillingsPanel } from "./spheres-fillings-panel";
import { SpheresObjectsPanel } from "./spheres-objects-panel";
import { SpheresContactsPanel } from "./spheres-contacts-panel";
import { SpheresObjectScalePanel } from "./spheres-object-scale-panel";
import { SpheresBoundariesPanel } from "./spheres-boundaries-panel";
import { SpheresPresetsTab } from "./spheres-presets-tab";
import { SpheresMatrixTab } from "./spheres-matrix-tab";
import { SpheresModifiersTab } from "./spheres-modifiers-tab";
import { SpheresTextInput } from "./spheres-text-input";
import { SpheresTransfer } from "./spheres-transfer";
import { useSpheresEdit } from "./use-spheres-edit";

export type SpheresCatalogEditorProps = {
  catalog: SpheresCatalog;
  /** Acts per strand */
  usage: Record<string, number>;
  /** The top of the scale (colours, the cap in the preset card) */
  max: number;
  /** The panels both models share: extras, signs, relations, Max */
  shared: { id: string; label: string; node: ReactNode }[];
  /** The description model: the old presets are hidden (the templates replace them — S5 clean-up, 2026-12-15) */
  describing?: boolean;
};

const TABS = [
  { id: "steps", label: "Steps" },
  { id: "modifiers", label: "Modifiers" },
  { id: "presets", label: "Presets" },
  { id: "matrix", label: "Matrix" },
  { id: "roles", label: "Roles" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const ICON_BTN =
  "inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";
const ITEM = "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

// The spheres catalogue editor (ADR-0036 round 6, S4 — grilled 2026-12-07): the spheres and their strands on the
// left, then the catalogue's other parts; the chosen strand on the right with its tabs. `?part=` and `?tab=` keep
// the place; on a phone the list and the detail take turns.
export function SpheresCatalogEditor({ catalog, usage, max, shared, describing }: SpheresCatalogEditorProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { save, run } = useSpheresEdit();
  const part = params.get("part") ?? catalog.strands[0]?.id ?? "fillings";
  const tabs = TABS.filter((t) => !(describing && t.id === "presets"));
  const tab = (tabs.some((t) => t.id === params.get("tab")) ? params.get("tab") : "steps") as Tab;
  const [adding, setAdding] = useState<{ sphere: Sphere; name: string; kind: (typeof STRAND_KINDS)[number]["id"] } | null>(null);

  const go = (next: { part?: string | null; tab?: Tab }) => {
    const p = new URLSearchParams(params.toString());
    if (next.part !== undefined) {
      if (next.part) p.set("part", next.part);
      else p.delete("part");
    }
    if (next.tab) p.set("tab", next.tab);
    router.replace(`${pathname}?${p.toString()}`, { scroll: false });
  };
  const strand = catalog.strands.find((s) => s.id === part) ?? null;
  const sharedPart = shared.find((s) => s.id === part);
  const detailOpen = params.has("part");

  const listItem = (id: string, label: ReactNode, extra?: ReactNode) => (
    <button
      type="button"
      onClick={() => go({ part: id })}
      aria-current={part === id ? "true" : undefined}
      className={cn(ITEM, part === id ? "bg-primary/15 font-semibold text-foreground" : "text-muted-foreground hover:bg-muted/40 hover:text-foreground")}
    >
      <span className="truncate">{label}</span>
      {extra}
    </button>
  );

  return (
    <div className="glass flex min-h-[480px] flex-col gap-4 rounded-xl p-3 md:flex-row" data-testid="spheres-editor">
      <nav aria-label="Catalogue parts" className={cn("shrink-0 space-y-3 md:w-56", detailOpen && "hidden md:block")}>
        <SpheresTransfer />
        {SPHERES.map((sp) => (
          <div key={sp}>
            <div className="px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{sphereName(sp)}</div>
            {catalog.strands.filter((s) => s.sphere === sp).map((s) => (
              <div key={s.id}>{listItem(s.id, s.name, usage[s.id] ? <span className="text-xs tabular-nums text-muted-foreground" title={`${usage[s.id]} acts`}>{usage[s.id]}</span> : null)}</div>
            ))}
          </div>
        ))}
        {adding ? (
          <form
            className="space-y-1.5 rounded-md border border-white/10 p-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!adding.name.trim()) return;
              save(() => createStrandAction(adding)).then((r) => {
                setAdding(null);
                if (r.id) go({ part: r.id, tab: "steps" });
              }).catch(() => {});
            }}
          >
            <select value={adding.sphere} onChange={(e) => setAdding({ ...adding, sphere: e.target.value as Sphere })} aria-label="Sphere of the new strand"
              className="h-8 w-full rounded-md border border-white/15 bg-muted/30 px-2 text-sm">
              {SPHERES.map((s) => <option key={s} value={s}>{sphereName(s)}</option>)}
            </select>
            <input autoFocus value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} placeholder="Name" aria-label="Name of the new strand"
              className="h-8 w-full rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
            <select value={adding.kind} onChange={(e) => setAdding({ ...adding, kind: e.target.value as typeof adding.kind })} aria-label="Kind of the new strand"
              className="h-8 w-full rounded-md border border-white/15 bg-muted/30 px-2 text-sm">
              {STRAND_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
            <div className="flex gap-1">
              <button type="submit" disabled={!adding.name.trim()} className="h-7 flex-1 rounded-md bg-primary px-2 text-xs font-semibold text-primary-foreground disabled:opacity-40">Add strand</button>
              <button type="button" onClick={() => setAdding(null)} className="h-7 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted/40">Cancel</button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => setAdding({ sphere: strand?.sphere ?? "DISPLAY", name: "", kind: "STEPS" })} className={cn(ITEM, "text-muted-foreground hover:bg-muted/40 hover:text-foreground")}>
            <span className="inline-flex items-center gap-1"><Plus size={14} /> Strand</span>
          </button>
        )}
        <div className="border-t border-white/10 pt-2">
          {listItem("objects", "Objects", <span className="text-xs tabular-nums text-muted-foreground">{catalog.objects.length || ""}</span>)}
          {listItem("object-scale", "Object scale")}
          {listItem("contacts", "Places & actions", <span className="text-xs tabular-nums text-muted-foreground">{catalog.contacts.actions.length || ""}</span>)}
          {/* the templates with their photos and favourites — its own page (2026-12-16) */}
          <Link href="/settings/catalogs/intensity/templates" className={cn(ITEM, "text-muted-foreground hover:bg-muted/40 hover:text-foreground")} data-testid="templates-overview-link">
            <span className="truncate">Templates</span>
            <Images size={14} aria-hidden="true" />
          </Link>
          {listItem("fillings", "Fillings")}
          {listItem("boundaries", "Boundaries")}
          {shared.map((s) => <div key={s.id}>{listItem(s.id, s.label)}</div>)}
        </div>
      </nav>

      <section className={cn("min-w-0 flex-1", !detailOpen && "hidden md:block")} aria-label="Catalogue part">
        <button type="button" onClick={() => go({ part: null })} className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground md:hidden">
          <ArrowLeft size={14} /> All parts
        </button>
        {strand ? (
          <div className="space-y-3">
            <header className="flex flex-wrap items-center gap-2">
              <SpheresTextInput value={strand.name} label="Strand name" onCommit={(v) => save(() => updateStrandAction(strand.id, { name: v ?? "" }))} className="max-w-xs text-lg font-semibold" />
              <span className="text-xs text-muted-foreground">{sphereName(strand.sphere)} · {STRAND_KINDS.find((k) => k.id === strand.kind)?.label}{usage[strand.id] ? ` · ${usage[strand.id]} acts` : ""}</span>
              <span className="ml-auto flex items-center">
                {(() => {
                  const sib = catalog.strands.filter((s) => s.sphere === strand.sphere);
                  const i = sib.findIndex((s) => s.id === strand.id);
                  return (
                    <>
                      <button type="button" className={ICON_BTN} disabled={i === 0} aria-label="Move strand up" title="Move up in its sphere" onClick={() => run(() => moveStrandAction(strand.id, -1))}><ArrowUp size={15} /></button>
                      <button type="button" className={ICON_BTN} disabled={i === sib.length - 1} aria-label="Move strand down" title="Move down in its sphere" onClick={() => run(() => moveStrandAction(strand.id, 1))}><ArrowDown size={15} /></button>
                    </>
                  );
                })()}
                <button
                  type="button"
                  className={ICON_BTN}
                  disabled={!!usage[strand.id]}
                  aria-label="Delete strand"
                  title={usage[strand.id] ? `${usage[strand.id]} acts use it — it cannot be deleted` : "Delete the strand with its steps, modifiers and presets"}
                  onClick={() => {
                    if (!confirm(`Delete the strand “${strand.name}” with its steps, modifiers and presets?`)) return;
                    save(() => deleteStrandAction(strand.id)).then(() => go({ part: null })).catch(() => {});
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </span>
            </header>
            <div role="tablist" aria-label="Strand" className="flex gap-1 overflow-x-auto border-b border-white/10">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => go({ tab: t.id })}
                  className={cn(
                    "-mb-px border-b-2 px-3 py-1.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    tab === t.id ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div role="tabpanel">
              {tab === "steps" && <SpheresStepsTab strand={strand} boundaries={catalog.boundaries} max={max} />}
              {tab === "roles" && <SpheresRolesTab strand={strand} used={usage[strand.id] ?? 0} />}
              {tab === "modifiers" && <SpheresModifiersTab strand={strand} sites={catalog.contacts.sites} />}
              {tab === "presets" && <SpheresPresetsTab catalog={catalog} strand={strand} max={max} />}
              {tab === "matrix" && <SpheresMatrixTab strand={strand} />}
            </div>
          </div>
        ) : part === "objects" ? (
          <Part title="Objects"><SpheresObjectsPanel catalog={catalog} /></Part>
        ) : part === "object-scale" ? (
          <Part title="Object scale"><SpheresObjectScalePanel key={JSON.stringify(catalog.objectScale)} scale={catalog.objectScale} /></Part>
        ) : part === "contacts" ? (
          <Part title="Places & actions"><SpheresContactsPanel contacts={catalog.contacts} strands={catalog.strands} /></Part>
        ) : part === "fillings" ? (
          <Part title="Fillings"><SpheresFillingsPanel fillings={catalog.fillings} /></Part>
        ) : part === "boundaries" ? (
          <Part title="Boundaries"><SpheresBoundariesPanel boundaries={catalog.boundaries} /></Part>
        ) : sharedPart ? (
          <Part title={sharedPart.label}>{sharedPart.node}</Part>
        ) : (
          <p className="text-sm text-muted-foreground">Choose a part on the left.</p>
        )}
      </section>
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </div>
  );
}
