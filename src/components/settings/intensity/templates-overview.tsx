"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Pencil, Star } from "lucide-react";
import type { TemplateGalleryRow, TemplatePhoto } from "@/lib/services/description-template-service";
import { toggleTemplateFavoriteAction } from "@/lib/actions/description-editor-actions";
import { cn } from "@/lib/utils";

export type TemplatesOverviewProps = { rows: TemplateGalleryRow[] };

const fmt = (v: number | null) => (v == null ? "—" : Number.isInteger(v) ? String(v) : v.toFixed(1));

// The templates overview (decided 2026-12-16): every template with its favourites (good examples, at most three) and
// the photos it is linked to — blocks inserted from it or saved as it. A star marks or unmarks a favourite; the pencil
// opens the template mode. References stays the table of numbers for calibrating.
export function TemplatesOverview({ rows: initial }: TemplatesOverviewProps) {
  const [rows, setRows] = useState(initial);
  const [q, setQ] = useState("");
  const [strand, setStrand] = useState("");
  const [noPhoto, setNoPhoto] = useState(false);
  const strands = useMemo(() => [...new Set(initial.map((r) => r.strand).filter((s): s is string => !!s))].sort(), [initial]);
  const shown = rows.filter((r) => (!q || r.name.toLowerCase().includes(q.toLowerCase())) && (!strand || r.strand === strand) && (!noPhoto || r.total === 0));

  const toggle = async (row: TemplateGalleryRow, p: TemplatePhoto) => {
    const r = await toggleTemplateFavoriteAction(row.id, p.mediaItemId);
    if (!r.success) { toast.error(r.error); return; }
    setRows((all) => all.map((x) => {
      if (x.id !== row.id) return x;
      const mark = (ph: TemplatePhoto) => (ph.mediaItemId === p.mediaItemId ? { ...ph, favorite: r.data.favorite } : ph);
      const favorites = r.data.favorite ? [...x.favorites, { ...p, favorite: true }] : x.favorites.filter((f) => f.mediaItemId !== p.mediaItemId);
      return { ...x, favorites, linked: x.linked.map(mark) };
    }));
  };

  const thumb = (row: TemplateGalleryRow, p: TemplatePhoto, big: boolean) => (
    <span key={p.mediaItemId} className="relative shrink-0">
      {/* eslint-disable-next-line @next/next/no-img-element -- MinIO thumbnails, like the gallery's */}
      <img src={p.url} alt={p.fileName} title={p.fileName} className={cn("rounded object-cover", big ? "h-24 w-24" : "h-14 w-14")} />
      <button type="button" onClick={() => toggle(row, p)} aria-pressed={p.favorite}
        aria-label={p.favorite ? `Take ${p.fileName} off the favourites of ${row.name}` : `Mark ${p.fileName} as a favourite of ${row.name}`}
        title={p.favorite ? "Favourite — click: take off" : "Mark as a favourite (at most three)"}
        className={cn("absolute right-0.5 top-0.5 rounded bg-black/55 p-0.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          p.favorite ? "text-amber-300" : "text-white/60 hover:text-white")}>
        <Star size={12} fill={p.favorite ? "currentColor" : "none"} />
      </button>
    </span>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search templates" aria-label="Search templates"
          className="h-8 w-56 rounded-md border border-muted-foreground/30 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring" />
        <select value={strand} onChange={(e) => setStrand(e.target.value)} aria-label="Strand"
          className="h-8 rounded-md border border-muted-foreground/30 bg-muted/30 px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring">
          <option value="">every strand</option>
          {strands.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <label className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <input type="checkbox" checked={noPhoto} onChange={(e) => setNoPhoto(e.target.checked)} /> without a photo
        </label>
        <span className="ml-auto text-xs text-muted-foreground">{shown.length} of {rows.length}</span>
      </div>
      <ul className="space-y-2">
        {shown.map((r) => {
          const rest = r.linked.filter((p) => !p.favorite);
          return (
            <li key={r.id} className="glass space-y-2 rounded-xl p-3" data-testid={`template-row-${r.name}`}>
              <div className="flex flex-wrap items-baseline gap-2">
                <h2 className="text-sm font-semibold">{r.name}</h2>
                <span className="text-xs text-muted-foreground">{r.strand ?? "—"}</span>
                <span className="text-xs tabular-nums text-muted-foreground" title="now / target">{fmt(r.now)} / {fmt(r.target)}</span>
                <Link href={`/settings/catalogs/intensity/templates/${r.id}`} className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" aria-label={`Edit ${r.name}`}>
                  <Pencil size={12} aria-hidden="true" /> edit
                </Link>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex gap-1.5" aria-label="Favourites">
                  {r.favorites.length ? r.favorites.map((p) => thumb(r, p, true)) : <span className="text-xs italic text-muted-foreground">no favourite yet</span>}
                </div>
                <div className="flex min-w-0 flex-wrap gap-1" aria-label="Linked photos">
                  {rest.map((p) => thumb(r, p, false))}
                  {r.total > r.favorites.length + rest.length && <span className="self-end text-xs text-muted-foreground">+{r.total - r.favorites.length - rest.length}</span>}
                  {r.total === 0 && <span className="text-xs italic text-muted-foreground">no photo linked — insert it on a photo, or save a block as it</span>}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
