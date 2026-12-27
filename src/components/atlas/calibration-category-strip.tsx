"use client";

import { useMemo, useState } from "react";
import { useOpenPhoto } from "@/components/atlas/calibration-photo-viewer";
import { useStoredValue } from "@/lib/hooks/use-stored-value";
import { cn } from "@/lib/utils";

export type ExampleValue = { categoryId: string | null; note: string | null; details: number | null };

/** a category as a tile: its reference photo, value, photos and how well this photo's levels fit it */
export type StripCategory = {
  id: string;
  name: string;
  boundaryId: string | null;
  description: string | null;
  thumb: string | null;
  referenceId: string | null;
  value: number | null;
  count: number;
  /** null = no other photo in it to compare with */
  fit: { distance: number; differs: string[] } | null;
};

export type CalibrationCategoryStripProps = {
  value: ExampleValue;
  categories: StripCategory[];
  /** the boundaries a new category may exemplify (live boundary id, its label in this version) */
  boundaries: { id: string; label: string }[];
  onChange: (patch: Partial<ExampleValue>) => void;
  onCreate: (name: string, boundaryId: string | null) => Promise<string | null>;
};

type Sort = "similar" | "value";
const SORT_KEY = "pulseboard.calibration.categorySort";

// The card's category (2026-12-23 — after the axes: the user describes the photo first, then sorts it in): every
// category as a tile with its reference photo ★, name, value, photos and the axes on which this photo lies outside the
// category's range ("= all" fits every axis). Sorted by that fit, the nearest first (or by value, remembered per
// browser); typing filters by name and offers "+ Create" with the boundary it exemplifies. A click puts the photo in
// (again: nothing changes), × takes it out, a double-click shows the reference photo full screen. The note below.
// A photo that already has a category is not moved by a single click (2026-12-27, after misclicks): the tile asks
// "Move here?" (Move = Enter · Cancel = Esc); every change is undoable on the card.
export function CalibrationCategoryStrip({ value, categories, boundaries, onChange, onCreate }: CalibrationCategoryStripProps) {
  const openPhoto = useOpenPhoto();
  const [sortStored, setSort] = useStoredValue<Sort>(SORT_KEY, "similar");
  const sort: Sort = sortStored === "value" ? "value" : "similar";
  const [query, setQuery] = useState("");
  const [link, setLink] = useState("");
  const [note, setNote] = useState(value.note ?? "");
  const [ask, setAsk] = useState<string | null>(null);
  const current = categories.find((c) => c.id === value.categoryId) ?? null;
  const boundaryOf = (id: string | null) => boundaries.find((b) => b.id === id)?.label;

  const q = query.trim().toLowerCase();
  const exact = categories.some((c) => c.name.toLowerCase() === q);
  const shown = useMemo(() => {
    const xs = categories.filter((c) => !q || c.name.toLowerCase().includes(q));
    const byValue = (a: StripCategory, b: StripCategory) => (a.value ?? Infinity) - (b.value ?? Infinity) || a.name.localeCompare(b.name);
    return xs.sort(sort === "value" ? byValue : (a, b) => (a.fit?.distance ?? Infinity) - (b.fit?.distance ?? Infinity) || byValue(a, b));
  }, [categories, q, sort]);
  // a photo in a category asks before it moves; one without goes in at once
  const choose = (id: string) => {
    if (id === value.categoryId) { setAsk(null); return; }
    if (value.categoryId) { setAsk(id); return; }
    onChange({ categoryId: id });
  };
  const confirmMove = () => { if (ask) onChange({ categoryId: ask }); setAsk(null); };
  const refRow = { ids: shown.flatMap((c) => (c.referenceId ? [c.referenceId] : [])), label: "categories" };

  const create = async () => {
    const name = query.trim().replace(/\s+/g, " ");
    if (!name) return;
    const id = await onCreate(name, link || null);
    if (id) { onChange({ categoryId: id }); setQuery(""); setLink(""); }
  };
  const fitText = (c: StripCategory) => (!c.fit ? "no photo yet" : c.fit.differs.length ? `≠ ${c.fit.differs.slice(0, 3).join(" ")}${c.fit.differs.length > 3 ? ` +${c.fit.differs.length - 3}` : ""}` : "= all");

  return (
    <section aria-label="The category of this photo" className="space-y-2 rounded-xl border border-white/15 p-2.5" data-testid="calibration-category-strip">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-medium">Category <span className="text-muted-foreground font-normal">— a perfect example for …</span></h3>
        {current && (
          <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-2 py-0.5 text-xs" data-testid="calibration-category-current">
            {current.name}{boundaryOf(current.boundaryId) && <span className="text-muted-foreground"> · {boundaryOf(current.boundaryId)}</span>}
            <button type="button" onClick={() => onChange({ categoryId: null })} aria-label="Remove the category" data-testid="calibration-category-clear"
              className="text-muted-foreground hover:text-foreground ml-0.5 rounded px-0.5 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">×</button>
          </span>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter or name a new one" aria-label="Filter the categories or name a new one"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (shown.length === 1 && q) { choose(shown[0]!.id); setQuery(""); }
                else if (q && !exact) void create();
              } else if (e.key === "Escape") setQuery("");
            }}
            data-testid="calibration-category"
            className="bg-card w-48 rounded-md border border-white/20 px-2 py-1 text-xs focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none" />
          <div role="radiogroup" aria-label="Sort the categories" className="inline-flex rounded-lg border border-white/15 p-0.5 text-xs">
            {(["similar", "value"] as const).map((s) => (
              <button key={s} type="button" role="radio" aria-checked={sort === s} onClick={() => setSort(s)} data-testid={`calibration-category-sort-${s}`}
                className={cn("rounded-md px-2 py-0.5 transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none", sort === s ? "bg-white/15 text-foreground" : "text-muted-foreground hover:bg-white/10 hover:text-foreground")}>
                {s === "similar" ? "similar" : "by value"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* the viewer browses the reference photos of the categories in the order shown */}
      <ul role="radiogroup" aria-label="Categories" className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2">
        {shown.map((c) => {
          const on = c.id === value.categoryId;
          return (
            <li key={c.id} className="relative">
              <button type="button" role="radio" aria-checked={on} onClick={() => choose(c.id)} onDoubleClick={() => c.referenceId && openPhoto(c.referenceId, refRow)}
                title={[c.name, c.description, boundaryOf(c.boundaryId) && `exemplifies ${boundaryOf(c.boundaryId)}`, c.fit?.differs.length ? `this photo lies outside on ${c.fit.differs.join(", ")}` : null].filter(Boolean).join("\n")}
                data-testid="calibration-category-option" data-category={c.id} data-distance={c.fit?.distance ?? ""}
                className={cn("flex w-full flex-col overflow-hidden rounded-lg border text-left transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none",
                  on ? "border-rose-400 ring-2 ring-rose-400/70" : "border-white/15 hover:border-white/40")}>
                <span className="bg-muted/50 relative block aspect-square w-full">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local media thumbnails */}
                  {c.thumb ? <img src={c.thumb} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="text-muted-foreground flex h-full items-center justify-center text-[10px]">no photo</span>}
                  {c.referenceId && <span aria-hidden="true" className="absolute top-0.5 left-0.5 rounded bg-black/70 px-0.5 text-[10px] leading-none text-amber-300">★</span>}
                </span>
                <span className="space-y-0.5 px-1.5 py-1 text-[11px] leading-tight">
                  <span className="line-clamp-2 block font-medium">{c.name}</span>
                  <span className="text-muted-foreground block tabular-nums">{c.value != null ? c.value.toFixed(1) : "—"} · {c.count} ph{boundaryOf(c.boundaryId) ? ` · ${boundaryOf(c.boundaryId)}` : ""}</span>
                  <span className={cn("block truncate", c.fit && !c.fit.differs.length ? "text-emerald-600 dark:text-emerald-300" : "text-muted-foreground")} data-testid="calibration-category-fit">{fitText(c)}</span>
                </span>
              </button>
              {ask === c.id && current && (
                <div role="alertdialog" aria-label={`Move this photo to ${c.name}?`} data-testid="calibration-category-ask"
                  onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setAsk(null); } }}
                  className="bg-card/95 absolute inset-0 flex flex-col justify-center gap-1.5 rounded-lg border-2 border-rose-400 p-1.5 text-[11px] leading-tight backdrop-blur-sm">
                  <span className="line-clamp-3 font-medium">Move to “{c.name}”?</span>
                  <span className="text-muted-foreground line-clamp-2">from “{current.name}”</span>
                  <span className="flex gap-1">
                    <button type="button" autoFocus onClick={confirmMove} data-testid="calibration-category-ask-move"
                      className="flex-1 rounded-md bg-rose-500/80 px-1 py-0.5 text-white transition-colors hover:bg-rose-500 focus-visible:ring-2 focus-visible:ring-rose-300 focus-visible:outline-none">Move</button>
                    <button type="button" onClick={() => setAsk(null)} data-testid="calibration-category-ask-cancel"
                      className="flex-1 rounded-md border border-white/20 px-1 py-0.5 transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">Cancel</button>
                  </span>
                </div>
              )}
            </li>
          );
        })}
        {q && !exact && (
          <li className="flex flex-col gap-1.5 rounded-lg border border-dashed border-rose-400/50 p-1.5 text-xs">
            <button type="button" onClick={() => void create()} data-testid="calibration-category-create"
              className="rounded-md px-1 py-1 text-left text-rose-600 dark:text-rose-300 transition-colors hover:bg-rose-500/10 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
              + Create “{query.trim()}”
            </button>
            <select value={link} onChange={(e) => setLink(e.target.value)} aria-label="The boundary the new category exemplifies" data-testid="calibration-category-boundary"
              className="bg-card w-full rounded-md border border-white/20 px-1 py-0.5 text-[11px] focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
              <option value="">no boundary</option>
              {boundaries.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
            </select>
          </li>
        )}
      </ul>
      {!shown.length && !q && <p className="text-muted-foreground text-xs">No categories yet — type a name to create the first.</p>}

      <label className="block">
        <span className="text-muted-foreground mb-1 block text-xs">Note</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why it is a good example"
          onBlur={() => { if ((value.note ?? "") !== note.trim()) onChange({ note: note.trim() || null }); }}
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          data-testid="calibration-note"
          className="bg-card w-full rounded-md border border-white/20 px-2 py-1 text-sm focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none" />
      </label>
    </section>
  );
}
