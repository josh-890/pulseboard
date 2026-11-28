"use client";

import { useState } from "react";
import { Images } from "lucide-react";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { useStoredValue } from "@/lib/hooks/use-stored-value";
import { cn, focalStyle, formatPartialDateISO } from "@/lib/utils";
import { levelGroups, type ActEntry } from "./act-sequence";

export type IntensityActCardsProps = {
  entries: ActEntry[];
  max: number;
  /** Opens the viewer at a photo */
  onOpen: (photoId: string) => void;
};

type Card = {
  key: string;
  title: string;
  subtitle: string;
  level: number;
  photos: number;
  sessions: number | null;
  first: string | null;
  cover: ActEntry["photos"][number];
};

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

// What the person has shown, in pictures (2026-11-28): a card per act — or per
// level — with a cover photo, highest first; a click opens the viewer there and
// walks on through the rest. Acts reached without photos follow as chips.
export function IntensityActCards({ entries, max, onOpen }: IntensityActCardsProps) {
  const [groupBy, setGroupBy] = useStoredValue<"act" | "level">("person.intensity.groupBy", "act");
  const [scenario, setScenario] = useState<string | null>(null);

  const scenarios = [...new Map(entries.map((e) => [e.scenarioId, e.scenarioName])).entries()];
  const shown = scenario ? entries.filter((e) => e.scenarioId === scenario) : entries;
  const withPhotos = shown.filter((e) => e.photos.length > 0);
  const noPhotos = shown.filter((e) => e.photos.length === 0);

  const cards: Card[] =
    groupBy === "act"
      ? withPhotos.map((e) => ({
          key: e.id,
          title: e.name,
          subtitle: e.scenarioName,
          level: e.level,
          photos: e.photos.length,
          sessions: e.reached?.count ?? null,
          first: e.reached?.first ? formatPartialDateISO(e.reached.first.date, "YEAR") : null,
          cover: e.photos[0]!,
        }))
      : levelGroups(withPhotos).map((g) => ({
          key: `level-${g.level}`,
          title: g.acts.map((a) => a.name).join(" · "),
          subtitle: plural(g.acts.length, "act"),
          level: g.level,
          photos: new Set(g.acts.flatMap((a) => a.photos.map((p) => p.id))).size,
          sessions: null,
          first: null,
          cover: g.acts[0]!.photos[0]!,
        }));

  const segment = (on: boolean) =>
    cn(
      "rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
    );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Group by" className="inline-flex rounded-lg border border-white/15 bg-card/40 p-0.5">
          <button type="button" role="radio" aria-checked={groupBy === "act"} onClick={() => setGroupBy("act")} className={segment(groupBy === "act")}>
            By act
          </button>
          <button type="button" role="radio" aria-checked={groupBy === "level"} onClick={() => setGroupBy("level")} className={segment(groupBy === "level")}>
            By level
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
        {cards.length > 0 && (
          <button
            type="button"
            onClick={() => onOpen(cards[0]!.cover.id)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-card/40 px-2.5 py-1 text-xs font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Images size={13} aria-hidden="true" /> Browse all
          </button>
        )}
      </div>

      {cards.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/20 p-4 text-sm text-muted-foreground">
          No photos linked yet — in a set&apos;s viewer press <kbd className="font-mono">A</kbd> to rate an act on the photo.
        </p>
      ) : (
        <ul className="grid grid-flow-row-dense grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" aria-label={groupBy === "act" ? "Acts in pictures" : "Levels in pictures"}>
          {cards.map((c, i) => (
            <li key={c.key} className={cn(i < 3 && cards.length > 4 && "md:col-span-2")}>
              <button
                type="button"
                onClick={() => onOpen(c.cover.id)}
                aria-label={`${c.title} — ${plural(c.photos, "photo")}, open in the viewer`}
                className="group block w-full overflow-hidden rounded-2xl border border-white/15 bg-card/50 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0"
              >
                <span className={cn("relative block overflow-hidden", i < 3 && cards.length > 4 ? "aspect-[3/4] md:aspect-[4/3]" : "aspect-[3/4]")}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- MinIO variants, sized by the box */}
                  <img
                    src={c.cover.thumbUrl}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
                    style={focalStyle(c.cover.focalX, c.cover.focalY)}
                  />
                  <span className="absolute left-2 top-2">
                    <IntensityValue value={c.level} max={max} className="text-sm shadow" />
                  </span>
                  <span className="absolute right-2 top-2 rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-white">
                    {c.photos}
                  </span>
                </span>
                <span className="block space-y-0.5 px-2.5 py-2">
                  <span className="block truncate text-sm font-semibold" title={c.title}>
                    {c.title}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {[c.subtitle, plural(c.photos, "photo"), c.sessions !== null ? plural(c.sessions, "session") : null, c.first ? `first ${c.first}` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {noPhotos.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">Also reached — no photos yet</p>
          <ul className="flex flex-wrap gap-1.5" aria-label="Acts reached without photos">
            {noPhotos.map((e) => (
              <li
                key={e.id}
                title={[e.description, e.reached?.first ? `First ${formatPartialDateISO(e.reached.first.date, e.reached.first.precision)}` : null].filter(Boolean).join("\n")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-card/40 px-2 py-1 text-xs"
              >
                <IntensityValue value={e.level} max={max} className="text-[11px]" />
                <span>{e.name}</span>
                <span className="text-muted-foreground">{e.scenarioName}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
