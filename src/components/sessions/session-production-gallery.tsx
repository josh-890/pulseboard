"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { OPEN_COVER_PHOTO, type OpenCoverDetail } from "@/lib/cover-viewer";
import Link from "next/link";
import { ArrowLeftRight, BookImage, CheckSquare, Layers, Plus, Trash2, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { GalleryItem } from "@/lib/types";
import type { GalleryCastMember } from "@/lib/types/gallery";
import { JustifiedGrid } from "@/components/gallery/justified-grid";
import { SessionSceneStrip } from "@/components/sessions/session-scene-strip";
import { GalleryLightbox } from "@/components/gallery/gallery-lightbox";
import type { CollectionContext, ProductionContext } from "@/components/gallery/gallery-lightbox";
import { BatchUploadZone } from "@/components/media/batch-upload-zone";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { deleteMediaItemsAction, setArtInPhotosAction, setMediaRoleAction, setMediaToneAction } from "@/lib/actions/media-actions";
import { setSessionCover } from "@/lib/actions/session-actions";
import { applyGallerySort, GALLERY_SORT_OPTIONS } from "@/lib/gallery-sort";
import { BulkPeopleShownControl } from "@/components/gallery/bulk-people-shown";
import { applyBulkShown } from "@/lib/image-shown";
import { BulkTagControls, GalleryTagFilter } from "@/components/tags";
import type { TagFacetGroup } from "@/lib/services/tag-filter-service";
import { applyTagChangeToItems } from "@/lib/gallery-tag-update";
import { GroupSelectToggle } from "@/components/gallery/group-select-toggle";
import { PeopleFilterBar } from "@/components/gallery/people-filter-bar";
import { ToneFilterPill } from "@/components/gallery/tone-filter-pill";
import { ToneMarkButtons } from "@/components/gallery/tone-mark-buttons";
import { ComposeEntryLink } from "@/components/composer/compose-entry-link";
import { tallyTones, useToneFilter } from "@/lib/hooks/use-tone-filter";
import { useGallerySelection } from "@/lib/hooks/use-gallery-selection";
import { BulkActEvidence } from "@/components/intensity";
import { useRating } from "@/components/intensity/rating-context";
import { filterRated, RatedFilterControl, sortByLevel, useRatingAids, type RatedFilter } from "@/components/intensity/use-rating-aids";
import { usePhotoIntensity } from "@/components/intensity/use-photo-intensity";
import type { PhotoIntensityData } from "@/components/intensity/photo-intensity";
import { usePeopleFilter } from "@/lib/hooks/use-people-filter";
import type { PeopleFilter } from "@/lib/gallery-people-filter";
import type { GallerySortMode } from "@/lib/gallery-sort";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useStoredValue } from "@/lib/hooks/use-stored-value";

type SessionProductionGalleryProps = {
  items: GalleryItem[];
  sessionId?: string;
  coverMediaItemId?: string | null;
  productionContext?: ProductionContext;
  cast?: GalleryCastMember[];
  /** ADR-0033 tag filter: facets for the panel, and the matching image ids (null = no filter) */
  tagFilter?: { facets: TagFacetGroup[]; matchIds: string[] | null; problems: string[] };
  /** ADR-0036 (2026-11-28): rate an act on a photo in the viewer — ticked and linked in one step */
  photoIntensity?: PhotoIntensityData;
  /** ?photo= — open this image in the viewer (the dashboard's damaged images) */
  initialPhotoId?: string | null;
  /** ADR-0042: the tag workbench — absent where the tenant has no Composer */
  composeHref?: string;
};

const noSubscribe = () => () => {};

export function SessionProductionGallery({ items: initialItems, sessionId, coverMediaItemId: initialCoverId, productionContext, cast, tagFilter, photoIntensity: photoIntensityData, initialPhotoId, composeHref }: SessionProductionGalleryProps) {
  // Beside the intensity panel the gallery shares the panel's copy (2026-12-02, U2)
  const rating = useRating();
  const ownIntensity = usePhotoIntensity(rating ? undefined : photoIntensityData, { cast: cast ?? [], sessionId });
  const photoIntensity = rating?.intensity ?? ownIntensity;
  // A rated photo shows its level on the tile, its acts on hover (2026-11-28)
  const [localItems, setLocalItems] = useState(initialItems);
  const [coverId, setCoverId] = useState(initialCoverId ?? null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  // The photo asked for by ?photo= — open until the viewer is closed. The viewer
  // portals into document.body, so it opens only once mounted on the client.
  const [deepLinkPhotoId, setDeepLinkPhotoId] = useState(initialPhotoId ?? null);
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [collections, setCollections] = useState<{ id: string; name: string }[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [sortMode, setSortMode] = useStoredValue<GallerySortMode>("gallery_sort_session", "newest");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [groupStored, setGroupStored] = useStoredValue<"true" | "false">("gallery_group_session", "false");
  const groupBySet = groupStored === "true";
  const [, startTransition] = useTransition();
  const router = useRouter();
  const dragCounterRef = useRef(0);
  const addFilesRef = useRef<((files: FileList | File[]) => void) | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLocalItems(initialItems);
  }, [initialItems]);

  // A cover picked elsewhere (the cover slot) arrives with the refresh
  useEffect(() => {
    setCoverId(initialCoverId ?? null);
  }, [initialCoverId]);

  useEffect(() => {
    fetch("/api/collections/list")
      .then((r) => r.json())
      .then((data: { id: string; name: string }[]) => setCollections(data))
      .catch(() => {});
  }, []);

  // Drag-anywhere overlay
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    function handleDragEnter(e: DragEvent) {
      e.preventDefault();
      dragCounterRef.current++;
      if (e.dataTransfer?.types.includes("Files")) setIsDragOver(true);
    }
    function handleDragOver(e: DragEvent) {
      e.preventDefault();
    }
    function handleDragLeave(e: DragEvent) {
      e.preventDefault();
      dragCounterRef.current--;
      if (dragCounterRef.current <= 0) {
        dragCounterRef.current = 0;
        setIsDragOver(false);
      }
    }
    function handleDrop(e: DragEvent) {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDragOver(false);
      if (e.dataTransfer?.files.length) addFilesRef.current?.(e.dataTransfer.files);
    }

    el.addEventListener("dragenter", handleDragEnter);
    el.addEventListener("dragover", handleDragOver);
    el.addEventListener("dragleave", handleDragLeave);
    el.addEventListener("drop", handleDrop);
    return () => {
      el.removeEventListener("dragenter", handleDragEnter);
      el.removeEventListener("dragover", handleDragOver);
      el.removeEventListener("dragleave", handleDragLeave);
      el.removeEventListener("drop", handleDrop);
    };
  }, []);

  const collectionContext = useMemo<CollectionContext | undefined>(
    () => collections.length > 0 ? { collections } : undefined,
    [collections],
  );

  // The tag filter narrows the base list, so every view shows only matching images
  const tagMatchSet = useMemo(() => (tagFilter?.matchIds ? new Set(tagFilter.matchIds) : null), [tagFilter]);
  const baseItems = useMemo(
    () => applyGallerySort(tagMatchSet ? localItems.filter((it) => tagMatchSet.has(it.id)) : localItems, sortMode),
    [localItems, sortMode, tagMatchSet],
  );
  // While rating (2026-12-02): only rated / unrated photos, and sorted by level
  // a tile's value pill: the photo in the viewer with its rating panel open (2026-12-10)
  const [rateOnOpen, setRateOnOpen] = useState(false);
  const aids = useRatingAids(photoIntensity, {
    onOpenRating: (it) => {
      const idx = indexMap.get(it.id);
      if (idx === undefined) return;
      setRateOnOpen(true);
      setLightboxIndex(idx);
    },
  });
  const ratedFilter = aids.filter;
  // the Szene chosen in the strip (S4d): the gallery shows its photos only
  const [sceneFilter, setSceneFilter] = useState<Set<string> | null>(null);
  const ratedItems = useMemo(() => {
    const inScene = sceneFilter ? baseItems.filter((it) => sceneFilter.has(it.id)) : baseItems;
    const kept = filterRated(inScene, photoIntensity, ratedFilter);
    return sortMode === "level" ? sortByLevel(kept, photoIntensity) : kept;
  }, [baseItems, photoIntensity, ratedFilter, sortMode, sceneFilter]);
  // Color / B&W (ADR-0041) narrows the base list the same way
  const { tone, setTone, keep: keepTone, available: toneAvailable, items: displayItems } = useToneFilter(ratedItems);

  const indexMap = useMemo(() => {
    const map = new Map<string, number>();
    displayItems.forEach((item, i) => map.set(item.id, i));
    return map;
  }, [displayItems]);

  // The hero's cover, clicked: open it here when it is one of these photos (lib/cover-viewer)
  useEffect(() => {
    const onOpen = (e: Event) => {
      const idx = indexMap.get((e as CustomEvent<OpenCoverDetail>).detail.mediaItemId);
      if (idx === undefined) return;
      e.preventDefault();
      setLightboxIndex(idx);
    };
    window.addEventListener(OPEN_COVER_PHOTO, onOpen);
    return () => window.removeEventListener(OPEN_COVER_PHOTO, onOpen);
  }, [indexMap]);

  // People-shown filter (ADR-0023): include / exclude per cast member.
  const {
    filter: peopleFilter,
    setFilter: setPeopleFilter,
    active: filterActive,
    filteredItems,
    filterItems,
    singledOut: filteredPersonId,
  } = usePeopleFilter(displayItems, cast);
  const toneCounts = useMemo(() => tallyTones(filterItems(baseItems)), [filterItems, baseItems]);

  // Group items by their first set link (for "Group by Set" mode)
  const grouped = useMemo(() => {
    if (!groupBySet) return null;
    const setMap = new Map<string, { setId: string; setTitle: string; items: GalleryItem[] }>();
    const sessionOnly: GalleryItem[] = [];
    for (const item of displayItems) {
      if (item.setLinks && item.setLinks.length > 0) {
        const link = item.setLinks[0];
        if (!setMap.has(link.setId)) {
          setMap.set(link.setId, { setId: link.setId, setTitle: link.setTitle, items: [] });
        }
        setMap.get(link.setId)!.items.push(item);
      } else {
        sessionOnly.push(item);
      }
    }
    return { groups: Array.from(setMap.values()), sessionOnly };
  }, [groupBySet, displayItems]);

  const hasSetLinks = displayItems.some((item) => item.setLinks && item.setLinks.length > 0);

  const handleSetCover = useCallback((mediaItemId: string | null) => {
    setCoverId(mediaItemId);
    if (sessionId) setSessionCover(sessionId, mediaItemId);
  }, [sessionId]);

  // The images in the order the grid draws them — what a Shift range, Select all
  // and Invert run over.
  const visibleOrder = useMemo(() => {
    if (filterActive) return filteredItems.map((it) => it.id);
    if (grouped) return [...grouped.groups.flatMap((g) => g.items), ...grouped.sessionOnly].map((it) => it.id);
    return displayItems.map((it) => it.id);
  }, [filterActive, filteredItems, grouped, displayItems]);

  const deepLinkIndex = deepLinkPhotoId && mounted ? indexMap.get(deepLinkPhotoId) : undefined;
  const openIndex = lightboxIndex ?? deepLinkIndex ?? null;

  const closeLightbox = useCallback(() => {
    setLightboxIndex(null);
    setRateOnOpen(false);
    if (!deepLinkPhotoId) return;
    // Leave the photo in view in the grid and drop ?photo=, so a reload stays here
    const url = new URL(window.location.href);
    url.searchParams.delete("photo");
    window.history.replaceState(window.history.state, "", url);
    const tile = document.querySelector<HTMLElement>(`[data-media-id="${CSS.escape(deepLinkPhotoId)}"]`);
    tile?.scrollIntoView({ block: "center" });
    tile?.focus({ preventScroll: true });
    setDeepLinkPhotoId(null);
  }, [deepLinkPhotoId]);

  const openInLightbox = useCallback(
    (id: string) => {
      const idx = indexMap.get(id);
      if (idx !== undefined) setLightboxIndex(idx);
    },
    [indexMap],
  );
  const {
    selectedIds,
    selectOnly,
    moveBy,
    toggle: handleToggleSelect,
    tileClick: handleTileClick,
    clear: clearSelection,
    selectAll: selectAllVisible,
    invert: invertSelection,
    toggleGroup,
    groupState,
    pruneToVisible,
  } = useGallerySelection({
    visibleOrder,
    onOpen: openInLightbox,
    keyboardEnabled: openIndex === null && !deleteDialogOpen,
    pro: !!rating?.active,
    onEscape: rating?.active ? rating.closePanel : undefined,
  });

  // The panel beside rates what is selected here, and can select photos here
  const publishRating = rating?.publish;
  const registerRating = rating?.register;
  useEffect(() => publishRating?.(localItems, selectedIds), [publishRating, localItems, selectedIds]);
  useEffect(() => {
    registerRating?.({
      select: (ids) => {
        selectOnly(ids);
        if (ids[0]) document.querySelector(`[data-media-id="${CSS.escape(ids[0])}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      },
      move: (delta) => moveBy(delta),
    });
    return () => registerRating?.(null);
  }, [registerRating, selectOnly, moveBy]);

  // A filter change drops what it hides from the selection: a bulk action must
  // never reach an image you can no longer see.
  const handlePeopleFilterChange = useCallback(
    (next: PeopleFilter) => {
      setPeopleFilter(next);
      pruneToVisible(filterItems(displayItems, next).map((it) => it.id));
    },
    [setPeopleFilter, pruneToVisible, filterItems, displayItems],
  );

  const handleDeleteConfirm = useCallback(() => {
    const idsToDelete = Array.from(selectedIds);
    setDeleteDialogOpen(false);
    setLocalItems((prev) => prev.filter((it) => !selectedIds.has(it.id)));
    clearSelection();
    startTransition(async () => {
      await deleteMediaItemsAction(idsToDelete, "", sessionId ?? "");
    });
  }, [selectedIds, sessionId, clearSelection]);

  // Cover art (ADR-0040): a file moved to cover art leaves the grid for the cover
  // slot; the refresh brings the slot up to date
  const handleSetRole = useCallback(
    (mediaItemId: string, role: "PHOTO" | "COVER_ART") => {
      setLocalItems((prev) =>
        role === "COVER_ART"
          ? prev.filter((it) => it.id !== mediaItemId)
          : prev.map((it) => (it.id === mediaItemId ? { ...it, role, artInPhotos: false } : it)),
      );
      startTransition(async () => {
        await setMediaRoleAction([mediaItemId], role);
        router.refresh();
      });
    },
    [router],
  );
  // Color / B&W by hand (ADR-0041) — the photo stays in view under the current tone choice
  const handleSetTone = useCallback(
    (mediaItemId: string, tone: "COLOR" | "MONO" | null) => {
      keepTone([mediaItemId]);
      if (tone) {
        setLocalItems((prev) => prev.map((it) => (it.id === mediaItemId ? { ...it, tone, toneIsManual: true } : it)));
      }
      startTransition(async () => {
        const r = await setMediaToneAction([mediaItemId], tone);
        if (!r.success) toast.error(r.error);
        router.refresh();
      });
    },
    [keepTone, router],
  );
  const handleSetArtInPhotos = useCallback(
    (mediaItemId: string, on: boolean) => {
      if (!on) setLocalItems((prev) => prev.filter((it) => it.id !== mediaItemId));
      startTransition(async () => {
        await setArtInPhotosAction(mediaItemId, on);
        router.refresh();
      });
    },
    [router],
  );
  const handleBulkTone = useCallback(
    (tone: "COLOR" | "MONO") => {
      const ids = Array.from(selectedIds);
      keepTone(ids);
      setLocalItems((prev) => prev.map((it) => (selectedIds.has(it.id) ? { ...it, tone, toneIsManual: true } : it)));
      clearSelection();
      startTransition(async () => {
        const r = await setMediaToneAction(ids, tone);
        const what = tone === "MONO" ? "B&W" : "color";
        if (r.success) toast.success(ids.length === 1 ? `Marked ${what}` : `${ids.length} photos marked ${what}`);
        else toast.error(r.error);
        router.refresh();
      });
    },
    [selectedIds, keepTone, clearSelection, router],
  );

  const handleBulkCoverArt = useCallback(() => {
    const ids = Array.from(selectedIds);
    setLocalItems((prev) => prev.filter((it) => !selectedIds.has(it.id)));
    clearSelection();
    startTransition(async () => {
      const r = await setMediaRoleAction(ids, "COVER_ART");
      if (r.success) toast.success(ids.length === 1 ? "Moved to cover art" : `${ids.length} files moved to cover art`);
      else toast.error(r.error);
      router.refresh();
    });
  }, [selectedIds, clearSelection, router]);

  const handleLightboxDelete = useCallback((id: string) => {
    // The lightbox advances to the next image itself (or closes if it was the last).
    setLocalItems((prev) => prev.filter((it) => it.id !== id));
    startTransition(async () => {
      await deleteMediaItemsAction([id], "", sessionId ?? "");
    });
  }, [sessionId]);

  const hasSelection = selectedIds.size > 0;

  // A filter change drops what it hides from the selection — the panel never rates what you cannot see
  const changeRatedFilter = (f: RatedFilter) => {
    aids.setFilter(f);
    pruneToVisible(filterRated(baseItems, photoIntensity, f).map((it) => it.id));
  };
  const sortSelect = (
    <Select value={sortMode} onValueChange={(v) => setSortMode(v as GallerySortMode)}>
      <SelectTrigger className="h-7 w-[130px] text-xs gap-1">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {GALLERY_SORT_OPTIONS.filter((o) => o.value !== "user" && (o.value !== "level" || photoIntensity)).map((opt) => (
          <SelectItem key={opt.value} value={opt.value} className="text-xs">
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <div ref={containerRef} className="relative">
      {tagFilter && localItems.length > 0 && (
        <GalleryTagFilter
          facets={tagFilter.facets}
          problems={tagFilter.problems}
          shown={displayItems.length}
          total={localItems.length}
        />
      )}
      {/* The Szenen (scene-description S4d) — with the model "description" (the switch day, S4e); in development before it */}
      {(photoIntensity?.catalog.model === "description" || process.env.NODE_ENV === "development") && sessionId && localItems.length > 0 && (
        <SessionSceneStrip sessionId={sessionId} selectedIds={selectedIds} onFilter={(ids) => setSceneFilter(ids ? new Set(ids) : null)}
          onAssigned={() => { clearSelection(); router.refresh(); }} max={photoIntensity?.catalog.max} />
      )}
      {/* Toolbar */}
      {localItems.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {hasSelection ? (
            <>
              {aids.active && <RatedFilterControl value={aids.filter} onChange={changeRatedFilter} />}
              {aids.active && sortSelect}
              <span className="text-sm text-muted-foreground" aria-live="polite">
                {selectedIds.size} of {visibleOrder.length} selected
              </span>
              {selectedIds.size < visibleOrder.length && (
                <Button variant="ghost" size="sm" className="gap-1.5" onClick={selectAllVisible} title="Select all (Ctrl+A)">
                  <CheckSquare size={14} />
                  Select all
                </Button>
              )}
              <Button variant="ghost" size="sm" className="gap-1.5" onClick={invertSelection}>
                <ArrowLeftRight size={14} />
                Invert
              </Button>
              <Button variant="destructive" size="sm" className="gap-1.5" onClick={() => setDeleteDialogOpen(true)}>
                <Trash2 size={14} />
                Delete
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={handleBulkCoverArt}
                title="The publisher's cover, not photos of the session: move to the cover slot"
              >
                <BookImage size={14} />
                Cover art
              </Button>
              <ToneMarkButtons onMark={handleBulkTone} />
              {composeHref && <ComposeEntryLink href={composeHref} photoId={displayItems.find((it) => selectedIds.has(it.id))?.id} />}
              <BulkTagControls
                entityType="MEDIA_ITEM"
                entityIds={[...selectedIds]}
                onApplied={(change) => setLocalItems((prev) => applyTagChangeToItems(prev, change))}
                hotkeysEnabled={openIndex === null && !deleteDialogOpen}
              />
              {photoIntensity && !rating?.active && <BulkActEvidence intensity={photoIntensity} items={displayItems.filter((it) => selectedIds.has(it.id))} />}
              {cast && cast.length > 0 && (
                <BulkPeopleShownControl
                  cast={cast}
                  selectedIds={[...selectedIds]}
                  onApplied={(pid, mode) => {
                    const apply = (it: GalleryItem): GalleryItem =>
                      selectedIds.has(it.id) ? applyBulkShown(it, pid, mode) : it;
                    setLocalItems((prev) => prev.map(apply));
                    // Images the change moved out of the filtered view leave the selection too.
                    if (filterActive) pruneToVisible(filterItems(displayItems.map(apply)).map((it) => it.id));
                  }}
                />
              )}
              <Button variant="ghost" size="sm" className="gap-1.5" onClick={clearSelection} title="Clear selection (Esc)">
                <X size={14} />
                Clear
              </Button>
            </>
          ) : (
            <div className="flex w-full items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5"
                onClick={selectAllVisible}
                title="Select all visible images (Ctrl+A) · Shift+click selects a range"
              >
                <CheckSquare size={14} />
                Select all
              </Button>
              <div className="ml-auto" />
              {hasSetLinks && (
                <button
                  type="button"
                  onClick={() => {
                    setGroupStored(groupBySet ? "false" : "true");
                  }}
                  title={groupBySet ? "Show flat" : "Group by Set"}
                  className={`flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                    groupBySet
                      ? "border-entity-session/40 bg-entity-session/15 text-entity-session"
                      : "border-white/15 bg-card/60 text-muted-foreground hover:border-entity-session/30 hover:bg-entity-session/10 hover:text-entity-session"
                  }`}
                >
                  <Layers size={14} />
                </button>
              )}
              {aids.active && <RatedFilterControl value={aids.filter} onChange={changeRatedFilter} />}
              {sortSelect}
            </div>
          )}
        </div>
      )}

      {/* Color / B&W (ADR-0041) — only when the session holds both */}
      {(toneAvailable || (composeHref && displayItems.length > 0)) && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {toneAvailable && <ToneFilterPill value={tone} counts={toneCounts} onChange={setTone} />}
          {composeHref && displayItems.length > 0 && <ComposeEntryLink href={composeHref} className="ml-auto" />}
        </div>
      )}
      {/* People-shown filter (ADR-0023) — only when the session has ≥2 contributors */}
      {cast && cast.length >= 2 && displayItems.length > 0 && (
        <PeopleFilterBar
          cast={cast}
          items={displayItems}
          visibleItems={filteredItems}
          filter={peopleFilter}
          onChange={handlePeopleFilterChange}
        />
      )}

      {displayItems.length === 0 ? (
        <p className="text-sm italic text-muted-foreground/70">No media items in this session.</p>
      ) : filterActive ? (
        filteredItems.length > 0 ? (
          <JustifiedGrid
            tileBadge={aids.tileBadge}
            tileDim={aids.tileDim}
            items={filteredItems}
            selectable
            selectedIds={selectedIds}
            onToggleSelect={handleToggleSelect}
            onSelect={handleTileClick}
            showOpenButton
            onOpen={(id) => {
              const idx = indexMap.get(id);
              if (idx !== undefined) setLightboxIndex(idx);
            }}
          />
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No images match this combination of people.
          </p>
        )
      ) : grouped ? (
        <div className="space-y-6">
          {grouped.groups.map((group) => (
            <div key={group.setId}>
              <div className="mb-2 flex items-center gap-2 border-b border-white/10 pb-1.5">
                <GroupSelectToggle
                  state={groupState(group.items.map((it) => it.id))}
                  label={group.setTitle}
                  onToggle={() => toggleGroup(group.items.map((it) => it.id))}
                />
                <Layers size={12} className="text-entity-session/60 shrink-0" />
                <Link
                  href={`/sets/${group.setId}`}
                  className="text-sm font-medium text-foreground/80 hover:text-entity-set transition-colors"
                >
                  {group.setTitle}
                </Link>
                <span className="text-xs text-muted-foreground">{group.items.length}</span>
              </div>
              <JustifiedGrid
                tileBadge={aids.tileBadge}
            tileDim={aids.tileDim}
                items={group.items}
                selectable
                selectedIds={selectedIds}
                onToggleSelect={handleToggleSelect}
            onSelect={handleTileClick}
            showOpenButton
                onOpen={(id) => {
                  const idx = indexMap.get(id);
                  if (idx !== undefined) setLightboxIndex(idx);
                }}
              />
            </div>
          ))}
          {grouped.sessionOnly.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-2 border-b border-white/10 pb-1.5">
                <GroupSelectToggle
                  state={groupState(grouped.sessionOnly.map((it) => it.id))}
                  label="Session only"
                  onToggle={() => toggleGroup(grouped.sessionOnly.map((it) => it.id))}
                />
                <Layers size={12} className="text-muted-foreground/50 shrink-0" />
                <span className="text-sm font-medium text-muted-foreground">Session only</span>
                <span className="text-xs text-muted-foreground">{grouped.sessionOnly.length}</span>
              </div>
              <JustifiedGrid
                tileBadge={aids.tileBadge}
            tileDim={aids.tileDim}
                items={grouped.sessionOnly}
                selectable
                selectedIds={selectedIds}
                onToggleSelect={handleToggleSelect}
            onSelect={handleTileClick}
            showOpenButton
                onOpen={(id) => {
                  const idx = indexMap.get(id);
                  if (idx !== undefined) setLightboxIndex(idx);
                }}
              />
            </div>
          )}
        </div>
      ) : (
        <JustifiedGrid
          tileBadge={aids.tileBadge}
            tileDim={aids.tileDim}
          items={displayItems}
          selectable
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
            onSelect={handleTileClick}
            showOpenButton
          onOpen={(id) => {
            const idx = indexMap.get(id);
            if (idx !== undefined) setLightboxIndex(idx);
          }}
        />
      )}

      {/* Headless upload engine */}
      {sessionId && (
        <BatchUploadZone
          sessionId={sessionId}
          hideDropzone
          addFilesRef={addFilesRef}
        />
      )}

      {/* Drag-anywhere overlay */}
      {isDragOver && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-2xl border-2 border-dashed border-entity-session/50 bg-entity-session/5 backdrop-blur-[2px] transition-all">
          <div className="flex flex-col items-center gap-2">
            <Upload size={28} className="text-entity-session/60" />
            <p className="text-sm font-medium text-entity-session/80">Drop to upload</p>
          </div>
        </div>
      )}

      {/* Delete confirmation dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {selectedIds.size} {selectedIds.size === 1 ? "item" : "items"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the {selectedIds.size === 1 ? "file" : "files"} and all
              associated metadata. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              variant="destructive"
            >
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {openIndex !== null && (
        <GalleryLightbox
          composeHref={composeHref}
          items={displayItems}
          initialIndex={openIndex}
          initialMarkedIds={[...selectedIds]}
          onClose={closeLightbox}
          onSetCover={handleSetCover}
          coverMediaItemId={coverId}
          onSetRole={handleSetRole}
          onSetArtInPhotos={handleSetArtInPhotos}
          onSetTone={handleSetTone}
          onFindSimilar={(mediaItemId) => window.open(`/media/similar?id=${mediaItemId}`, "_blank")}
          onDelete={handleLightboxDelete}
          sessionId={sessionId}
          productionContext={productionContext}
          collectionContext={collectionContext}
          cast={cast}
          photoIntensity={photoIntensity}
          openRatePanel={!!rating?.active || rateOnOpen}
          onHiddenPersonsChange={(id, hidden) =>
            setLocalItems((prev) =>
              prev.map((it) => (it.id === id ? { ...it, hiddenPersonIds: hidden } : it)),
            )
          }
          onShownSupportChange={(id, shown, focus) =>
            setLocalItems((prev) =>
              prev.map((it) => (it.id === id ? { ...it, shownSupportIds: shown, focusSupportIds: focus } : it)),
            )
          }
          focusPersonId={filteredPersonId}
          onBackgroundPersonsChange={(id, background, hidden) =>
            setLocalItems((prev) =>
              prev.map((it) => (it.id === id ? { ...it, backgroundPersonIds: background, hiddenPersonIds: hidden } : it)),
            )
          }
        />
      )}
    </div>
  );
}

/** Compact upload button for use in section card headers — self-contained, finds file input on click */
export function SessionUploadButton() {
  return (
    <button
      type="button"
      onClick={() => {
        const input = document.querySelector<HTMLInputElement>(
          'input[type="file"][accept*="image"]',
        );
        input?.click();
      }}
      className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-card/60 text-muted-foreground transition-all hover:border-entity-session/30 hover:bg-entity-session/10 hover:text-entity-session focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label="Upload photos"
      title="Upload photos"
    >
      <Plus size={14} />
    </button>
  );
}
