"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import type { GalleryItem } from "@/lib/types";
import type { GalleryCastMember } from "@/lib/types/gallery";
import { useIntensityPanel } from "@/components/sessions/intensity/intensity-panel-provider";
import type { Peak } from "@/lib/intensity-participants";
import type { PhotoIntensityData, PhotoLead } from "./photo-intensity";
import { usePhotoIntensity, type PhotoIntensity } from "./use-photo-intensity";

/** What the gallery lets the panel do with it */
export type GalleryCommands = {
  /** Select exactly these photos and bring the first into view */
  select: (ids: string[]) => void;
  /** Move a single selection to the previous / next photo */
  move: (delta: number) => void;
};

type RatingContextValue = {
  /** The photos' intensity — one copy for the gallery, the viewer and the panel */
  intensity: PhotoIntensity;
  /** The panel is open: the gallery behaves like a pro tool (click selects) */
  active: boolean;
  /** The photos the gallery has selected, in its order */
  selection: GalleryItem[];
  /** Every photo the gallery holds, by id — the panel's thumbnails */
  photoById: Map<string, GalleryItem>;
  /** A lead's peak here — on a set only its photos count */
  peakOf: (contributionId: string) => Peak | null;
  /** Photo id → the people whose peak it is (the crown on the tile) */
  peakTiles: Map<string, PhotoLead[]>;
  /** The person the gallery highlights (2026-12-02): her photos with acts, the others dimmed */
  focusPersonId: string | null;
  setFocusPersonId: (id: string | null) => void;
  /** Called by the gallery */
  publish: (items: GalleryItem[], selectedIds: Set<string>) => void;
  register: (commands: GalleryCommands | null) => void;
  /** Called by the panel */
  selectPhotos: (ids: string[]) => void;
  /** Esc in the gallery closes the panel first (2026-12-03) */
  closePanel: () => void;
  movePhoto: (delta: number) => void;
};

const RatingContext = createContext<RatingContextValue | null>(null);

export type RatingProviderProps = {
  data: PhotoIntensityData | undefined;
  cast: GalleryCastMember[];
  /** The session a photo without one belongs to */
  sessionId?: string;
  /** On a set: an act counts when linked to one of its photos, or to none (2026-12-02) */
  setScoped?: boolean;
  children: React.ReactNode;
};

// Rating from the gallery (2026-12-02, grilling round 3 — U2): the set's or
// session's gallery and the intensity panel beside it work on one copy of the
// photos' intensity. The gallery tells which photos are selected; the panel
// rates them with the same picker as the viewer, and can select photos (a
// person's peak, an act's evidence) in the gallery.
export function RatingProvider({ data, cast, sessionId, setScoped = false, children }: RatingProviderProps) {
  const { open, setOpen } = useIntensityPanel();
  const intensity = usePhotoIntensity(data, { cast, sessionId });
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [focusPersonId, setFocusPersonId] = useState<string | null>(null);
  const commands = useRef<GalleryCommands | null>(null);

  const publish = useCallback((next: GalleryItem[], ids: Set<string>) => {
    setItems((prev) => (prev === next ? prev : next));
    setSelectedIds((prev) => (prev === ids ? prev : ids));
  }, []);
  const register = useCallback((c: GalleryCommands | null) => {
    commands.current = c;
  }, []);
  const selectPhotos = useCallback((ids: string[]) => commands.current?.select(ids), []);
  const movePhoto = useCallback((delta: number) => commands.current?.move(delta), []);
  const closePanel = useCallback(() => setOpen(false), [setOpen]);

  const photoById = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);
  const selection = useMemo(() => items.filter((it) => selectedIds.has(it.id)), [items, selectedIds]);

  // Each lead's peak, and on which photo — once per change of the intensity or the photos
  const peaks = useMemo(() => {
    const out = new Map<string, { lead: PhotoLead; peak: Peak | null }>();
    if (!intensity || !data) return out;
    const photos = setScoped ? new Set(items.map((it) => it.id)) : undefined;
    // The spheres model (S5b): from the photo acts' cached values
    for (const leads of Object.values(data.sessions))
      for (const lead of leads) out.set(lead.contributionId, { lead, peak: intensity.spheres ? intensity.spherePeakFor(lead, photos) : intensity.peakFor(lead, { photos }) });
    return out;
  }, [intensity, data, items, setScoped]);
  const peakTiles = useMemo(() => {
    const out = new Map<string, PhotoLead[]>();
    for (const { lead, peak } of peaks.values()) if (peak?.mediaId) out.set(peak.mediaId, [...(out.get(peak.mediaId) ?? []), lead]);
    return out;
  }, [peaks]);
  const peakOf = useCallback((contributionId: string) => peaks.get(contributionId)?.peak ?? null, [peaks]);

  if (!intensity) return <>{children}</>;
  return (
    <RatingContext.Provider
      value={{ intensity, active: open, selection, photoById, peakOf, peakTiles, focusPersonId, setFocusPersonId, publish, register, selectPhotos, movePhoto, closePanel }}
    >
      {children}
    </RatingContext.Provider>
  );
}

/** The rating shared by gallery and panel — null outside a RatingProvider (or without intensity) */
export function useRating() {
  return useContext(RatingContext);
}
