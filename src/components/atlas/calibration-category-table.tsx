"use client";

import { useOpenPhoto } from "@/components/atlas/calibration-photo-viewer";
import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { mergeAdopt, type PlacementState } from "@/lib/scale-categories";
import { cn } from "@/lib/utils";

export type CategoryRow = { id: string; name: string; boundaryId: string | null; description: string | null };

export type CalibrationCategoryTableProps = {
  categories: CategoryRow[];
  state: PlacementState;
  boundaries: { id: string; label: string }[];
  thumbOf: (profileId: string) => string | null;
  busy: boolean;
  onCreate: (name: string, boundaryId: string | null) => Promise<string | null>;
  onUpdate: (id: string, patch: { name?: string; boundaryId?: string | null; description?: string | null }) => Promise<boolean>;
  onDelete: (id: string) => Promise<void>;
  onMerge: (from: string, to: string) => Promise<void>;
  onCompare: (unitKey: string) => void;
};

const f1 = (v: number) => v.toFixed(1);
const INPUT = "bg-card rounded-md border border-border px-1.5 py-1 text-sm focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none";
const BTN = "rounded-md border border-border px-2 py-0.5 text-xs transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40";

// Managing the categories (2026-12-22): every category, empty ones too — its reference photo, name and description
// (edited in place: Enter saves, Esc cancels), boundary, photos and value; Compare, Merge into … (the target keeps its
// value; an unplaced target takes the source's), Delete (only when empty). Search and + New on top.
export function CalibrationCategoryTable({ categories, state, boundaries, thumbOf, busy, onCreate, onUpdate, onDelete, onMerge, onCompare }: CalibrationCategoryTableProps) {
  const openPhoto = useOpenPhoto();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<{ id: string; field: "name" | "description"; text: string } | null>(null);
  const [adding, setAdding] = useState<{ name: string; boundaryId: string } | null>(null);
  const [merge, setMerge] = useState<{ from: string; to: string } | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categories
      .filter((c) => !q || c.name.toLowerCase().includes(q) || (c.description ?? "").toLowerCase().includes(q))
      .map((c) => ({ c, unit: state.units.get(c.id) ?? null }))
      .sort((a, b) => (a.unit?.value ?? Infinity) - (b.unit?.value ?? Infinity) || a.c.name.localeCompare(b.c.name));
  }, [categories, state, query]);
  const nameOf = (id: string) => categories.find((c) => c.id === id)?.name ?? "?";

  const save = async () => {
    if (!editing) return;
    const c = categories.find((x) => x.id === editing.id);
    const before = editing.field === "name" ? c?.name : c?.description ?? "";
    if (editing.text.trim() === (before ?? "").trim()) { setEditing(null); return; }
    if (await onUpdate(editing.id, editing.field === "name" ? { name: editing.text } : { description: editing.text })) setEditing(null);
  };
  const create = async () => {
    if (!adding?.name.trim()) return;
    if (await onCreate(adding.name, adding.boundaryId || null)) setAdding(null);
  };

  const mergePreview = () => {
    if (!merge) return null;
    const src = state.units.get(merge.from);
    const dst = state.units.get(merge.to);
    const n = src?.members.length ?? 0;
    const adopt = merge.to ? mergeAdopt(state, merge.from, merge.to) : null;
    const value = dst?.value ?? adopt?.value ?? null;
    return (
      <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-sm" data-testid="calibration-category-merge-preview">
        <li>{n} photo{n === 1 ? "" : "s"} of “{nameOf(merge.from)}” join{n === 1 ? "s" : ""} “{nameOf(merge.to)}” — then {(dst?.members.length ?? 0) + n} photos.</li>
        <li>{value == null ? "The category stays unplaced." : dst?.value != null
          ? <>“{nameOf(merge.to)}” keeps its value {f1(dst.value)} and its ★ reference photo{src?.value != null && <>; {f1(src.value)} stays as history</>}.</>
          : <>“{nameOf(merge.to)}” takes the value {f1(value)} and the ★ reference photo of “{nameOf(merge.from)}”.</>}</li>
        <li>“{nameOf(merge.from)}” is deleted.</li>
      </ul>
    );
  };

  return (
    <div className="space-y-2" data-testid="calibration-categories">
      <div className="flex flex-wrap items-center gap-2">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or description" aria-label="Search the categories" className={cn(INPUT, "min-w-0 flex-1 sm:max-w-xs")} data-testid="calibration-categories-search" />
        <button type="button" onClick={() => setAdding({ name: "", boundaryId: "" })} disabled={adding != null} className={cn(BTN, "py-1")} data-testid="calibration-categories-new">+ New category</button>
      </div>

      {adding && (
        <form className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-400/40 p-2" onSubmit={(e) => { e.preventDefault(); void create(); }} data-testid="calibration-categories-new-form">
          <input autoFocus value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} onKeyDown={(e) => { if (e.key === "Escape") setAdding(null); }}
            placeholder="Name" aria-label="Name of the new category" maxLength={80} className={cn(INPUT, "min-w-0 flex-1")} data-testid="calibration-categories-new-name" />
          <select value={adding.boundaryId} onChange={(e) => setAdding({ ...adding, boundaryId: e.target.value })} aria-label="Boundary it exemplifies" className={cn(INPUT, "text-xs")}>
            <option value="">no boundary</option>
            {boundaries.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
          </select>
          <button type="submit" disabled={busy || !adding.name.trim()} className={cn(BTN, "bg-rose-500/80 py-1 text-white hover:bg-rose-500")}>Create</button>
          <button type="button" onClick={() => setAdding(null)} className={cn(BTN, "py-1")}>Cancel</button>
        </form>
      )}

      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm" data-testid="calibration-categories-empty">{categories.length ? "No category matches." : "No categories yet — create one here or on a photo's card."}</p>
      ) : (
        <ul className="space-y-1.5">
          {rows.map(({ c, unit }) => {
            const n = unit?.members.length ?? 0;
            const shown = unit?.referenceId ?? unit?.members[0] ?? null;
            const thumb = shown ? thumbOf(shown) : null;
            const editName = editing?.id === c.id && editing.field === "name";
            const editDesc = editing?.id === c.id && editing.field === "description";
            return (
              <li key={c.id} className="bg-card/50 grid grid-cols-[3rem_minmax(0,1fr)] gap-2 rounded-xl border border-border p-2" data-testid="calibration-category-row" data-category={c.id}>
                <span className={cn("bg-muted/50 block h-12 w-12 overflow-hidden rounded-md", thumb && "cursor-zoom-in")} onDoubleClick={() => { if (shown && thumb) openPhoto(shown, { ids: rows.flatMap((r) => { const id = r.unit?.referenceId ?? r.unit?.members[0]; return id ? [id] : []; }), label: "categories" }); }} title={thumb ? "Double-click to view full screen" : undefined}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- local media thumbnails */}
                  {thumb && <img src={thumb} alt="" className="h-full w-full object-cover" loading="lazy" />}
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {editName ? (
                      <input autoFocus value={editing.text} maxLength={80} aria-label="Name"
                        onChange={(e) => setEditing({ ...editing, text: e.target.value })} onBlur={() => void save()}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void save(); } else if (e.key === "Escape") setEditing(null); }}
                        className={cn(INPUT, "min-w-0 flex-1 font-medium")} data-testid="calibration-category-name-input" />
                    ) : (
                      <button type="button" onClick={() => setEditing({ id: c.id, field: "name", text: c.name })} title="Rename" className="min-w-0 truncate text-left text-sm font-medium hover:underline" data-testid="calibration-category-name">{c.name}</button>
                    )}
                    <span className="text-muted-foreground flex items-center gap-2 text-xs tabular-nums">
                      <span data-testid="calibration-category-count">{n} photo{n === 1 ? "" : "s"}</span>
                      <span className="text-foreground text-sm font-medium" data-testid="calibration-category-value">
                        {unit?.value != null ? f1(unit.value) : unit?.stale ? <span className="text-amber-600 dark:text-amber-300" title="To place again">({f1(unit.stale.value)})</span> : "—"}
                      </span>
                    </span>
                  </div>
                  {editDesc ? (
                    <textarea autoFocus value={editing.text} rows={2} maxLength={1000} aria-label="Description — what defines this category"
                      onChange={(e) => setEditing({ ...editing, text: e.target.value })} onBlur={() => void save()}
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void save(); } else if (e.key === "Escape") setEditing(null); }}
                      className={cn(INPUT, "w-full text-xs")} data-testid="calibration-category-description-input" />
                  ) : (
                    <button type="button" onClick={() => setEditing({ id: c.id, field: "description", text: c.description ?? "" })} data-testid="calibration-category-description"
                      className={cn("block w-full text-left text-xs hover:underline", c.description ? "text-foreground/80" : "text-muted-foreground italic")}>
                      {c.description || "+ describe what defines it"}
                    </button>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <select value={c.boundaryId ?? ""} onChange={(e) => void onUpdate(c.id, { boundaryId: e.target.value || null })} aria-label={`Boundary ${c.name} exemplifies`} className={cn(INPUT, "max-w-[10rem] py-0.5 text-xs")}>
                      <option value="">no boundary</option>
                      {boundaries.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
                    </select>
                    {n > 0 && <button type="button" onClick={() => onCompare(c.id)} className={BTN} data-testid="calibration-category-compare">Compare</button>}
                    <button type="button" onClick={() => setMerge({ from: c.id, to: "" })} disabled={busy || categories.length < 2} className={BTN} data-testid="calibration-category-merge">Merge into …</button>
                    <button type="button" onClick={() => void onDelete(c.id)} disabled={busy || n > 0} data-testid="calibration-category-delete"
                      title={n > 0 ? "Only an empty category can be deleted — move its photos or merge it first" : "Delete this category"}
                      className={cn(BTN, "text-red-600 dark:text-red-300")}>Delete</button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={merge != null} onOpenChange={(o) => { if (!o) setMerge(null); }}>
        <DialogContent data-testid="calibration-category-merge-dialog">
          <DialogTitle>Merge “{merge ? nameOf(merge.from) : ""}” into …</DialogTitle>
          <DialogDescription className="sr-only">Choose the category its photos join.</DialogDescription>
          <select value={merge?.to ?? ""} onChange={(e) => merge && setMerge({ ...merge, to: e.target.value })} aria-label="Target category" className={INPUT} data-testid="calibration-category-merge-target">
            <option value="">choose the target …</option>
            {categories.filter((c) => c.id !== merge?.from).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {merge?.to && mergePreview()}
          <DialogFooter>
            <button type="button" onClick={() => setMerge(null)} className={cn(BTN, "py-1")}>Cancel</button>
            <button type="button" disabled={busy || !merge?.to} onClick={async () => { if (merge?.to) { await onMerge(merge.from, merge.to); setMerge(null); } }}
              className={cn(BTN, "bg-rose-500/80 py-1 text-white hover:bg-rose-500")} data-testid="calibration-category-merge-confirm">Merge</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
