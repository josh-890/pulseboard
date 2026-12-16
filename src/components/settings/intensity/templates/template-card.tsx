"use client";

import Link from "next/link";
import { ArrowLeftRight, Images, Star } from "lucide-react";
import type { TemplateGalleryRow, TemplatePhoto } from "@/lib/services/description-template-service";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { cn } from "@/lib/utils";
import { TemplateTextCover } from "./template-text-cover";

export type TemplateCardProps = {
  row: TemplateGalleryRow;
  max: number;
  /** the first template of a comparison is this one */
  picked: boolean;
  onCompare: (row: TemplateGalleryRow) => void;
};

const DRIFT = 0.1;
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

// A template as a card (2026-12-16 — like the sets gallery): the cover is its first favourite, else its newest photo;
// 2–4 photos make a mosaic (Spotify); without a photo its definition as text. The value as the badge, drift in amber.
export function TemplateCard({ row, max, picked, onCompare }: TemplateCardProps) {
  const photos: TemplatePhoto[] = [...row.favorites, ...row.linked];
  const mosaic = row.favorites.length ? [] : photos.slice(0, 4);
  const drift = row.now != null && row.target != null ? row.now - row.target : 0;
  const drifting = Math.abs(drift) >= DRIFT;
  return (
    <li className="group relative" data-testid={`template-card-${row.name}`}>
      <Link href={`/settings/catalogs/intensity/templates/${row.id}`}
        className={cn("block overflow-hidden rounded-xl border bg-card/40 transition-colors duration-150 hover:border-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          picked ? "border-sky-400 ring-2 ring-sky-400/50" : "border-white/10")}>
        <div className="relative aspect-[4/5] w-full overflow-hidden bg-muted/40">
          {row.favorites.length ? (
            // eslint-disable-next-line @next/next/no-img-element -- MinIO thumbnails, like the gallery's
            <img src={row.favorites[0]!.url} alt={row.favorites[0]!.fileName} className="h-full w-full object-cover" loading="lazy" />
          ) : mosaic.length === 1 ? (
            // eslint-disable-next-line @next/next/no-img-element -- MinIO thumbnails
            <img src={mosaic[0]!.url} alt={mosaic[0]!.fileName} className="h-full w-full object-cover" loading="lazy" />
          ) : mosaic.length > 1 ? (
            <div className={cn("grid h-full w-full gap-0.5", mosaic.length === 2 ? "grid-cols-2" : "grid-cols-2 grid-rows-2")}>
              {mosaic.map((p, i) => (
                // eslint-disable-next-line @next/next/no-img-element -- MinIO thumbnails
                <img key={p.mediaItemId} src={p.url} alt={p.fileName} loading="lazy" className={cn("h-full w-full object-cover", mosaic.length === 3 && i === 0 && "row-span-2")} />
              ))}
            </div>
          ) : (
            <TemplateTextCover strand={row.strand} lines={row.lines} />
          )}
          <span className={cn("absolute right-1.5 top-1.5 rounded-md text-xs shadow", drifting && "ring-2 ring-amber-400")}
            title={row.target != null ? `now ${row.now == null ? "—" : fmt(row.now)} · target ${fmt(row.target)}` : "now"}>
            <IntensityValue value={row.now} max={max} />
          </span>
          {drifting && (
            <span className="absolute right-1.5 top-7 rounded bg-black/70 px-1 text-[10px] font-semibold tabular-nums text-amber-300">
              {drift > 0 ? "▲" : "▼"}{fmt(Math.abs(drift))}
            </span>
          )}
          {row.favorites.length > 0 && <Star size={14} className="absolute bottom-1.5 right-1.5 text-amber-400 drop-shadow" fill="currentColor" aria-label="has favourites" />}
        </div>
        <div className="flex items-center gap-1.5 px-2 py-1.5">
          <span className="min-w-0 flex-1 truncate text-sm font-medium" title={row.name}>{row.name}</span>
          <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] tabular-nums text-muted-foreground" title={`${row.total} photos`}>
            <Images size={12} aria-hidden="true" /> {row.total}
          </span>
        </div>
      </Link>
      <button type="button" onClick={() => onCompare(row)} aria-pressed={picked}
        aria-label={picked ? `${row.name} is picked for comparing — click to unpick` : `Compare ${row.name}`}
        title={picked ? "Picked for comparing — click: unpick" : "Compare with another template"}
        className={cn("absolute bottom-1.5 right-11 rounded-md bg-muted p-1 transition-opacity duration-150 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          picked ? "text-sky-500" : "text-muted-foreground hover:text-foreground md:opacity-0 md:group-hover:opacity-100")}>
        <ArrowLeftRight size={14} />
      </button>
    </li>
  );
}
