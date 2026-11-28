"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Images } from "lucide-react";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { useStoredValue } from "@/lib/hooks/use-stored-value";
import { formatIntensity, intensityColor } from "@/lib/intensity";
import { getAppScrollEl } from "@/lib/scroll-container";
import { cn } from "@/lib/utils";
import { ladder, type ActEntry } from "./act-sequence";
import { IntensityActCard } from "./intensity-act-card";
import { IntensityLevelScrubber } from "./intensity-level-scrubber";
import { JustifiedPhotos } from "./justified-photos";
import type { PersonIntensityData } from "./types";

export type IntensityLadderProps = {
  data: PersonIntensityData;
  entries: ActEntry[];
  /** Opens the viewer at a photo */
  onOpen: (photoId: string) => void;
};

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const bandId = (level: number) => `intensity-level-${String(level).replace(".", "-")}`;

// What the person has shown, as a ladder (2026-11-28): a band per level,
// highest first, the boundaries as named lines between the zones, each band's
// header sticking while it scrolls. Two zooms on the same bands — Acts, a card
// per act (a mosaic of its photos; acts reached without photos as ghosts), and
// Photos, every photo in justified rows under its act. A scrubber jumps between
// levels. Every photo opens the viewer, which walks on through the rest.
export function IntensityLadder({ data, entries, onOpen }: IntensityLadderProps) {
  const { max } = data;
  const [zoom, setZoom] = useStoredValue<"acts" | "photos">("person.intensity.zoom", "acts");
  const [scenario, setScenario] = useState<string | null>(null);
  const [active, setActive] = useState<number | null>(null);

  const scenarios = [...new Map(entries.map((e) => [e.scenarioId, e.scenarioName])).entries()];
  const shown = useMemo(() => (scenario ? entries.filter((e) => e.scenarioId === scenario) : entries), [entries, scenario]);
  const bands = useMemo(() => {
    const all = ladder(shown, data.scale, data.boundaries);
    // The photo wall shows only acts with photos — and only bands that have some
    return zoom === "photos" ? all.filter((b) => b.photos > 0) : all;
  }, [shown, data.scale, data.boundaries, zoom]);
  const ratios = useMemo(
    () => new Map(data.evidenceItems.map((it) => [it.id, it.originalWidth > 0 && it.originalHeight > 0 ? it.originalWidth / it.originalHeight : 0.75])),
    [data.evidenceItems],
  );
  const first = bands.flatMap((b) => b.acts.flatMap((a) => a.owned))[0];

  // The band in view: the last whose top has passed the top of the scroll region
  const levels = bands.map((b) => b.level).join(",");
  useEffect(() => {
    const root = getAppScrollEl();
    if (!root || !levels) return;
    const list = levels.split(",").map(Number);
    let frame = 0;
    const measure = () => {
      frame = 0;
      const edge = root.getBoundingClientRect().top + 96;
      let current: number | null = null;
      for (const l of list) {
        const el = document.getElementById(bandId(l));
        if (el && el.getBoundingClientRect().top <= edge) current = l;
      }
      setActive(current ?? list[0]!);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      root.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [levels]);

  const jump = useCallback((level: number) => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(bandId(level))?.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
  }, []);

  const segment = (on: boolean) =>
    cn(
      "rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
    );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Show" className="inline-flex rounded-lg border border-white/15 bg-card/40 p-0.5">
          <button type="button" role="radio" aria-checked={zoom === "acts"} onClick={() => setZoom("acts")} className={segment(zoom === "acts")}>
            Acts
          </button>
          <button type="button" role="radio" aria-checked={zoom === "photos"} onClick={() => setZoom("photos")} className={segment(zoom === "photos")}>
            Photos
          </button>
        </div>
        {scenarios.length > 1 && (
          <div role="radiogroup" aria-label="Scenario" className="inline-flex flex-wrap gap-1">
            <button type="button" role="radio" aria-checked={scenario === null} onClick={() => setScenario(null)} className={segment(scenario === null)}>
              All
            </button>
            {scenarios.map(([id, name]) => (
              <button key={id} type="button" role="radio" aria-checked={scenario === id} onClick={() => setScenario(id)} className={segment(scenario === id)}>
                {name}
              </button>
            ))}
          </div>
        )}
        {first && (
          <button
            type="button"
            onClick={() => onOpen(first.id)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-card/40 px-2.5 py-1 text-xs font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Images size={13} aria-hidden="true" /> Browse all
          </button>
        )}
      </div>

      {bands.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/20 p-4 text-sm text-muted-foreground">
          No photos linked yet — in a set&apos;s viewer press <kbd className="font-mono">A</kbd> to rate an act on the photo.
        </p>
      ) : (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_3rem] lg:gap-4">
          <div>
            {bands.length > 1 && (
              <div className="sticky top-0 z-20 -mx-1 bg-background/85 backdrop-blur lg:hidden">
                <IntensityLevelScrubber bands={bands} boundaries={data.boundaries} max={max} active={active} onJump={jump} variant="chips" />
              </div>
            )}
            {bands.map((b) => (
              <div key={b.level}>
                {b.boundaryAbove && (
                  <div className="flex items-center gap-3 pb-1 pt-4" title={b.boundaryAbove.description ?? undefined} data-testid="intensity-boundary">
                    <span className="h-px flex-1 bg-white/15" aria-hidden="true" />
                    <span className="rounded-full border border-white/15 bg-card/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {b.boundaryAbove.title} · {formatIntensity(b.boundaryAbove.value)}
                    </span>
                    <span className="h-px flex-1 bg-white/15" aria-hidden="true" />
                  </div>
                )}
                <section id={bandId(b.level)} aria-labelledby={`${bandId(b.level)}-title`} className="relative scroll-mt-12 pl-3.5 lg:scroll-mt-0">
                  <span className="absolute bottom-1 left-0 top-1 w-1 rounded-full" style={{ backgroundColor: intensityColor(b.level, max) }} aria-hidden="true" />
                  <h4
                    id={`${bandId(b.level)}-title`}
                    className="sticky top-11 z-10 -ml-3.5 mb-1 flex items-baseline gap-2 rounded-r-lg bg-background/55 py-2 pl-3.5 backdrop-blur-md lg:top-0"
                  >
                    <IntensityValue value={b.level} max={max} className="text-sm" />
                    {b.title && <span className="truncate text-sm font-semibold">{b.title}</span>}
                    <span className="shrink-0 text-xs font-normal text-muted-foreground">
                      {plural(b.acts.length, "act")} · {plural(b.photos, "photo")}
                    </span>
                  </h4>
                  {zoom === "acts" ? (
                    <ul className="grid grid-cols-2 gap-3 pb-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" aria-label={`Acts at level ${formatIntensity(b.level)}`}>
                      {b.acts.map((a) => (
                        <li key={a.entry.id}>
                          <IntensityActCard act={a} onOpen={onOpen} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="space-y-3 pb-3">
                      {b.acts
                        .filter((a) => a.owned.length > 0)
                        .map((a) => (
                          <div key={a.entry.id} className="space-y-1.5">
                            <p className="text-xs">
                              <span className="font-semibold">{a.entry.name}</span>
                              <span className="text-muted-foreground"> · {a.entry.scenarioName} · {plural(a.owned.length, "photo")}</span>
                            </p>
                            <JustifiedPhotos photos={a.owned} ratios={ratios} label={a.entry.name} onOpen={onOpen} />
                          </div>
                        ))}
                    </div>
                  )}
                </section>
              </div>
            ))}
          </div>
          {bands.length > 1 && (
            <div className="hidden lg:block">
              <div className="sticky top-6 pt-2">
                <IntensityLevelScrubber bands={bands} boundaries={data.boundaries} max={max} active={active} onJump={jump} variant="rail" />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
