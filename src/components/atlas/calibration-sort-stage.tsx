"use client";

import { useRef, useState, type WheelEvent } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Pin, X } from "lucide-react";
import { ZoomableImage } from "@/components/media/zoomable-image";
import { CalibrationSortThumb, SORT_DRAG } from "@/components/atlas/calibration-sort-thumb";
import type { SortBucket } from "@/components/atlas/calibration-sort-bucket";
import { DETAILS } from "@/lib/scale-coverage";
import { DETAILS_AXIS } from "@/lib/scale-rules";
import { cn } from "@/lib/utils";

export type SortPhoto = {
  id: string;
  thumb: string | null;
  viewUrl: string | null;
  zoomUrl: string | null;
  levels: Record<string, number>;
  rule: string[];
  details: number | null;
  woman: string;
  sessionId: string | null;
  sessionName: string | null;
};

export type SortCompare = { bucket: SortBucket; members: string[]; pinned: boolean };

export type CalibrationSortStageProps = {
  axis: string;
  axes: string[];
  photo: SortPhoto | null;
  /** the photo's value on this axis, as "3 shown", or null */
  current: string | null;
  /** a hint to check the photo's Z (2026-12-31), null = none */
  check: string | null;
  compare: SortCompare | null;
  compareAt: number;
  onCompareAt: (i: number) => void;
  photoOf: (id: string) => SortPhoto | undefined;
  onUnpin: () => void;
  onPutHere: (ordinal: number) => void;
  onSelect: (id: string) => void;
  onOpenCard: (id: string) => void;
  onView: (id: string, ids: string[]) => void;
  busy: boolean;
};

const chip = (p: SortPhoto, k: string) => {
  if (k === DETAILS_AXIS) return p.details != null ? `Details ${DETAILS[p.details]}` : "Details –";
  const v = p.levels[k];
  return `${k} ${v === undefined ? "–" : v}`;
};

// The middle of the sort workspace (2026-12-31): the chosen photo large (uncropped, double-click / wheel zooms), its
// woman · set and its other axes below. While a bucket is hovered or pinned the middle splits: the photo left, the
// bucket's photos right at the same size, ↑/↓ or ◀ ▶ through them (pinned: the wheel too, 2026-12-31); a bucket photo can be dragged into another bucket or
// back to the reserve.
export function CalibrationSortStage({ axis, axes, photo, current, check, compare, compareAt, onCompareAt, photoOf, onUnpin, onPutHere, onSelect, onOpenCard, onView, busy }: CalibrationSortStageProps) {
  const n = compare?.members.length ?? 0;
  const at = n ? Math.min(compareAt, n - 1) : 0;
  const shownId = compare?.members[at] ?? null;
  const shown = shownId ? photoOf(shownId) : undefined;
  // a pinned level: the wheel over its photo browses them (one step per notch, the trackpad's small deltas summed)
  const [zoomed, setZoomed] = useState(false);
  const wheel = useRef(0);
  const onWheel = (e: WheelEvent) => {
    if (!compare?.pinned || n < 2) return;
    wheel.current += e.deltaY;
    if (Math.abs(wheel.current) < 50) return;
    onCompareAt(((wheel.current > 0 ? at + 1 : at - 1) + n) % n);
    wheel.current = 0;
  };
  return (
    <section aria-label="Chosen photo" data-testid="axis-sort-stage" className="flex min-h-[50vh] min-w-0 flex-col gap-2 md:min-h-0">
      <div className={cn("grid min-h-0 flex-1 gap-2", compare && "grid-cols-2")}>
        <div className="relative min-h-0 overflow-hidden rounded-xl border border-border bg-black/80">
          {photo?.viewUrl
            // the large photo is dragged as the chosen photo (not the browser's own image drag with its URL); zoomed, a
            // drag pans instead
            ? <div className="h-full w-full" draggable={!zoomed} data-testid="axis-sort-stage-drag"
                onDragStart={(e) => { e.dataTransfer.setData(SORT_DRAG, photo.id); e.dataTransfer.setData("text/plain", photo.id); e.dataTransfer.effectAllowed = "move"; }}>
                <ZoomableImage key={photo.viewUrl} fitUrl={photo.viewUrl} zoomUrl={photo.zoomUrl} alt="The chosen photo" onZoomChange={setZoomed} />
              </div>
            : <p className="flex h-full items-center justify-center p-6 text-center text-sm text-white/60">{photo ? "No image." : "Choose a photo from the reserve."}</p>}
          {photo && current && (
            <span className="absolute top-2 left-2 rounded-md bg-black/70 px-2 py-0.5 text-xs text-white" data-testid="axis-sort-current">{axis} now: {current}</span>
          )}
        </div>
        {compare && (
          <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-rose-400/50 bg-black/80" data-testid="axis-sort-compare">
            <div className="flex items-start gap-2 border-b border-white/10 px-2 py-1.5 text-xs text-white">
              <div className="min-w-0 flex-1">
                <p className="font-medium"><span className="font-mono">{axis} {compare.bucket.ordinal}</span> {compare.bucket.name}
                  <span className="text-white/60 tabular-nums"> · {n} photo{n === 1 ? "" : "s"}</span></p>
                {compare.bucket.help && <p className="mt-0.5 line-clamp-3 text-[11px] leading-snug text-white/70">{compare.bucket.help}</p>}
              </div>
              {photo && (
                <button type="button" disabled={busy} onClick={() => onPutHere(compare.bucket.ordinal)} data-testid="axis-sort-put-here"
                  className="shrink-0 rounded-md bg-rose-500/80 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-rose-500 focus-visible:ring-2 focus-visible:ring-rose-300 focus-visible:outline-none disabled:opacity-50">
                  Put it here ({compare.bucket.ordinal})
                </button>
              )}
              {compare.pinned && (
                <button type="button" onClick={onUnpin} aria-label="Unpin the comparison" title="Unpin (Esc)" data-testid="axis-sort-unpin"
                  className="shrink-0 rounded-md p-1 text-white/80 transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-rose-300 focus-visible:outline-none">
                  <Pin size={12} className="inline" aria-hidden="true" /><X size={12} className="inline" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="relative min-h-0 flex-1" onWheel={onWheel} data-testid="axis-sort-compare-wheel">
              {shown?.viewUrl ? (
                <div draggable onDragStart={(e) => { e.dataTransfer.setData(SORT_DRAG, shown.id); e.dataTransfer.setData("text/plain", shown.id); }}
                  onDoubleClick={() => onView(shown.id, compare.members)} className="flex h-full w-full cursor-grab items-center justify-center" data-testid="axis-sort-compare-photo" data-id={shown.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- local media, already sized variants */}
                  <img src={shown.viewUrl} alt="A photo of this level" draggable={false} className="max-h-full max-w-full object-contain" />
                </div>
              ) : <p className="flex h-full items-center justify-center p-6 text-center text-sm text-white/60">No photo on this level yet — the first one sets the standard.</p>}
              {n > 1 && (
                <>
                  <button type="button" onClick={() => onCompareAt((at - 1 + n) % n)} aria-label="Previous photo of this level" className="absolute top-1/2 left-1 -translate-y-1/2 rounded-full bg-black/60 p-1 text-white hover:bg-black/80 focus-visible:ring-2 focus-visible:ring-rose-300 focus-visible:outline-none"><ChevronLeft size={18} /></button>
                  <button type="button" onClick={() => onCompareAt((at + 1) % n)} aria-label="Next photo of this level" data-testid="axis-sort-compare-next" className="absolute top-1/2 right-1 -translate-y-1/2 rounded-full bg-black/60 p-1 text-white hover:bg-black/80 focus-visible:ring-2 focus-visible:ring-rose-300 focus-visible:outline-none"><ChevronRight size={18} /></button>
                  <span className="absolute bottom-1 left-1/2 -translate-x-1/2 rounded bg-black/70 px-1.5 text-[11px] text-white tabular-nums" data-testid="axis-sort-compare-at">{at + 1} / {n}</span>
                </>
              )}
            </div>
            {compare.pinned && n > 1 && (
              <div className="flex gap-1 overflow-x-auto border-t border-white/10 p-1">
                {compare.members.map((id, i) => (
                  <CalibrationSortThumb key={id} id={id} thumb={photoOf(id)?.thumb ?? null} selected={i === at} height="h-12 w-10" testid={`axis-sort-compare-thumb-${id}`}
                    onSelect={() => onCompareAt(i)} onView={() => onSelect(id)} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      {photo && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs" data-testid="axis-sort-photo-info">
          <span className="text-muted-foreground mr-1 truncate">{photo.sessionName ? `${photo.woman} · ${photo.sessionName}` : photo.woman}</span>
          {axes.map((k) => (
            <span key={k} className={cn("rounded border px-1.5 py-0.5 font-mono text-[11px]",
              k === axis ? "border-rose-400/60 bg-rose-500/15" : photo.rule.includes(k) ? "border-dashed border-sky-400/60 text-sky-700 dark:text-sky-300" : (k === DETAILS_AXIS ? photo.details == null : photo.levels[k] === undefined) ? "text-muted-foreground border-border" : "border-border")}>
              {chip(photo, k)}
            </span>
          ))}
          {check && <span className="rounded border border-amber-400/60 bg-amber-500/15 px-1.5 py-0.5 text-[11px] text-amber-700 dark:text-amber-200" title={check} data-testid="axis-sort-stage-address-check">⚠ Z?</span>}
          <button type="button" onClick={() => onOpenCard(photo.id)} title="Open on the card (Enter)" data-testid="axis-sort-open-card"
            className="hover:bg-muted ml-auto inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
            <ExternalLink size={11} aria-hidden="true" /> Card
          </button>
        </div>
      )}
    </section>
  );
}
