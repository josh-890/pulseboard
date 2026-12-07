"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useStoredValue } from "@/lib/hooks/use-stored-value";
import { actEntries, viewerSequence } from "./act-sequence";
import { IntensityActViewer } from "./intensity-act-viewer";
import { IntensityCourse } from "./intensity-course";
import { IntensityHero } from "./intensity-hero";
import { IntensityStandingExtras } from "./intensity-standing-extras";
import { IntensityLadder } from "./intensity-ladder";
import { IntensityMatrixView } from "./intensity-matrix-view";
import { SphereProfile } from "./sphere-profile";
import type { PersonIntensityData } from "./types";

export type PersonIntensityTabProps = {
  data: PersonIntensityData;
};

// The person's Intensity tab (ADR-0036; image-led 2026-11-28): the high point
// with its photo, what they have shown — a ladder of levels, as act cards or
// every photo, a click opens the viewer and walks on through the rest — the
// course session by session, and the whole catalog only on request.
export function PersonIntensityTab({ data }: PersonIntensityTabProps) {
  const entries = useMemo(() => actEntries(data), [data]);
  const sequence = useMemo(() => viewerSequence(entries), [entries]);
  const withPhotos = useMemo(() => entries.filter((e) => e.photos.length > 0), [entries]);
  const [openAt, setOpenAt] = useState<string | null>(null);
  const [catalogOpen, setCatalogOpen] = useStoredValue<"open" | "closed">("person.intensity.catalog", "closed");

  if (data.summary.sessions.length === 0) {
    return (
      <div className="space-y-3">
        <p className="rounded-2xl border border-dashed border-white/20 p-6 text-sm text-muted-foreground">
          {data.profile
            ? "No intensity recorded yet — in a set's viewer press A, or select photos beside the Intensity panel, to rate them with the card."
            : "No intensity recorded yet — in a set's viewer press A to rate an act on the photo, or tick acts in a session's Intensity panel."}
        </p>
        {data.standing && <IntensityStandingExtras standing={data.standing} />}
      </div>
    );
  }
  const firsts = data.summary.sessions.reduce((n, s) => n + s.firsts.length, 0);
  const total = data.scenarios.reduce((n, sc) => n + sc.acts.length, 0);
  const reached = Object.keys(data.summary.reached).length;

  return (
    <div className="space-y-6">
      <IntensityHero data={data} entries={entries} onOpen={setOpenAt} />
      {data.standing && <IntensityStandingExtras standing={data.standing} />}

      {data.profile && (
        <section className="space-y-2" aria-labelledby="intensity-profile-title">
          <h3 id="intensity-profile-title" className="text-sm font-semibold">
            Spheres <span className="font-normal text-muted-foreground">— how far, in which sphere</span>
          </h3>
          <SphereProfile profile={data.profile} max={data.max} onOpen={setOpenAt} />
        </section>
      )}

      <section className="space-y-2" aria-labelledby="intensity-pictures-title">
        <h3 id="intensity-pictures-title" className="text-sm font-semibold">
          Shown <span className="font-normal text-muted-foreground">— by level, highest first</span>
        </h3>
        <IntensityLadder data={data} entries={entries} onOpen={setOpenAt} />
      </section>

      <section className="space-y-2" aria-labelledby="intensity-course-title">
        <h3 id="intensity-course-title" className="text-sm font-semibold">
          Course <span className="font-normal text-muted-foreground">— {data.summary.sessions.length} sessions, {firsts} first times ★</span>
        </h3>
        <IntensityCourse data={data} />
      </section>

      {!data.profile && <section className="space-y-2">
        <button
          type="button"
          aria-expanded={catalogOpen === "open"}
          aria-controls="intensity-catalog"
          onClick={() => setCatalogOpen(catalogOpen === "open" ? "closed" : "open")}
          className="inline-flex items-center gap-1.5 rounded-md text-sm font-semibold hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {catalogOpen === "open" ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
          {reached} of {total} acts reached
          <span className="font-normal text-muted-foreground">— {catalogOpen === "open" ? "hide" : "show"} the whole catalog</span>
        </button>
        {catalogOpen === "open" && (
          <div id="intensity-catalog">
            <IntensityMatrixView data={data} />
          </div>
        )}
      </section>}

      {openAt && (
        <IntensityActViewer
          items={data.evidenceItems}
          ids={sequence.ids}
          actsOf={sequence.actsOf}
          order={withPhotos}
          startId={openAt}
          max={data.max}
          onClose={() => setOpenAt(null)}
        />
      )}
    </div>
  );
}
