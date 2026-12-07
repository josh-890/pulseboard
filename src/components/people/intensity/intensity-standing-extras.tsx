"use client";

import { formatPoints } from "@/lib/intensity";
import type { PersonIntensityData } from "./types";

export type IntensityStandingExtrasProps = {
  standing: NonNullable<PersonIntensityData["standing"]>;
};

// Her intensity traits (ADR-0036 round 6, S7): read-only here — they are edited under Edit person, with the reason;
// each lifts every session of hers, and a session can switch one off in its panel.
export function IntensityStandingExtras({ standing }: IntensityStandingExtrasProps) {
  if (standing.traits.length === 0) return null;
  return (
    <section aria-labelledby="intensity-standing-title" className="rounded-xl border border-white/15 bg-card/50 p-3" data-testid="intensity-standing">
      <h3 id="intensity-standing-title" className="text-sm font-semibold">
        Intensity traits <span className="font-normal text-muted-foreground">— lift every session of hers; edit them under Edit person</span>
      </h3>
      <ul className="mt-2 space-y-1">
        {standing.traits.map((t) => (
          <li key={t.extraId} className="text-sm">
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-300">
              {t.name} <span className="tabular-nums opacity-75">{formatPoints(t.points)}</span>
            </span>
            {t.reason ? <span className="ml-2 text-muted-foreground">{t.reason}</span> : <span className="ml-2 text-xs italic text-muted-foreground/70">no reason given</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
