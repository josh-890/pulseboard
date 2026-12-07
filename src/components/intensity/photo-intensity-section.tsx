"use client";

import { Camera, Star } from "lucide-react";
import { formatIntensity, formatPoints } from "@/lib/intensity";
import type { GalleryItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { IntensityValue } from "./intensity-value";
import { useRating } from "./rating-context";
import { SpherePhotoSection } from "./sphere-photo-section";
import type { PhotoIntensity } from "./use-photo-intensity";

export type PhotoIntensitySectionProps = {
  intensity: PhotoIntensity;
  item: GalleryItem;
  /** Opens the viewer's act picker (A) */
  onRate?: () => void;
};

// Intensity beside the photo (2026-11-28; to look up only since 2026-12-03,
// grilling round 3 — U3): per lead on it her peak — value, act, and ★ when this
// is the photo it stands on — her session extras, and her acts at their real
// value (level + actlets + signs + extras on their best photo), those this photo
// is evidence for marked. Changing anything is the picker's (A): taking the photo
// back, signs, the men; the session's extras are the panel's beside the gallery.
export function PhotoIntensitySection({ intensity, item, onRate }: PhotoIntensitySectionProps) {
  if (intensity.spheres) return <SpherePhotoSection intensity={intensity} item={item} />;
  return <ActsPhotoSection intensity={intensity} item={item} onRate={onRate} />;
}

function ActsPhotoSection({ intensity, item, onRate }: PhotoIntensitySectionProps) {
  const rating = useRating();
  const { leads, others } = intensity.peopleOn(item);
  const linked = new Set(intensity.linkedOn(item).map((l) => l.key));
  const max = intensity.catalog.max;
  const extraName = new Map(intensity.catalog.extras.map((e) => [e.id, e.name]));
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
        // The peak as the gallery's panel shows it (on a set: its photos only)
        const peak = rating?.intensity === intensity ? rating.peakOf(l.contributionId) : intensity.peakFor(l);
        const acts = intensity
          .actsOf(l.contributionId)
          .map((a) => ({ ...a, value: intensity.peakFor(l, { actId: a.id })?.value ?? a.level }))
          .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
        const peakHere = !!peak && peak.mediaId === item.id;
        // The relation on her peak, named (2026-12-03)
        const peakRelation = peak?.mediaId ? intensity.relationFor(peak.mediaId, l.contributionId, peak.actId) : null;
        const extras = l.extraIds.map((id) => extraName.get(id)).filter(Boolean);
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
                Peak: {intensity.actById.get(peak.actId)?.name ?? "?"}
                {peakRelation && ` · ${peakRelation.label} ${formatPoints(peakRelation.points)}`}
                {peakHere ? " — this photo" : peak.mediaId ? "" : " — no photo"}
              </p>
            )}
            {extras.length > 0 && <p className="truncate text-[11px] text-white/45" title="The session's extras — set in the panel beside the gallery">Extras: {extras.join(" · ")}</p>}
            {acts.length === 0 ? (
              <p className="text-[11px] text-white/40">No act yet.</p>
            ) : (
              <ul className="mt-0.5 space-y-0.5" aria-label={`Acts of ${l.label}`}>
                {acts.map((a) => {
                  const here = linked.has(`${l.contributionId}:${a.id}`);
                  return (
                    <li key={a.id} className={cn("flex items-center gap-1.5 text-[12px]", here ? "text-white" : "text-white/55")}>
                      <IntensityValue value={a.value} max={max} className="w-8 shrink-0 text-center text-[10px] leading-4" />
                      <span
                        className="min-w-0 flex-1 truncate"
                        title={`${a.scenarioName} · level ${formatIntensity(a.level)}${a.value !== a.level ? ` → ${formatIntensity(a.value)} with its actlets, signs and extras at its best` : ""}${a.description ? ` — ${a.description}` : ""}`}
                      >
                        {a.name}
                      </span>
                      {here && <Camera size={12} className="shrink-0 text-primary" aria-label="this photo is evidence" />}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
      {onRate && (
        <button
          type="button"
          onClick={onRate}
          className="rounded-md bg-white/10 px-2 py-1 text-[11px] font-medium text-white/80 hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          Rate or change on this photo <kbd className="ml-1 font-mono text-[10px] text-white/50">A</kbd>
        </button>
      )}
    </div>
  );
}
