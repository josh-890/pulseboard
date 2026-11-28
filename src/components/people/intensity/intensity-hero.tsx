"use client";

import Link from "next/link";
import { Star } from "lucide-react";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { cn, focalStyle, formatPartialDateISO } from "@/lib/utils";
import type { ActEntry } from "./act-sequence";
import type { PersonIntensityData } from "./types";

export type IntensityHeroProps = {
  data: PersonIntensityData;
  entries: ActEntry[];
  onOpen: (photoId: string) => void;
};

// The person's high point (2026-11-28): the peak in its heat colour beside the
// photo that shows the strongest act, one line of story, the scenario peaks.
export function IntensityHero({ data, entries, onOpen }: IntensityHeroProps) {
  const { summary, scenarios, max } = data;
  const sessionOf = new Map(summary.sessions.map((s) => [s.sessionId, s]));
  const peakSession = summary.peak ? sessionOf.get(summary.peak.sessionId) : undefined;
  // The strongest act with a photo: its best value, then its level
  const withPhotos = entries.filter((e) => e.photos.length > 0);
  const top = [...withPhotos].sort((a, b) => (b.reached?.best ?? b.level) - (a.reached?.best ?? a.level) || b.level - a.level)[0];
  const cover = top?.photos[0];
  const dated = summary.sessions.filter((s) => s.dated);
  const firstYear = dated[0] ? formatPartialDateISO(dated[0].date, "YEAR") : null;
  const firsts = summary.sessions.reduce((n, s) => n + s.firsts.length, 0);
  const scenarioPeaks = scenarios.filter((sc) => summary.scenarioPeaks[sc.id]);

  return (
    <section aria-label="Peaks" className="flex flex-col gap-4 rounded-2xl border border-white/15 bg-card/50 p-4 shadow-md backdrop-blur-sm sm:flex-row">
      {cover && top && (
        <button
          type="button"
          onClick={() => onOpen(cover.id)}
          aria-label={`Open ${top.name} in the viewer`}
          className="group relative aspect-[3/4] w-full shrink-0 overflow-hidden rounded-xl border border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-44"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- MinIO variants, sized by the box */}
          <img
            src={cover.thumbUrl}
            alt=""
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03] motion-reduce:transition-none"
            style={focalStyle(cover.focalX, cover.focalY)}
          />
          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2 pb-2 pt-6 text-left text-xs font-medium text-white">
            {top.name}
          </span>
        </button>
      )}
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Peak</p>
          <p className="mt-1 flex items-center gap-3">
            <IntensityValue value={summary.peak?.value ?? null} max={max} className="text-3xl" />
            {peakSession && (
              <Link
                href={`/sessions/${peakSession.sessionId}`}
                className="min-w-0 truncate text-sm text-muted-foreground hover:text-foreground hover:underline"
                title={peakSession.sessionName}
              >
                {peakSession.dated ? formatPartialDateISO(peakSession.date, peakSession.precision) : "undated"} · {peakSession.sessionName}
              </Link>
            )}
          </p>
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          {firstYear && <span>since {firstYear}</span>}
          <span>
            {summary.sessions.length} session{summary.sessions.length === 1 ? "" : "s"}
          </span>
          <span>{Object.keys(summary.reached).length} acts</span>
          {firsts > 0 && (
            <span className="inline-flex items-center gap-1">
              <Star size={12} className="text-amber-500" fill="currentColor" aria-hidden="true" /> {firsts} first time{firsts === 1 ? "" : "s"}
            </span>
          )}
        </p>
        {scenarioPeaks.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Peak per scenario">
            {scenarioPeaks.map((sc) => (
              <li
                key={sc.id}
                className={cn("inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-background/40 px-2 py-1 text-xs")}
              >
                <span className="text-muted-foreground">{sc.name}</span>
                <IntensityValue value={summary.scenarioPeaks[sc.id]?.value ?? null} max={max} className="text-[11px]" />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
