"use client";

import { createPortal } from "react-dom";
import { IntensityValue } from "./intensity-value";
import { useActAnchors } from "./use-act-anchors";
import { cn, focalStyle } from "@/lib/utils";

export type ActAnchorPreviewProps = {
  actId: string;
  actName: string;
  /** The picker row it belongs to — the preview sits beside it */
  rect: { top: number; left: number; right: number };
  max: number;
};

const WIDTH = 312;
const HEIGHT = 300;

// The act picker's hover preview (S4, 2026-12-04): what this act looks like on
// photos already rated — its anchors across its bands, rising, or a few recent
// photos as samples (dashed) while none is set. Beside the list, over the photo
// in hand, so the two compare; it never takes the pointer.
export function ActAnchorPreview({ actId, actName, rect, max }: ActAnchorPreviewProps) {
  const photos = useActAnchors(actId);
  if (typeof document === "undefined") return null;
  const left = rect.left - 8 - WIDTH >= 8 ? rect.left - 8 - WIDTH : Math.min(rect.right + 8, window.innerWidth - WIDTH - 8);
  const top = Math.max(8, Math.min(rect.top - 8, window.innerHeight - HEIGHT - 8));
  const sample = !!photos?.length && photos.every((p) => p.sample);

  return createPortal(
    <div
      role="tooltip"
      data-testid="act-anchors"
      className="pointer-events-none fixed z-[200] rounded-xl border border-white/15 bg-neutral-900/95 p-2 text-white shadow-2xl backdrop-blur-md motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150"
      style={{ top, left, width: WIDTH }}
    >
      <p className="mb-1.5 truncate text-[11px] text-white/70">
        <span className="font-medium text-white">{actName}</span> · {photos === null ? "loading…" : sample ? "recent photos — no anchor set yet" : photos.length ? "anchors" : "no photo rated yet"}
      </p>
      {photos === null ? (
        <div className="grid grid-cols-3 gap-1.5" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="aspect-[3/4] animate-pulse rounded-md bg-white/10" />
          ))}
        </div>
      ) : photos.length > 0 ? (
        <ul className="grid grid-cols-3 gap-1.5">
          {photos.map((p) => (
            <li key={`${p.mediaItemId}:${p.actletNames.join("+")}`} className="min-w-0" data-testid="act-anchor">
              <div className={cn("relative aspect-[3/4] overflow-hidden rounded-md bg-white/5", p.sample ? "border border-dashed border-white/40" : "ring-1 ring-amber-400/60")}>
                {p.thumbUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.thumbUrl} alt="" className="absolute inset-0 h-full w-full object-cover" style={focalStyle(p.focalX, p.focalY)} />
                )}
                <IntensityValue value={p.level} max={max} className="absolute bottom-0.5 left-0.5 text-[10px] leading-4" />
              </div>
              <p className="mt-0.5 truncate text-[10px] text-white/80" title={p.actletNames.join(" + ") || actName}>
                {p.actletNames.join(" + ") || "the act alone"}
              </p>
              <p className="truncate text-[10px] text-white/50" title={p.people.join(", ")}>
                {p.people.join(", ")}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </div>,
    document.body,
  );
}
