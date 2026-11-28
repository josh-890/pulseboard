"use client";

import { focalStyle } from "@/lib/utils";
import type { ActEntry } from "./act-sequence";

export type JustifiedPhotosProps = {
  photos: ActEntry["photos"];
  /** Photo id → width / height (from the gallery items); 3/4 when unknown */
  ratios: Map<string, number>;
  /** Names the tiles: "‹label› photo k of n" */
  label: string;
  onOpen: (photoId: string) => void;
};

// Photos in justified rows (2026-11-28), as a photo library shows a day: every
// photo at its own shape, the rows filled edge to edge. Pure CSS — each tile
// grows by its aspect ratio from a basis of ratio × row height; a wide spacer
// at the end takes the last row's slack, so it keeps the row height.
export function JustifiedPhotos({ photos, ratios, label, onOpen }: JustifiedPhotosProps) {
  return (
    <ul className="flex flex-wrap gap-1 [--jrow:96px] sm:[--jrow:140px]" aria-label={`Photos of ${label}`}>
      {photos.map((p, i) => {
        const r = ratios.get(p.id) ?? 0.75;
        return (
          <li key={p.id} style={{ flexGrow: r, flexBasis: `calc(${r} * var(--jrow))` }}>
            <button
              type="button"
              onClick={() => onOpen(p.id)}
              aria-label={`${label} photo ${i + 1} of ${photos.length}, open in the viewer`}
              className="group relative block w-full overflow-hidden rounded-md bg-black/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="block" style={{ paddingBottom: `${100 / r}%` }} aria-hidden="true" />
              {/* eslint-disable-next-line @next/next/no-img-element -- MinIO variants, sized by the box */}
              <img
                src={p.thumbUrl}
                alt=""
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
                style={focalStyle(p.focalX, p.focalY)}
              />
            </button>
          </li>
        );
      })}
      <li aria-hidden="true" className="h-0 grow-[1000]" />
    </ul>
  );
}
