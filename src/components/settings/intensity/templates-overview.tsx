"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeftRight, ChevronDown, ChevronRight, Plus, X } from "lucide-react";
import type { TemplateGalleryRow } from "@/lib/services/description-template-service";
import { createTemplateAction } from "@/lib/actions/description-editor-actions";
import { cn } from "@/lib/utils";
import { TemplateCard } from "./templates/template-card";
import { compareHref, useTemplateCompare } from "./templates/use-template-compare";
import { useStoredValue } from "@/lib/hooks/use-stored-value";

export type TemplatesOverviewProps = { rows: TemplateGalleryRow[]; max: number; strands: { id: string; name: string }[] };

type Filter = "all" | "photo" | "nophoto" | "drift" | "fav";
type Sort = "value" | "name" | "used" | "recent";
type Size = "S" | "M" | "L";

const FILTERS: [Filter, string][] = [["all", "all"], ["photo", "with photo"], ["nophoto", "no photo"], ["drift", "drift"], ["fav", "★"]];
const SORTS: [Sort, string][] = [["value", "value"], ["name", "name"], ["used", "most used"], ["recent", "recent"]];
const GRID: Record<Size, string> = {
  S: "grid-cols-3 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-9",
  M: "grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6",
  L: "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4",
};
const OPEN_KEY = "templates-closed-strands";
const SIZE_KEY = "templates-card-size";

// The templates overview (2026-12-16 — the sets gallery, Lightroom's preset groups, Notion's text cards): a section per
// strand in the catalogue's order, the cards by value so each strand reads as its ladder; search, strand chips, filters,
// sort and card size above. A card opens the template's page; ⇄ picks two to compare.
export function TemplatesOverview({ rows, max, strands }: TemplatesOverviewProps) {
  const router = useRouter();
  const { first, setFirst } = useTemplateCompare();
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("value");
  const [sizeRaw, setSizeRaw] = useStoredValue<string>(SIZE_KEY, "M");
  const size: Size = sizeRaw === "S" || sizeRaw === "L" ? sizeRaw : "M";
  const [closedRaw, setClosedRaw] = useStoredValue<string>(OPEN_KEY, "[]");
  const closed = useMemo(() => { try { return new Set(JSON.parse(closedRaw) as string[]); } catch { return new Set<string>(); } }, [closedRaw]);
  const [creating, setCreating] = useState<{ name: string; strandId: string } | null>(null);

  const setSize = (s: Size) => setSizeRaw(s);
  const toggleSection = (s: string) => { const n = new Set(closed); if (n.has(s)) n.delete(s); else n.add(s); setClosedRaw(JSON.stringify([...n])); };

  const sections = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const shown = rows.filter((r) => {
      if (ql && !r.name.toLowerCase().includes(ql) && !r.lines.some((l) => l.toLowerCase().includes(ql))) return false;
      if (only && r.strand !== only) return false;
      if (filter === "photo") return r.total > 0;
      if (filter === "nophoto") return r.total === 0;
      if (filter === "drift") return r.now != null && r.target != null && Math.abs(r.now - r.target) >= 0.1;
      if (filter === "fav") return r.favorites.length > 0;
      return true;
    });
    const by = (a: TemplateGalleryRow, b: TemplateGalleryRow) =>
      sort === "name" ? a.name.localeCompare(b.name)
        : sort === "used" ? b.total - a.total || a.name.localeCompare(b.name)
          : sort === "recent" ? b.createdAt.localeCompare(a.createdAt)
            : (a.now ?? a.target ?? 99) - (b.now ?? b.target ?? 99) || a.name.localeCompare(b.name);
    const groups = new Map<string, { order: number; rows: TemplateGalleryRow[] }>();
    for (const r of shown) { const k = r.strand ?? "Without a strand"; const g = groups.get(k) ?? { order: r.strandOrder, rows: [] }; g.rows.push(r); groups.set(k, g); }
    return [...groups].sort((a, b) => a[1].order - b[1].order).map(([name, g]) => ({ name, rows: g.rows.sort(by) }));
  }, [rows, q, only, filter, sort]);
  const strandNames = useMemo(() => [...new Map(rows.filter((r) => r.strand).map((r) => [r.strand!, r.strandOrder]))].sort((a, b) => a[1] - b[1]).map(([n]) => n), [rows]);
  const count = sections.reduce((n, s) => n + s.rows.length, 0);

  const compare = (row: TemplateGalleryRow) => {
    if (first?.id === row.id) { setFirst(null); return; }
    if (!first) { setFirst({ id: row.id, name: row.name }); return; }
    const a = first.id;
    setFirst(null);
    router.push(compareHref(a, row.id));
  };
  const create = async () => {
    if (!creating?.name.trim()) return;
    const r = await createTemplateAction(creating.name, creating.strandId || null);
    if (!r.success) { toast.error(r.error); return; }
    router.push(`/settings/catalogs/intensity/templates/${r.data.id}`);
  };

  const pill = (on: boolean) => cn("px-2 py-1 transition-colors duration-150", on ? "bg-primary/20 font-semibold text-foreground" : "text-muted-foreground hover:bg-white/10");
  return (
    <div className="space-y-3 pb-16">
      <div className="sticky top-0 z-10 -mx-1 space-y-2 rounded-xl bg-background/85 px-1 py-2 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search names and sentences" aria-label="Search templates"
            className="h-8 w-60 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
          <div role="group" aria-label="Show" className="flex overflow-hidden rounded-md border border-white/15 text-xs">
            {FILTERS.map(([f, l]) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={pill(filter === f)}>{l}</button>)}
          </div>
          <label className="inline-flex items-center gap-1 text-xs text-muted-foreground">sort
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort" className="h-8 rounded-md border border-white/15 bg-muted/30 px-1.5 text-xs">
              {SORTS.map(([s, l]) => <option key={s} value={s}>{l}</option>)}
            </select>
          </label>
          <div role="group" aria-label="Card size" className="flex overflow-hidden rounded-md border border-white/15 text-xs">
            {(["S", "M", "L"] as const).map((s) => <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)} className={pill(size === s)}>{s}</button>)}
          </div>
          <span className="text-xs tabular-nums text-muted-foreground">{count} of {rows.length}</span>
          {creating ? (
            <form className="ml-auto flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); void create(); }}>
              <input autoFocus value={creating.name} onChange={(e) => setCreating({ ...creating, name: e.target.value })} placeholder="Name" aria-label="Name of the new template"
                className="h-8 w-40 rounded-md border border-white/15 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
              <select value={creating.strandId} onChange={(e) => setCreating({ ...creating, strandId: e.target.value })} aria-label="Strand of the new template"
                className="h-8 rounded-md border border-white/15 bg-muted/30 px-1.5 text-xs">
                <option value="">no strand</option>
                {strands.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <button type="submit" disabled={!creating.name.trim()} className="h-8 rounded-md bg-primary px-2.5 text-xs font-semibold text-primary-foreground disabled:opacity-40">Create</button>
              <button type="button" onClick={() => setCreating(null)} aria-label="Cancel" className="h-8 rounded-md px-1.5 text-muted-foreground hover:bg-white/10"><X size={14} /></button>
            </form>
          ) : (
            <button type="button" onClick={() => setCreating({ name: "", strandId: only ? strands.find((s) => s.name === only)?.id ?? "" : "" })}
              className="ml-auto inline-flex h-8 items-center gap-1 rounded-md border border-white/15 px-2.5 text-xs hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Plus size={14} /> New template
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Strand">
          <button type="button" aria-pressed={!only} onClick={() => setOnly(null)} className={cn("rounded-full border border-white/15 px-2.5 py-0.5 text-xs", !only ? "bg-primary/20 font-semibold" : "text-muted-foreground hover:bg-white/10")}>every strand</button>
          {strandNames.map((s) => (
            <button key={s} type="button" aria-pressed={only === s} onClick={() => setOnly(only === s ? null : s)}
              className={cn("rounded-full border border-white/15 px-2.5 py-0.5 text-xs", only === s ? "bg-primary/20 font-semibold" : "text-muted-foreground hover:bg-white/10")}>{s}</button>
          ))}
        </div>
      </div>

      {!count && <p className="py-10 text-center text-sm text-muted-foreground">No template matches.</p>}
      {sections.map((s) => {
        const open = !closed.has(s.name);
        return (
          <section key={s.name} aria-label={s.name} data-testid={`template-section-${s.name}`}>
            <button type="button" onClick={() => toggleSection(s.name)} aria-expanded={open}
              className="mb-2 flex w-full items-center gap-1.5 rounded-md px-1 py-1 text-left text-sm font-semibold hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {open ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
              {s.name} <span className="font-normal text-muted-foreground">({s.rows.length})</span>
            </button>
            {open && (
              <ul className={cn("grid gap-3", GRID[size])}>
                {s.rows.map((r) => <TemplateCard key={r.id} row={r} max={max} picked={first?.id === r.id} onCompare={compare} />)}
              </ul>
            )}
          </section>
        );
      })}

      {first && (
        <div className="fixed inset-x-0 bottom-4 z-30 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-2 rounded-full border border-sky-400/40 bg-zinc-900/95 px-4 py-2 text-sm shadow-xl" role="status" data-testid="template-compare-bar">
          <ArrowLeftRight size={15} className="text-sky-300" aria-hidden="true" />
          <span className="truncate"><strong>{first.name}</strong> ⇄ pick a second template</span>
          <button type="button" onClick={() => setFirst(null)} aria-label="Cancel the comparison" className="rounded-full p-0.5 text-muted-foreground hover:bg-white/10 hover:text-foreground"><X size={14} /></button>
        </div>
      )}
    </div>
  );
}
