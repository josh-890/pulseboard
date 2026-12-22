"use client";

import { useOpenPhoto } from "@/components/atlas/calibration-photo-viewer";
import type { ScaleAttributeView } from "@/lib/scale-calibration";
import type { CalibrationProfile } from "@/lib/services/scale-calibration-service";
import { cn } from "@/lib/utils";

export type CalibrationCardProps = {
  profile: CalibrationProfile;
  attributes: ScaleAttributeView[];
  /** A trade-off pair: the attributes that differ — shown with their level, the rest folded as "all else equal" */
  focusKeys?: string[];
  side: "left" | "right";
};

// One side of a judgment (2026-12-20). A boundary or anchor shows its vignette and reference photos; a trade-off item
// (round 2) shows only the attributes that differ between the two sides — everything else is equal by design. The
// boundary's present value is never shown, so it does not steer the judgment.
export function CalibrationCard({ profile, attributes, focusKeys, side }: CalibrationCardProps) {
  const openPhoto = useOpenPhoto();
  const trade = profile.kind === "SYNTHETIC" || !!focusKeys?.length;
  const levelName = (key: string) => {
    const a = attributes.find((x) => x.key === key);
    const o = profile.levels[key] ?? 0;
    return { attribute: a?.name ?? key, level: a?.levels.find((l) => l.ordinal === o)?.name ?? String(o), ordinal: o };
  };
  return (
    <article
      data-testid={`calibration-card-${side}`}
      className="bg-card/70 flex min-w-0 flex-col gap-3 rounded-2xl border border-white/20 p-4 shadow-md backdrop-blur-sm"
    >
      {trade ? (
        <>
          <dl className="space-y-2">
            {(focusKeys ?? Object.keys(profile.levels)).map((k) => {
              const x = levelName(k);
              return (
                <div key={k} className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted-foreground text-sm">
                    <span className="font-mono text-xs">{k}</span> {x.attribute}
                  </dt>
                  <dd className={cn("text-right text-base font-semibold", x.ordinal === 0 && "text-muted-foreground font-normal")}>{x.level}</dd>
                </div>
              );
            })}
          </dl>
          {profile.photos.length > 0 && (
            <figure className="space-y-1">
              <div className="grid grid-cols-2 gap-2">
                {profile.photos.map((p) => (
                  // eslint-disable-next-line @next/next/no-img-element -- local media, already sized variants
                  <img key={p.mediaItemId} src={p.viewUrl} alt={`Example: ${profile.label}`} title="Double-click to view full screen" onDoubleClick={() => openPhoto({ viewUrl: p.viewUrl, zoomUrl: p.zoomUrl, label: profile.label })} className="aspect-[3/4] w-full cursor-zoom-in rounded-lg object-cover" loading="lazy" />
                ))}
              </div>
              <figcaption className="text-muted-foreground text-xs">Examples from your photos at this grade</figcaption>
            </figure>
          )}
          <p className="text-muted-foreground border-t border-white/10 pt-2 text-xs">All else equal — nothing else happens to her.</p>
        </>
      ) : (
        <>
          <div>
            <h2 className="text-lg leading-tight font-semibold">{profile.label}</h2>
            {profile.vignette && <p className="text-muted-foreground mt-1 text-sm">{profile.vignette}</p>}
          </div>
          {profile.photos.length > 0 ? (
            <div className="grid grid-cols-2 gap-2">
              {profile.photos.map((p) => (
                // eslint-disable-next-line @next/next/no-img-element -- local media, already sized variants
                <img key={p.mediaItemId} src={p.viewUrl} alt={`Reference for ${profile.label}`} title="Double-click to view full screen" onDoubleClick={() => openPhoto({ viewUrl: p.viewUrl, zoomUrl: p.zoomUrl, label: profile.label })} className="aspect-[3/4] w-full cursor-zoom-in rounded-lg object-cover" loading="lazy" />
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground rounded-lg border border-dashed border-white/15 px-3 py-6 text-center text-xs">No reference photo chosen</p>
          )}
        </>
      )}
    </article>
  );
}
