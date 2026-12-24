"use client";

import { useOpenPhoto } from "@/components/atlas/calibration-photo-viewer";
import { anchorLabel, anchorsAt, anchorTitle, MAX_EXAMPLES, SIGNS, type LevelExample, type OpeningKey } from "@/lib/scale-anchors";
import { cn } from "@/lib/utils";

export type CalibrationLevelExamplesProps = {
  attributeKey: OpeningKey;
  /** the stage set on this photo */
  ordinal: number;
  profileId: string;
  examples: LevelExample[];
  thumbOf: (profileId: string) => string | null;
  busy: boolean;
  onMark: (anchor: string | null) => void;
};

// The anchors of the stage set on a photo (2026-12-22): one column per anatomy anchor with its sign and the user's own
// example photos; "this photo" marks the photo as that anchor's example (one anchor per photo and axis, at most
// MAX_EXAMPLES per stage and anchor). Only VP / VA stages 1–3 — from 4 the sight is the same for every anatomy.
export function CalibrationLevelExamples({ attributeKey, ordinal, profileId, examples, thumbOf, busy, onMark }: CalibrationLevelExamplesProps) {
  const openPhoto = useOpenPhoto();
  const anchors = anchorsAt(attributeKey, ordinal);
  if (!anchors.length) return null;
  const here = examples.filter((e) => e.attributeKey === attributeKey && e.ordinal === ordinal);
  return (
    <div className={cn("grid gap-1.5", anchors.length === 3 ? "grid-cols-3" : "grid-cols-2")} data-testid={`calibration-anchors-${attributeKey}`}>
      {anchors.map((a) => {
        const of = here.filter((e) => e.anchor === a.key);
        const mine = of.some((e) => e.profileId === profileId);
        const full = !mine && of.length >= MAX_EXAMPLES;
        return (
          <div key={a.key} className={cn("flex min-w-0 flex-col gap-1 rounded-md border p-1", mine ? "border-rose-400/60 bg-rose-500/10" : "border-border")} data-testid="calibration-anchor" data-anchor={a.key}>
            <span className="truncate text-[11px] font-medium" title={anchorTitle(a)}>{anchorLabel(a)}</span>
            <div className="flex gap-1">
              {of.map((e) => {
                const t = thumbOf(e.profileId);
                return (
                  <span key={e.id} onDoubleClick={() => openPhoto(e.profileId, { ids: here.map((x) => x.profileId), label: `examples of ${attributeKey} ${ordinal}` })} title="Double-click to view full screen" className={cn("bg-muted/50 block h-10 w-10 shrink-0 cursor-zoom-in overflow-hidden rounded", e.profileId === profileId && "ring-2 ring-rose-400")} data-testid="calibration-anchor-example">
                    {/* eslint-disable-next-line @next/next/no-img-element -- local media thumbnails */}
                    {t && <img src={t} alt="" className="h-full w-full object-cover" loading="lazy" />}
                  </span>
                );
              })}
              {!of.length && <span className="text-muted-foreground line-clamp-3 text-[10px] leading-tight italic">{SIGNS[attributeKey][ordinal]?.[a.key]}</span>}
            </div>
            {of.length > 0 && <span className="text-muted-foreground line-clamp-2 text-[10px] leading-tight" title={SIGNS[attributeKey][ordinal]?.[a.key]}>{SIGNS[attributeKey][ordinal]?.[a.key]}</span>}
            <button type="button" aria-pressed={mine} disabled={busy || full} onClick={() => onMark(mine ? null : a.key)}
              title={full ? `${MAX_EXAMPLES} examples already — unmark one first` : mine ? "Unmark this photo" : `Mark this photo as the example of “${anchorLabel(a)}”`}
              className="hover:bg-muted rounded border border-border px-1 py-0.5 text-[10px] transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
              data-testid="calibration-anchor-mark">
              {mine ? "✓ example" : "this photo"}
            </button>
          </div>
        );
      })}
    </div>
  );
}
