"use client";

import { Star } from "lucide-react";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { formatIntensity } from "@/lib/intensity";
import type { GalleryItem } from "@/lib/types";
import { useRating } from "./rating-context";
import type { PhotoIntensity } from "./use-photo-intensity";

export type SpherePhotoSectionProps = {
  intensity: PhotoIntensity;
  item: GalleryItem;
};

// Intensity beside the photo in the spheres model (S5b): per woman on it her peak — value, act, ★ when it stands on
// this photo — and her photo acts on this photo with her values. Rating and changing are the card's (A).
export function SpherePhotoSection({ intensity, item }: SpherePhotoSectionProps) {
  const rating = useRating();
  const { leads, others } = intensity.peopleOn(item);
  const max = intensity.catalog.max;
  const here = intensity.sphereOn(item);
  if (leads.length === 0) {
    return (
      <p className="px-1 pb-2 text-xs text-white/45">
        {others.length ? "Only people appearing are on this photo — no intensity." : "None of the session's models is on this photo."}
      </p>
    );
  }
  return (
    <div className="space-y-2.5 px-1 pb-3" data-testid="photo-intensity-section">
      {leads.map((l) => {
        const peak = rating?.intensity === intensity ? rating.peakOf(l.contributionId) : intensity.spherePeakFor(l);
        const peakHere = !!peak && peak.mediaId === item.id;
        const mine = here.filter((x) => x.lead.contributionId === l.contributionId).sort((a, b) => b.value - a.value);
        return (
          <div key={l.contributionId} data-testid="photo-intensity-lead">
            <p className="flex items-center justify-between gap-2 text-xs font-medium text-white/80">
              <span className="truncate">{l.label}</span>
              {peak && (
                <span className="flex shrink-0 items-center gap-1" aria-label={`peak ${formatIntensity(peak.value)}${peakHere ? " — this photo" : ""}`}>
                  {peakHere && <Star size={11} className="fill-amber-400 text-amber-400" aria-hidden />}
                  <IntensityValue value={peak.value} max={max} className="text-[11px] leading-4" />
                </span>
              )}
            </p>
            {peak && (
              <p className="truncate text-[11px] text-white/50">
                Peak: {peak.actId}
                {peakHere ? " — this photo" : peak.mediaId ? "" : " — no photo"}
              </p>
            )}
            {mine.length === 0 ? (
              <p className="text-[11px] text-white/40">No act on this photo yet — A rates it.</p>
            ) : (
              <ul className="mt-0.5 space-y-0.5" aria-label={`Acts of ${l.label} on this photo`}>
                {mine.map((a, i) => (
                  <li key={i} className="flex items-center gap-1.5 text-[12px] text-white">
                    <IntensityValue value={a.value} max={max} className="w-8 shrink-0 text-center text-[10px] leading-4" />
                    <span className="min-w-0 flex-1 truncate">{a.act}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
