"use client";

import { useMemo } from "react";
import { GalleryLightbox } from "@/components/gallery/gallery-lightbox";
import { IntensityValue } from "@/components/intensity/intensity-value";
import type { GalleryItem } from "@/lib/types";
import type { ActEntry } from "./act-sequence";

export type IntensityActViewerProps = {
  items: GalleryItem[];
  /** The walk: photo ids in order */
  ids: string[];
  actsOf: Map<string, ActEntry[]>;
  /** The acts with photos, in order — for "act k of n" */
  order: ActEntry[];
  startId: string;
  max: number;
  onClose: () => void;
};

// The person's evidence photos in the viewer (2026-11-28): one act across all
// sessions, then on into the next — highest first. Each photo names its act(s);
// O leads to where it comes from.
export function IntensityActViewer({ items, ids, actsOf, order, startId, max, onClose }: IntensityActViewerProps) {
  const sequence = useMemo(() => {
    const byId = new Map(items.map((it) => [it.id, it]));
    return ids.flatMap((id) => {
      const it = byId.get(id);
      return it ? [it] : [];
    });
  }, [items, ids]);
  const start = Math.max(0, sequence.findIndex((it) => it.id === startId));
  if (sequence.length === 0) return null;
  return (
    <GalleryLightbox
      items={sequence}
      initialIndex={start}
      onClose={onClose}
      showOrigin
      imageOverlay={(item) => {
        const acts = actsOf.get(item.id) ?? [];
        const first = acts[0];
        if (!first) return null;
        const k = order.indexOf(first) + 1;
        return (
          <div
            className="pointer-events-none absolute left-3 top-3 z-10 max-w-[70%] space-y-1 rounded-xl bg-black/60 px-2.5 py-1.5 text-white backdrop-blur-sm"
            data-testid="act-overlay"
          >
            {acts.map((a) => (
              <p key={a.id} className="flex items-center gap-2 text-sm">
                <IntensityValue value={a.level} max={max} className="text-xs" />
                <span className="truncate font-medium">{a.name}</span>
                <span className="shrink-0 text-[11px] text-white/60">{a.scenarioName}</span>
              </p>
            ))}
            <p className="text-[10px] text-white/55">
              Act {k} of {order.length}
            </p>
          </div>
        );
      }}
    />
  );
}
