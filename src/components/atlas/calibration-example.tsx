"use client";

import { useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { DETAILS } from "@/lib/scale-coverage";

export type ExampleValue = { categoryId: string | null; note: string | null; details: number | null };

export type CalibrationExampleProps = {
  value: ExampleValue;
  categories: { id: string; name: string; boundaryId: string | null }[];
  /** the boundaries a new category may exemplify (live boundary id, its label in this version) */
  boundaries: { id: string; label: string }[];
  onChange: (patch: Partial<ExampleValue>) => void;
  onCreate: (name: string, boundaryId: string | null) => Promise<string | null>;
};

// A placed photo as an example (2026-12-21): its category — one per photo, found by typing or created on the spot with
// the boundary it exemplifies (optional) —, a note, and its Details (closeness of the lens: not an axis, the fit
// normalises it). Keyed by the photo by its parent, so a new photo starts from its own state.
export function CalibrationExample({ value, categories, boundaries, onChange, onCreate }: CalibrationExampleProps) {
  const listId = useId();
  const current = categories.find((c) => c.id === value.categoryId) ?? null;
  const [query, setQuery] = useState(current?.name ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [link, setLink] = useState("");
  const [note, setNote] = useState(value.note ?? "");
  const wrap = useRef<HTMLDivElement>(null);


  const q = query.trim().toLowerCase();
  const matches = useMemo(() => categories.filter((c) => !q || c.name.toLowerCase().includes(q)).slice(0, 8), [categories, q]);
  const exact = categories.some((c) => c.name.toLowerCase() === q);
  const options: { id: string | null; label: string }[] = [...matches.map((c) => ({ id: c.id, label: c.name })), ...(q && !exact ? [{ id: null, label: `+ Create “${query.trim()}”` }] : [])];
  const boundaryOf = (id: string | null) => boundaries.find((b) => b.id === id)?.label;

  const choose = async (o: { id: string | null; label: string }) => {
    setOpen(false);
    if (o.id) { onChange({ categoryId: o.id }); setQuery(o.label); return; }
    const id = await onCreate(query.trim(), link || null);
    if (id) { onChange({ categoryId: id }); setQuery(query.trim()); setLink(""); }
  };

  return (
    <section aria-label="This photo as an example" className="space-y-2 rounded-xl border border-white/15 p-2.5" data-testid="calibration-example">
      <div ref={wrap} className="relative" onBlur={(e) => { if (!wrap.current?.contains(e.relatedTarget as Node | null)) { setOpen(false); setQuery(current?.name ?? ""); } }}>
        <label className="text-muted-foreground mb-1 block text-xs" htmlFor={`${listId}-input`}>Category — a perfect example for …</label>
        <div className="flex gap-1.5">
          <input
            id={`${listId}-input`}
            role="combobox"
            aria-expanded={open}
            aria-controls={`${listId}-list`}
            aria-autocomplete="list"
            value={query}
            placeholder="Type to find or create"
            onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, options.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
              else if (e.key === "Enter" && open && options[active]) { e.preventDefault(); void choose(options[active]!); }
              else if (e.key === "Escape") { setOpen(false); setQuery(current?.name ?? ""); }
            }}
            data-testid="calibration-category"
            className="bg-card min-w-0 flex-1 rounded-md border border-white/20 px-2 py-1 text-sm focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none"
          />
          {current && (
            <button type="button" onClick={() => { onChange({ categoryId: null }); setQuery(""); }} aria-label="Remove the category" data-testid="calibration-category-clear"
              className="text-muted-foreground hover:text-foreground rounded-md border border-white/15 px-2 text-xs transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">×</button>
          )}
        </div>
        {current && boundaryOf(current.boundaryId) && <p className="text-muted-foreground mt-1 text-xs">Exemplifies <span className="text-foreground">{boundaryOf(current.boundaryId)}</span></p>}
        {open && options.length > 0 && (
          <ul id={`${listId}-list`} role="listbox" className="bg-card absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-white/20 shadow-xl">
            {options.map((o, i) => (
              <li key={o.id ?? "new"} role="option" aria-selected={i === active}>
                <button type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => void choose(o)} onMouseEnter={() => setActive(i)}
                  data-testid={o.id ? "calibration-category-option" : "calibration-category-create"}
                  className={cn("flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-sm", i === active && "bg-white/10", !o.id && "text-rose-300")}>
                  <span className="truncate">{o.label}</span>
                  {o.id && boundaryOf(categories.find((c) => c.id === o.id)?.boundaryId ?? null) && <span className="text-muted-foreground shrink-0 text-xs">{boundaryOf(categories.find((c) => c.id === o.id)!.boundaryId)}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        {open && q && !exact && (
          <label className="text-muted-foreground mt-1.5 flex items-center justify-between gap-2 text-xs">
            <span>New category exemplifies</span>
            <select value={link} onChange={(e) => setLink(e.target.value)} onMouseDown={(e) => e.stopPropagation()} data-testid="calibration-category-boundary"
              className="bg-card max-w-[11rem] rounded-md border border-white/20 px-1.5 py-1 text-xs focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
              <option value="">no boundary</option>
              {boundaries.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
            </select>
          </label>
        )}
      </div>
      <label className="block">
        <span className="text-muted-foreground mb-1 block text-xs">Note</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why it is a good example"
          onBlur={() => { if ((value.note ?? "") !== note.trim()) onChange({ note: note.trim() || null }); }}
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          data-testid="calibration-note"
          className="bg-card w-full rounded-md border border-white/20 px-2 py-1 text-sm focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none" />
      </label>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground" title="The closeness of the lens — not an axis; the fit normalises it">Details</span>
        <div role="radiogroup" aria-label="Details" className="inline-flex rounded-lg border border-white/15 p-0.5">
          {DETAILS.map((d, i) => (
            <button key={d} type="button" role="radio" aria-checked={value.details === i}
              onClick={() => onChange({ details: value.details === i ? null : i })}
              data-testid={`calibration-details-${d}`}
              className={cn("rounded-md px-1.5 py-0.5 text-[11px] tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none",
                value.details === i ? "bg-white/15 text-foreground" : "text-muted-foreground hover:bg-white/10 hover:text-foreground")}>
              {d}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
