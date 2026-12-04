"use client";

import Link from "next/link";
import { ChevronRight, Gauge, Rows3, Stamp, ScanEye } from "lucide-react";
import { LevelOrderToggle } from "@/components/atlas/level-order-toggle";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { useStoredValue } from "@/lib/hooks/use-stored-value";
import type { LevelOrder } from "@/lib/intensity-atlas";
import { focalStyle } from "@/lib/utils";
import type { IntensityAtlasIndex } from "@/lib/services/intensity-atlas-service";

export type IntensityAtlasIndexSectionProps = {
  index: IntensityAtlasIndex;
};

// The Atlas's Intensity section (2026-11-29): every act with evidence photos,
// per scenario, by rising level (or falling, as chosen) — each opens its grid across people and sets,
// to check that the photos rated with it belong together.
export function IntensityAtlasIndexSection({
  index,
}: IntensityAtlasIndexSectionProps) {
  const acts = index.scenarios.reduce((n, s) => n + s.acts.length, 0);
  // The service sends them rising; the same choice as an act's page
  const [order, setOrder] = useStoredValue<LevelOrder>(
    "atlas.intensity.order",
    "asc",
  );
  return (
    <section className="space-y-4" aria-labelledby="atlas-intensity">
      <div className="flex flex-wrap items-center gap-3 pt-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15">
          <Gauge size={18} className="text-rose-500" aria-hidden="true" />
        </div>
        <div>
          <h2
            id="atlas-intensity"
            className="text-lg leading-tight font-semibold"
          >
            Intensity
          </h2>
          <p className="text-muted-foreground text-sm">
            Per act, its photos across people and sets — do they belong
            together? {acts} act{acts === 1 ? "" : "s"} · {index.photos} photo
            {index.photos === 1 ? "" : "s"}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/atlas/intensity/levels"
            className="bg-background/60 text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs transition-colors hover:bg-white/10 focus-visible:ring-1 focus-visible:outline-none"
            title="All acts at their levels, side by side — are the levels right?"
          >
            <Rows3 size={13} aria-hidden="true" /> Level wall
          </Link>
          {index.signsToPlace > 0 && (
            <Link
              href="/atlas/intensity/signs"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-700 transition-colors hover:bg-amber-500/20 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none dark:text-amber-300"
              title="Sessions still holding an extra that is now a sign — mark it on the photos"
            >
              <Stamp size={13} aria-hidden="true" /> Signs to place <span className="tabular-nums">{index.signsToPlace}</span>
            </Link>
          )}
          {index.exposureToCheck > 0 && (
            <Link
              href="/atlas/intensity/exposure"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-700 transition-colors hover:bg-amber-500/20 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none dark:text-amber-300"
              title="Exposure grades carried over from the Pose actlets — look at them"
            >
              <ScanEye size={13} aria-hidden="true" /> Exposure to check <span className="tabular-nums">{index.exposureToCheck}</span>
            </Link>
          )}
          <LevelOrderToggle order={order} onChange={setOrder} />
        </div>
      </div>

      {index.scenarios.map((s) => (
        <div key={s.id} className="space-y-2">
          <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
            {s.name}
          </h3>
          <ul
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            aria-label={`Acts of ${s.name}`}
          >
            {(order === "asc" ? s.acts : [...s.acts].reverse()).map((a) => (
              <li key={a.id}>
                <Link
                  href={`/atlas/intensity/${a.id}`}
                  className="group bg-card/70 focus-visible:ring-ring block rounded-2xl border border-white/20 p-3 shadow-md backdrop-blur-sm transition-colors hover:border-rose-500/40 focus-visible:ring-2 focus-visible:outline-none"
                  data-testid="atlas-intensity-act"
                >
                  <div className="mb-2 flex items-center gap-2">
                    <IntensityValue
                      value={a.level}
                      max={index.max}
                      className="text-xs"
                    />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {a.name}
                    </span>
                    <span className="text-muted-foreground flex shrink-0 items-center gap-0.5 text-xs">
                      {a.photos} · {a.people}{" "}
                      {a.people === 1 ? "person" : "people"}
                      <ChevronRight
                        size={13}
                        className="transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                  <div className="flex gap-1">
                    {a.thumbs.map((t, i) => (
                      <div
                        key={i}
                        className="bg-muted/30 relative aspect-[3/4] flex-1 overflow-hidden rounded-md"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- MinIO variants, sized by the box */}
                        <img
                          src={t.url}
                          alt=""
                          loading="lazy"
                          className="absolute inset-0 h-full w-full object-cover"
                          style={focalStyle(t.focalX, t.focalY)}
                        />
                      </div>
                    ))}
                    {Array.from(
                      { length: Math.max(0, 4 - a.thumbs.length) },
                      (_, i) => (
                        <div
                          key={`e${i}`}
                          className="bg-muted/10 aspect-[3/4] flex-1 rounded-md border border-dashed border-white/10"
                          aria-hidden="true"
                        />
                      ),
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
