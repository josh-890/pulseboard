"use client";

import { IntensityValue } from "@/components/intensity/intensity-value";
import { formatIntensity, intensityColor } from "@/lib/intensity";
import type { SphereProfile as SphereProfileData } from "@/lib/services/person-sphere-intensity-service";
import { cn } from "@/lib/utils";

export type SphereProfileProps = {
  profile: SphereProfileData;
  max: number;
  /** Opens the viewer at a photo */
  onOpen: (photoId: string) => void;
};

// How far, in which sphere (ADR-0036 round 6, S5b — grilled 2026-12-07): per sphere her highest; per strand a strip of
// its steps — a dot each, filled where she reached it (larger with more acts, in the heat colour of her best there),
// the highest ringed; a Penetration lists its combinations. A click opens the viewer at that step's photos. Strands she
// never reached stay out; a sphere without anything folds to one line.
export function SphereProfile({ profile, max, onOpen }: SphereProfileProps) {
  return (
    <div className="space-y-3" data-testid="sphere-profile">
      {profile.map((sp) => {
        const strands = sp.strands.filter((s) => s.best !== null);
        return (
          <section key={sp.sphere} aria-label={`${sp.name}: ${sp.peak === null ? "nothing yet" : formatIntensity(sp.peak)}`} className="space-y-1">
            <div className="flex items-center gap-2">
              <h4 className={cn("w-20 text-sm font-semibold", sp.peak === null && "text-muted-foreground")}>{sp.name}</h4>
              {sp.peak === null ? <span className="text-xs text-muted-foreground">—</span> : <IntensityValue value={sp.peak} max={max} />}
            </div>
            {strands.map((s) => {
              const top = s.steps.reduce<(typeof s.steps)[number] | null>((b, x) => (x.count > 0 && (!b || x.best! >= b.best!) ? x : b), null);
              return (
                <div key={s.id} className="grid grid-cols-[minmax(6rem,9rem)_1fr_auto] items-center gap-2 pl-2 text-xs sm:pl-6">
                  <span className="truncate text-muted-foreground">{s.name}</span>
                  {s.kind === "OPENINGS" ? (
                    <div className="flex flex-wrap gap-1">
                      {s.combos.map((c) => (
                        <button
                          key={c.label}
                          type="button"
                          disabled={c.photoIds.length === 0}
                          onClick={() => c.photoIds[0] && onOpen(c.photoIds[0])}
                          title={`${c.label} — ${c.count} act${c.count === 1 ? "" : "s"}, best ${formatIntensity(c.best)}${c.photoIds.length ? " · open the photos" : ""}`}
                          className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] transition-colors duration-150 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:hover:border-white/15"
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1" role="list" aria-label={`${s.name} steps`}>
                      {s.steps.map((st) => {
                        const size = st.count === 0 ? 8 : Math.min(16, 9 + Math.round(Math.log2(st.count + 1) * 2));
                        return (
                          <button
                            key={st.id}
                            type="button"
                            role="listitem"
                            disabled={st.photoIds.length === 0}
                            onClick={() => st.photoIds[0] && onOpen(st.photoIds[0])}
                            aria-label={`${st.code} ${st.name}: ${st.count ? `${st.count} acts, best ${formatIntensity(st.best!)}` : "not reached"}`}
                            title={`${st.code} ${st.name} — ${st.count ? `${st.count} act${st.count === 1 ? "" : "s"}, best ${formatIntensity(st.best!)}${st.photoIds.length ? " · open the photos" : ""}` : "not reached"}`}
                            className="flex h-5 w-5 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
                          >
                            <span
                              className={cn("block rounded-full border", st.count ? "border-transparent" : "border-muted-foreground/50", top?.id === st.id && "ring-2 ring-foreground/70 ring-offset-1 ring-offset-background")}
                              style={{ width: size, height: size, ...(st.count ? { background: intensityColor(st.best!, max) } : {}) }}
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <span className="text-right text-[11px] text-muted-foreground">{s.kind === "OPENINGS" ? "" : top ? `${top.code} ${top.name}` : ""}</span>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
