"use client";

import Link from "next/link";
import { LayoutGrid } from "lucide-react";
import { cn, focalStyle, formatPartialDateISO } from "@/lib/utils";
import type { BandAct } from "./act-sequence";

export type IntensityActCardProps = {
  act: BandAct;
  /** Opens the viewer at a photo */
  onOpen: (photoId: string) => void;
};

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

// One act in its band (2026-11-28): a mosaic of its photos — one large, two
// beside it, like an album cover — its name, column and reach. An act reached
// without photos is a ghost card, so the band shows the whole step.
export function IntensityActCard({ act, onOpen }: IntensityActCardProps) {
  const { entry, owned } = act;
  const photos = entry.photos;
  const reach = [
    entry.reached ? plural(entry.reached.count, "session") : null,
    entry.reached?.first ? `since ${formatPartialDateISO(entry.reached.first.date, "YEAR")}` : null,
  ];

  if (photos.length === 0) {
    return (
      <div
        className="flex h-full min-h-24 flex-col justify-between rounded-2xl border border-dashed border-white/20 bg-card/20 p-3"
        title={[entry.description, entry.reached?.first ? `First ${formatPartialDateISO(entry.reached.first.date, entry.reached.first.precision)}` : null].filter(Boolean).join("\n")}
        data-testid="ghost-act"
      >
        <span className="block text-sm font-semibold text-foreground/80">{entry.name}</span>
        <span className="block text-[11px] text-muted-foreground">
          {[entry.scenarioName, "no photos yet", ...reach].filter(Boolean).join(" · ")}
        </span>
      </div>
    );
  }

  const tiles = photos.slice(0, 3);
  const more = photos.length - tiles.length;
  // The act across everyone in the Atlas (2026-11-29) — at this combination's band
  const plus = entry.id.indexOf("+");
  const atlasHref = plus < 0 ? `/atlas/intensity/${entry.id}` : `/atlas/intensity/${entry.id.slice(0, plus)}#band-${entry.id.slice(plus + 1)}`;
  return (
    <div className="group/card relative">
      <button
      type="button"
      onClick={() => onOpen((owned[0] ?? photos[0]!).id)}
      aria-label={`${entry.name} — ${plural(photos.length, "photo")}, open in the viewer`}
      className="group block w-full overflow-hidden rounded-2xl border border-white/15 bg-card/50 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <span
        className={cn(
          "grid aspect-[4/3] gap-0.5 overflow-hidden bg-black/20",
          tiles.length === 2 && "grid-cols-[2fr_1fr]",
          tiles.length === 3 && "grid-cols-[2fr_1fr] grid-rows-2",
        )}
      >
        {tiles.map((p, i) => (
          <span key={p.id} className={cn("relative block overflow-hidden", tiles.length === 3 && i === 0 && "row-span-2")}>
            {/* eslint-disable-next-line @next/next/no-img-element -- MinIO variants, sized by the box */}
            <img
              src={p.thumbUrl}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
              style={focalStyle(p.focalX, p.focalY)}
            />
            {more > 0 && i === tiles.length - 1 && (
              <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-sm font-semibold tabular-nums text-white">+{more}</span>
            )}
          </span>
        ))}
      </span>
      <span className="block space-y-0.5 px-2.5 py-2">
        <span className="block truncate text-sm font-semibold" title={entry.name}>
          {entry.name}
        </span>
        <span className="block truncate text-[11px] text-muted-foreground">
          {[entry.scenarioName, plural(photos.length, "photo"), ...reach].filter(Boolean).join(" · ")}
        </span>
      </span>
    </button>
      <Link
        href={atlasHref}
        aria-label={`${entry.name} across everyone, in the Atlas`}
        title="Compare across everyone in the Atlas"
        className="absolute right-1.5 top-1.5 rounded-md bg-black/55 p-1 text-white/85 opacity-0 transition-opacity hover:text-white focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover/card:opacity-100 [@media(hover:none)]:opacity-100"
      >
        <LayoutGrid size={13} aria-hidden="true" />
      </Link>
    </div>
  );
}
