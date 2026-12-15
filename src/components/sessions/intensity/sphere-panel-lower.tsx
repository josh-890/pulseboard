"use client";

import { useState } from "react";
import { RatingCard } from "@/components/intensity/rating-card/rating-card";
import type { PhotoIntensity } from "@/components/intensity/use-photo-intensity";
import { IntensityValue } from "@/components/intensity/intensity-value";
import type { GalleryItem } from "@/lib/types";
import { actsInScope, groupForWoman } from "./sphere-acts-grouped";
import type { SessionSphereActs } from "./use-session-sphere-acts";

export type SpherePanelLowerProps = {
  people: { id: string; name: string; icgId: string | null }[];
  data: SessionSphereActs | null;
  max: number;
  intensity: PhotoIntensity;
  selection: GalleryItem[];
  photoById: Map<string, GalleryItem>;
  onSelectPhotos: (ids: string[]) => void;
  onNextPhoto: () => void;
  onSaved: () => void;
  /** The model "description" (S4e, 2026-12-15): rated by describing — this panel only shows */
  describing?: boolean;
};

const DESCRIBE_HINT = "Describe a photo: a in the lightbox · several photos: mark them (m) and transfer with → marked in the editor";

const thumbOf = (it: GalleryItem) => it.urls.gallery_512 ?? it.urls.original;

// The spheres model (S5b), below the peaks: the rating card for the photos selected in the gallery — one act on each
// when several are selected — or, with nothing selected, every woman's acts here grouped (the same act on several
// photos is one row; a click selects those photos, the card then changes or deletes them) and her photos without an act.
export function SpherePanelLower({ people, data, max, intensity, selection, photoById, onSelectPhotos, onNextPhoto, onSaved, describing }: SpherePanelLowerProps) {
  // a group chosen below: while exactly its photos stay selected, the card changes its acts together (2026-12-10)
  const [group, setGroup] = useState<{ mediaIds: string[]; actIds: string[] } | null>(null);
  if (selection.length > 0 && describing) {
    return <p className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1.5 text-[11px] text-muted-foreground" data-testid="panel-describe-hint">ⓘ {DESCRIBE_HINT}</p>;
  }
  if (selection.length > 0) {
    const ids = new Set(selection.map((x) => x.id));
    const editActIds = group && group.mediaIds.length === ids.size && group.mediaIds.every((m) => ids.has(m)) ? group.actIds : undefined;
    return (
      <div className="dark overflow-hidden rounded-lg border border-white/10 bg-zinc-900/95 text-white" data-testid="panel-card">
        <RatingCard items={selection} intensity={intensity} onNext={selection.length === 1 ? onNextPhoto : undefined} onSaved={onSaved} editActIds={editActIds} />
      </div>
    );
  }
  if (!data) return <p className="text-[11px] text-muted-foreground">Loading the acts…</p>;
  const acts = actsInScope(data.acts, (id) => photoById.has(id));
  const photos = [...photoById.values()];
  return (
    <div className="space-y-3" data-testid="panel-acts">
      <p className="text-[11px] text-muted-foreground">{describing ? `ⓘ ${DESCRIBE_HINT}` : "Select photos in the gallery to rate them — several at once set the same act on each."}</p>
      {people.map((c) => {
        const groups = groupForWoman(data.catalog, acts, c.id);
        const rated = new Set(acts.filter((a) => a.mediaItemId && a.participants.some((p) => p.contributionId === c.id)).map((a) => a.mediaItemId!));
        const without = photos.filter((it) => !rated.has(it.id) && intensity.peopleOn(it).leads.some((l) => l.contributionId === c.id)).map((it) => it.id);
        return (
          <section key={c.id} aria-label={`Acts of ${c.name}`} className="space-y-1">
            <h3 className="text-xs font-semibold">
              {c.name} <span className="font-normal text-muted-foreground">({c.icgId})</span>
            </h3>
            {groups.length === 0 && <p className="text-[11px] text-muted-foreground">No acts yet.</p>}
            <ul className="space-y-0.5">
              {groups.map((g) => (
                <li key={g.key}>
                  <button
                    type="button"
                    disabled={g.mediaIds.length === 0}
                    onClick={() => { setGroup({ mediaIds: g.mediaIds, actIds: g.actIds }); onSelectPhotos(g.mediaIds); }}
                    title={g.mediaIds.length ? `Select these ${g.mediaIds.length} photos — the card then changes or deletes the act on them` : "An act without a photo"}
                    className="grid w-full grid-cols-[2.5rem_1fr_auto] items-center gap-2 rounded-md px-1.5 py-1 text-left text-[12px] transition-colors duration-150 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:hover:bg-transparent"
                  >
                    <IntensityValue value={g.value} max={max} />
                    <span className="min-w-0 truncate">{g.label}</span>
                    <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                      {g.mediaIds.length > 0 && `${g.mediaIds.length}`}
                      {g.photoless > 0 && <span className="text-amber-600 dark:text-amber-400">{g.mediaIds.length ? " + " : ""}no photo</span>}
                      <span className="flex -space-x-1.5">
                        {g.mediaIds.slice(0, 3).map((id) => {
                          const it = photoById.get(id);
                          // eslint-disable-next-line @next/next/no-img-element -- MinIO URL
                          return it ? <img key={id} src={thumbOf(it)} alt="" className="h-5 w-5 rounded border border-background object-cover" /> : null;
                        })}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
              {without.length > 0 && (
                <li>
                  <button
                    type="button"
                    onClick={() => { setGroup(null); onSelectPhotos(without); }}
                    title="Select her photos that have no act yet"
                    className="w-full rounded-md px-1.5 py-1 text-left text-[11px] text-muted-foreground transition-colors duration-150 hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    — {without.length} photo{without.length === 1 ? "" : "s"} without an act → select
                  </button>
                </li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
