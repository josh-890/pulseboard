"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { OPEN_COVER_PHOTO, type OpenCoverDetail } from "@/lib/cover-viewer";
import { useRouter } from "next/navigation";
import {
  CheckSquare,
  Clapperboard,
  Film,
  FolderSearch,
  GripVertical,
  Loader2,
  Unlink,
  Plus,
  Scissors,
  Search,
  Trash2,
  Upload,
  X,
  ArrowLeftRight,
  BookImage,
} from "lucide-react";
import { toast } from "sonner";
import { JustifiedGrid } from "@/components/gallery/justified-grid";
import { BulkPeopleShownControl } from "@/components/gallery/bulk-people-shown";
import { applyBulkShown } from "@/lib/image-shown";
import { BulkTagControls, GalleryTagFilter } from "@/components/tags";
import { SessionSceneStrip } from "@/components/sessions/session-scene-strip";
import type { TagFacetGroup } from "@/lib/services/tag-filter-service";
import { applyTagChangeToItems } from "@/lib/gallery-tag-update";
import { GroupSelectToggle } from "@/components/gallery/group-select-toggle";
import { PeopleFilterBar } from "@/components/gallery/people-filter-bar";
import { ToneFilterPill } from "@/components/gallery/tone-filter-pill";
import { ToneMarkButtons } from "@/components/gallery/tone-mark-buttons";
import { ComposeEntryLink } from "@/components/composer/compose-entry-link";
import { tallyTones, useToneFilter } from "@/lib/hooks/use-tone-filter";
import { SortableGallery } from "@/components/gallery/sortable-gallery";
import { GalleryLightbox } from "@/components/gallery/gallery-lightbox";
import type { CollectionContext, ProductionContext } from "@/components/gallery/gallery-lightbox";
import { BatchUploadZone } from "@/components/media/batch-upload-zone";
import { MediaPickerSheet } from "@/components/sets/media-picker-sheet";
import { SessionStatusBadge } from "@/components/sessions/session-status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  setSetCover,
  deleteSetMediaAction,
  removeMediaFromSetAction,
  reorderSetMediaAction,
  splitMediaToSessionAction,
} from "@/lib/actions/set-actions";
import { searchSessionsAction, createSession } from "@/lib/actions/session-actions";
import { copyMediaItemToReferenceAction, setArtInPhotosAction, setMediaRoleAction, setMediaToneAction } from "@/lib/actions/media-actions";
import type { ReferenceCopyTarget } from "@/components/gallery/gallery-lightbox";
import type { GalleryItem } from "@/lib/types";
import type { GalleryCastMember } from "@/lib/types/gallery";
import type { SessionStatus } from "@/lib/types";
import { applyGallerySort, GALLERY_SORT_OPTIONS } from "@/lib/gallery-sort";
import type { PeopleFilter } from "@/lib/gallery-people-filter";
import { useGallerySelection } from "@/lib/hooks/use-gallery-selection";
import { usePeopleFilter } from "@/lib/hooks/use-people-filter";
import type { GallerySortMode } from "@/lib/gallery-sort";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useStoredValue } from "@/lib/hooks/use-stored-value";
import { usePhotoIntensity } from "@/components/intensity/use-photo-intensity";
import { BulkActEvidence } from "@/components/intensity/bulk-act-evidence";
import { useRating } from "@/components/intensity/rating-context";
import { filterRated, RatedFilterControl, sortByLevel, useRatingAids, type RatedFilter } from "@/components/intensity/use-rating-aids";
import type { PhotoIntensityData } from "@/components/intensity/photo-intensity";

type ClipGroup = {
  ref: string | null;
  items: GalleryItem[];
};

type SessionGroup = {
  sessionId: string | null;
  sessionName: string;
  sessionDate: Date | null;
  isPrimary: boolean;
  items: GalleryItem[];
};

type SessionLink = {
  sessionId: string;
  sessionName: string;
  sessionDate: Date | null;
  isPrimary: boolean;
};

type SplitSearchResult = {
  id: string;
  name: string;
  status: SessionStatus;
  date: Date | null;
  datePrecision: string;
  _count: {
    mediaItems: number;
    contributions: number;
    setSessionLinks: number;
  };
};

type SetDetailGalleryProps = {
  items: GalleryItem[];
  entityId: string;
  primarySessionId?: string;
  coverMediaItemId?: string | null;
  productionContext?: ProductionContext;
  setType?: "photo" | "video";
  isCompilation?: boolean;
  sessionLinks?: SessionLink[];
  // Feeds the lightbox's "Copy to reference session" picker. One entry per
  // SetParticipant; referenceSessionId is null when that participant hasn't
  // had a reference session created yet (greyed out in the picker).
  copyToReferenceTargets?: Array<{
    personId: string;
    name: string;
    referenceSessionId: string | null;
  }>;
  // Per-image "people shown" cast directory (ADR-0023).
  cast?: GalleryCastMember[];
  /** ADR-0033 tag filter: facets for the panel, and the matching image ids (null = no filter) */
  tagFilter?: { facets: TagFacetGroup[]; matchIds: string[] | null; problems: string[] };
  /** `?photo=` — the way back from favorites / collections: open the viewer on it */
  initialPhotoId?: string | null;
  /** ADR-0042: the tag workbench — absent where the tenant has no Composer */
  composeHref?: string;
  /** ADR-0036 (2026-11-28): rate an act on a photo in the viewer — ticked and linked in one step */
  photoIntensity?: PhotoIntensityData;
};

const noSubscribe = () => () => {};

export function SetDetailGallery({
  items: initialItems,
  entityId,
  primarySessionId,
  coverMediaItemId: initialCoverId,
  productionContext,
  setType,
  isCompilation = false,
  sessionLinks,
  copyToReferenceTargets,
  cast,
  tagFilter,
  initialPhotoId,
  composeHref,
  photoIntensity: photoIntensityData,
}: SetDetailGalleryProps) {
  const router = useRouter();
  // Beside the intensity panel the gallery shares the panel's copy (2026-12-02, U2)
  const rating = useRating();
  const ownIntensity = usePhotoIntensity(rating ? undefined : photoIntensityData, { cast: cast ?? [], sessionId: primarySessionId });
  const photoIntensity = rating?.intensity ?? ownIntensity;
  // A rated photo shows its level on the tile, its acts on hover (2026-11-28)
  const [coverId, setCoverId] = useState(initialCoverId ?? null);
  const [localItems, setLocalItems] = useState(initialItems);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  // The photo asked for by ?photo= — open until the viewer is closed. The viewer
  // portals into document.body, so it opens only once mounted on the client.
  const [deepLinkPhotoId, setDeepLinkPhotoId] = useState(initialPhotoId ?? null);
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [collections, setCollections] = useState<{ id: string; name: string }[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [isGroupBySession, setIsGroupBySession] = useState(false);
  const [sortMode, setSortMode] = useStoredValue<GallerySortMode>("gallery_sort_set", "user");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  // Split-to-Session dialog state
  const [splitDialogOpen, setSplitDialogOpen] = useState(false);
  const [splitQuery, setSplitQuery] = useState("");
  const [splitResults, setSplitResults] = useState<SplitSearchResult[]>([]);
  const [splitSearching, setSplitSearching] = useState(false);
  const [splitSelected, setSplitSelected] = useState<SplitSearchResult | null>(null);
  const [splitExecuting, setSplitExecuting] = useState(false);

  // Split dialog: "create new" mode
  const [splitMode, setSplitMode] = useState<"search" | "create">("search");
  const [newSessionName, setNewSessionName] = useState("");

  const [, startTransition] = useTransition();
  const dragCounterRef = useRef(0);
  const addFilesRef = useRef<((files: FileList | File[]) => void) | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const splitDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync local items when server re-renders with new data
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

  // Split dialog: debounced session search
  useEffect(() => {
    if (!splitDialogOpen || !splitQuery.trim()) {
      setSplitResults([]);
      return;
    }
    if (splitDebounceRef.current) clearTimeout(splitDebounceRef.current);
    splitDebounceRef.current = setTimeout(async () => {
      setSplitSearching(true);
      const res = await searchSessionsAction(splitQuery);
      setSplitResults(res.filter((r) => r.id !== primarySessionId));
      setSplitSearching(false);
    }, 300);
    return () => {
      if (splitDebounceRef.current) clearTimeout(splitDebounceRef.current);
    };
  }, [splitQuery, splitDialogOpen, primarySessionId]);

  // Reset split dialog state when closed
  useEffect(() => {
    if (!splitDialogOpen) {
      setSplitQuery("");
      setSplitResults([]);
      setSplitSelected(null);
      setSplitMode("search");
      setNewSessionName("");
    }
  }, [splitDialogOpen]);

  // Merge cover flag into local items, then apply sort
  // The tag filter narrows the base list, so every view (flat, by session, by
  // clip, people filter) shows only matching images.
  const tagMatchSet = useMemo(() => (tagFilter?.matchIds ? new Set(tagFilter.matchIds) : null), [tagFilter]);
  // a Szene chosen in the strip (2026-12-16 — the Szenen in the set view too): only its photos
  const [sceneFilter, setSceneFilter] = useState<Set<string> | null>(null);
  const baseItems = useMemo(
    () =>
      applyGallerySort(
        localItems
          .filter((item) => (!tagMatchSet || tagMatchSet.has(item.id)) && (!sceneFilter || sceneFilter.has(item.id)))
          .map((item) => ({ ...item, isCover: item.id === coverId })),
        sortMode,
      ),
    [localItems, coverId, sortMode, tagMatchSet, sceneFilter],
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
  const ratedItems = useMemo(() => {
    const kept = filterRated(baseItems, photoIntensity, ratedFilter);
    return sortMode === "level" ? sortByLevel(kept, photoIntensity) : kept;
  }, [baseItems, photoIntensity, ratedFilter, sortMode]);
  // Color / B&W (ADR-0041) narrows the base list the same way
  const { tone, setTone, keep: keepTone, available: toneAvailable, items } = useToneFilter(ratedItems, isReordering);

  const indexMap = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((item, i) => map.set(item.id, i));
    return map;
  }, [items]);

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

  // Per-image "people shown" filter (ADR-0023): include / exclude per cast member.
  const {
    filter: peopleFilter,
    setFilter: setPeopleFilter,
    active: filterActive,
    filteredItems: gridItems,
    filterItems,
    singledOut: filteredPersonId,
  } = usePeopleFilter(items, cast);
  const toneCounts = useMemo(() => tallyTones(filterItems(baseItems)), [filterItems, baseItems]);

  // the sessions of the set's photos — each has its Szenen
  const sceneSessions = useMemo(() => [...new Set([...(sessionLinks ?? []).map((l) => l.sessionId), ...localItems.map((i) => i.sessionId).filter((id): id is string => !!id)])], [sessionLinks, localItems]);

  // True when gallery items actually span multiple sessions (drives "Group by session" visibility)
  const hasMultipleSessions = useMemo(() => {
    const ids = new Set(items.map((i) => i.sessionId).filter((id): id is string => !!id));
    return ids.size > 1;
  }, [items]);

  // For video sets: group items by sourceVideoRef, sorted by timecode within each group
  const isVideoSet = setType === "video";
  const clipGroups = useMemo<ClipGroup[]>(() => {
    if (!isVideoSet) return [];
    const hasAnyRef = items.some((i) => i.sourceVideoRef);
    if (!hasAnyRef) return [{ ref: null, items: [...items] }];

    const groupMap = new Map<string, GalleryItem[]>();
    const ungrouped: GalleryItem[] = [];
    for (const item of items) {
      if (item.sourceVideoRef) {
        const group = groupMap.get(item.sourceVideoRef) ?? [];
        group.push(item);
        groupMap.set(item.sourceVideoRef, group);
      } else {
        ungrouped.push(item);
      }
    }
    const groups: ClipGroup[] = [];
    for (const [ref, groupItems] of groupMap) {
      const sorted = [...groupItems].sort(
        (a, b) => (a.sourceTimecodeMs ?? Infinity) - (b.sourceTimecodeMs ?? Infinity),
      );
      groups.push({ ref, items: sorted });
    }
    if (ungrouped.length > 0) groups.push({ ref: null, items: ungrouped });
    return groups;
  }, [isVideoSet, items]);

  // Session-grouped view for any set with multi-session media (only when sortMode === "user")
  const sessionGroups = useMemo<SessionGroup[]>(() => {
    if (!isGroupBySession || sortMode !== "user") return [];

    const sessionInfoMap = new Map<string, SessionLink>(
      (sessionLinks ?? []).map((l) => [l.sessionId, l]),
    );

    const groupMap = new Map<string, GalleryItem[]>();
    const ungrouped: GalleryItem[] = [];
    for (const item of items) {
      if (item.sessionId) {
        const group = groupMap.get(item.sessionId) ?? [];
        group.push(item);
        groupMap.set(item.sessionId, group);
      } else {
        ungrouped.push(item);
      }
    }

    const groups: SessionGroup[] = [];
    for (const [sessionId, groupItems] of groupMap) {
      const info = sessionInfoMap.get(sessionId);
      groups.push({
        sessionId,
        sessionName: info?.sessionName ?? groupItems[0]?.sessionName ?? "Unknown Session",
        sessionDate: info?.sessionDate ?? null,
        isPrimary: info?.isPrimary ?? false,
        items: groupItems,
      });
    }

    // Sort by date ascending (oldest first); undated sessions go last
    groups.sort((a, b) => {
      if (a.sessionDate && b.sessionDate) {
        return a.sessionDate.getTime() - b.sessionDate.getTime();
      }
      if (a.sessionDate && !b.sessionDate) return -1;
      if (!a.sessionDate && b.sessionDate) return 1;
      return 0;
    });

    if (ungrouped.length > 0) {
      groups.push({
        sessionId: null,
        sessionName: "Unassigned",
        sessionDate: null,
        isPrimary: false,
        items: ungrouped,
      });
    }

    return groups;
  }, [isGroupBySession, sortMode, sessionLinks, items]);

  const showSessionGroups = isGroupBySession && sortMode === "user" && sessionGroups.length > 0;

  // The images in the order the grid draws them — what a Shift range, Select all
  // and Invert run over. Nothing is selectable while reordering.
  const visibleItems = useMemo<GalleryItem[]>(() => {
    if (filterActive) return gridItems;
    if (isReordering) return [];
    if (isVideoSet && clipGroups.length > 0) return clipGroups.flatMap((g) => g.items);
    if (showSessionGroups) return sessionGroups.flatMap((g) => g.items);
    return items;
  }, [filterActive, gridItems, isReordering, isVideoSet, clipGroups, showSessionGroups, sessionGroups, items]);
  const visibleOrder = useMemo(() => visibleItems.map((it) => it.id), [visibleItems]);

  const openInLightbox = useCallback(
    (id: string) => {
      const idx = indexMap.get(id);
      if (idx !== undefined) setLightboxIndex(idx);
    },
    [indexMap],
  );
  const selection = useGallerySelection({
    visibleOrder,
    onOpen: openInLightbox,
    keyboardEnabled:
      openIndex === null && !deleteDialogOpen && !splitDialogOpen && !pickerOpen && !isReordering,
    pro: !!rating?.active && !isReordering,
    onEscape: rating?.active ? rating.closePanel : undefined,
  });
  const {
    selectedIds,
    toggle: handleToggleSelect,
    tileClick: handleTileClick,
    clear: clearSelection,
    selectAll: selectAllVisible,
    invert: invertSelection,
    toggleGroup,
    groupState,
    pruneToVisible,
  } = selection;

  // The panel beside rates what is selected here, and can select photos here
  const publishRating = rating?.publish;
  const registerRating = rating?.register;
  const selectOnly = selection.selectOnly;
  const moveBy = selection.moveBy;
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
      pruneToVisible(filterItems(items, next).map((it) => it.id));
    },
    [setPeopleFilter, pruneToVisible, filterItems, items],
  );

  const handleSetCover = useCallback(
    (mediaItemId: string | null) => {
      setCoverId(mediaItemId);
      setSetCover(entityId, mediaItemId);
    },
    [entityId],
  );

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

  const handleDeleteConfirm = useCallback(() => {
    const idsToDelete = Array.from(selectedIds);
    setDeleteDialogOpen(false);
    setLocalItems((prev) => prev.filter((it) => !selectedIds.has(it.id)));
    clearSelection();
    startTransition(async () => {
      await deleteSetMediaAction(entityId, primarySessionId ?? "", idsToDelete);
    });
  }, [selectedIds, entityId, primarySessionId, clearSelection]);

  const handleLightboxDelete = useCallback(
    (id: string) => {
      // The lightbox advances to the next image itself (or closes if it was the last);
      // just drop the item from the grid + run the delete.
      setLocalItems((prev) => prev.filter((it) => it.id !== id));
      startTransition(async () => {
        const result = await deleteSetMediaAction(entityId, primarySessionId ?? "", [id]);
        if (!result.success) {
          toast.error(result.error ?? "Failed to delete item");
          router.refresh();
        }
      });
    },
    [entityId, primarySessionId, router],
  );

  const handleRemoveFromSet = useCallback(() => {
    const idsToRemove = Array.from(selectedIds);
    setLocalItems((prev) => prev.filter((it) => !selectedIds.has(it.id)));
    clearSelection();
    startTransition(async () => {
      const result = await removeMediaFromSetAction(entityId, idsToRemove);
      if (!result.success) toast.error(result.error ?? "Failed to remove from set");
    });
  }, [selectedIds, entityId, clearSelection]);

  const handleReorder = useCallback(
    (orderedIds: string[]) => {
      const idSet = new Map(localItems.map((it) => [it.id, it]));
      setLocalItems(
        orderedIds
          .map((id) => idSet.get(id))
          .filter((it): it is GalleryItem => it !== undefined),
      );
      startTransition(async () => {
        await reorderSetMediaAction(entityId, orderedIds);
      });
    },
    [localItems, entityId],
  );

  const handleSortChange = useCallback((mode: GallerySortMode) => {
    setSortMode(mode);
    if (mode !== "user") setIsReordering(false);
  }, [setSortMode]);

  async function handleSplit() {
    if (!splitSelected) return;
    setSplitExecuting(true);
    const result = await splitMediaToSessionAction(
      entityId,
      primarySessionId ?? "",
      Array.from(selectedIds),
      splitSelected.id,
    );
    setSplitExecuting(false);

    if (result.success) {
      toast.success(
        `Moved ${selectedIds.size} photo${selectedIds.size !== 1 ? "s" : ""} to "${splitSelected.name}"`,
      );
      setSplitDialogOpen(false);
      clearSelection();
    } else {
      toast.error(result.error ?? "Failed to move photos");
    }
  }

  const collectionContext = useMemo<CollectionContext | undefined>(
    () => (collections.length > 0 ? { collections } : undefined),
    [collections],
  );

  const hasSelection = selectedIds.size > 0;

  // A filter change drops what it hides from the selection — the panel never rates what you cannot see
  const changeRatedFilter = (f: RatedFilter) => {
    aids.setFilter(f);
    pruneToVisible(filterRated(baseItems, photoIntensity, f).map((it) => it.id));
  };
  const sortSelect = (
    <Select value={sortMode} onValueChange={handleSortChange}>
      <SelectTrigger className="h-7 w-[130px] text-xs gap-1 ml-auto">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {GALLERY_SORT_OPTIONS.filter((opt) => opt.value !== "level" || photoIntensity).map((opt) => (
          <SelectItem key={opt.value} value={opt.value} className="text-xs">
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <div ref={containerRef} className="relative">
      {tagFilter && !isReordering && (
        <GalleryTagFilter
          facets={tagFilter.facets}
          problems={tagFilter.problems}
          shown={items.length}
          total={localItems.length}
        />
      )}
      {/* The Szenen of the set's sessions (2026-12-16 — the user rates in the set view): the same strip as on the session */}
      {(photoIntensity?.catalog.model === "description" || process.env.NODE_ENV === "development") && !isReordering && sceneSessions.map((sid) => (
        <div key={sid}>
          {sceneSessions.length > 1 && <p className="mb-1 text-[11px] text-muted-foreground">Session {(sessionLinks ?? []).find((l) => l.sessionId === sid)?.sessionName ?? sid}</p>}
          <SessionSceneStrip sessionId={sid} selectedIds={selectedIds} onFilter={(ids) => setSceneFilter(ids ? new Set(ids) : null)}
            onAssigned={() => { clearSelection(); router.refresh(); }} max={photoIntensity?.catalog.max} />
        </div>
      ))}
      {/* Color / B&W (ADR-0041) — only when the set holds both */}
      {(toneAvailable || composeHref) && !isReordering && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {toneAvailable && <ToneFilterPill value={tone} counts={toneCounts} onChange={setTone} />}
          {composeHref && <ComposeEntryLink href={composeHref} className="ml-auto" />}
        </div>
      )}
      {/* People-shown filter (ADR-0023) — only when the set has ≥2 cast members */}
      {cast && cast.length >= 2 && !isReordering && (
        <PeopleFilterBar
          cast={cast}
          items={items}
          visibleItems={gridItems}
          filter={peopleFilter}
          onChange={handlePeopleFilterChange}
        />
      )}

      {/* When a person filter is active, show a single flat grid of matching images. */}
      {filterActive ? (
        gridItems.length > 0 ? (
          <JustifiedGrid
            tileBadge={aids.tileBadge}
            tileDim={aids.tileDim}
            items={gridItems}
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
      ) : (
        items.length > 0 &&
        (isReordering ? (
          <SortableGallery
            items={items}
            onReorder={handleReorder}
            onOpen={(id) => {
              const idx = indexMap.get(id);
              if (idx !== undefined) setLightboxIndex(idx);
            }}
          />
        ) : isVideoSet && clipGroups.length > 0 ? (
          clipGroups.map((group) => (
            <div key={group.ref ?? "__ungrouped"} className="mb-6">
              <div className="mb-2 flex items-center gap-2">
                <GroupSelectToggle
                  state={groupState(group.items.map((it) => it.id))}
                  label={group.ref ?? "No clip name"}
                  onToggle={() => toggleGroup(group.items.map((it) => it.id))}
                />
                <Film size={13} className="text-violet-400 shrink-0" />
                <span className="text-xs font-medium text-muted-foreground truncate">
                  {group.ref ?? "No clip name"}
                </span>
                <span className="text-xs text-muted-foreground/60 shrink-0">
                  ({group.items.length} {group.items.length === 1 ? "frame" : "frames"})
                </span>
                <div className="flex-1 h-px bg-white/10" />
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
          ))
        ) : showSessionGroups ? (
          sessionGroups.map((group) => (
            <div key={group.sessionId ?? "__unassigned"} className="mb-6">
              <div className="mb-2 flex items-center gap-2">
                <GroupSelectToggle
                  state={groupState(group.items.map((it) => it.id))}
                  label={group.sessionName}
                  onToggle={() => toggleGroup(group.items.map((it) => it.id))}
                />
                <Clapperboard size={13} className="text-sky-400 shrink-0" />
                <span className="text-xs font-medium text-muted-foreground truncate">
                  {group.sessionName}
                  {group.isPrimary && (
                    <span className="ml-1 text-muted-foreground/50">(host)</span>
                  )}
                </span>
                <span className="text-xs text-muted-foreground/60 shrink-0">
                  · {group.items.length} {group.items.length === 1 ? "photo" : "photos"}
                </span>
                <div className="flex-1 h-px bg-white/10" />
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
          ))
        ) : (
          <JustifiedGrid
            tileBadge={aids.tileBadge}
            tileDim={aids.tileDim}
            items={items}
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
        )))}

      {/* Action bar */}
      <div className="mt-3 flex items-center gap-2 flex-wrap">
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
            <Button
              variant="destructive"
              size="sm"
              className="gap-1.5"
              onClick={() => setDeleteDialogOpen(true)}
            >
              <Trash2 size={14} />
              Delete
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={handleRemoveFromSet}
              title="Remove from this set without deleting the media"
            >
              <Unlink size={14} />
              Remove from set
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={handleBulkCoverArt}
              title="The publisher's cover, not photos of the set: move to the cover slot"
            >
              <BookImage size={14} />
              Cover art
            </Button>
            <ToneMarkButtons onMark={handleBulkTone} />
            {composeHref && <ComposeEntryLink href={composeHref} photoId={items.find((it) => selectedIds.has(it.id))?.id} />}
            {isCompilation && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setSplitDialogOpen(true)}
              >
                <Scissors size={14} />
                Split to Session
              </Button>
            )}
            <BulkTagControls
              entityType="MEDIA_ITEM"
              entityIds={[...selectedIds]}
              onApplied={(change) => setLocalItems((prev) => applyTagChangeToItems(prev, change))}
              hotkeysEnabled={openIndex === null && !deleteDialogOpen && !splitDialogOpen && !pickerOpen && !isReordering}
            />
            {photoIntensity && !rating?.active && <BulkActEvidence intensity={photoIntensity} items={localItems.filter((it) => selectedIds.has(it.id))} />}
            {cast && cast.length > 0 && (
              <BulkPeopleShownControl
                cast={cast}
                selectedIds={[...selectedIds]}
                onApplied={(pid, mode) => {
                  const apply = (it: GalleryItem): GalleryItem =>
                    selectedIds.has(it.id) ? applyBulkShown(it, pid, mode) : it;
                  setLocalItems((prev) => prev.map(apply));
                  // Images the change moved out of the filtered view leave the
                  // selection with it (e.g. "A + B" → hide B → they are now "A alone").
                  if (filterActive) pruneToVisible(filterItems(items.map(apply)).map((it) => it.id));
                }}
              />
            )}
            <Button variant="ghost" size="sm" className="gap-1.5" onClick={clearSelection} title="Clear selection (Esc)">
              <X size={14} />
              Clear
            </Button>
          </>
        ) : (
          <>
            {primarySessionId && !isReordering && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => {
                  const input = document.querySelector<HTMLInputElement>(
                    'input[type="file"][accept*="image"]',
                  );
                  input?.click();
                }}
              >
                <Plus size={14} />
                Upload
              </Button>
            )}
            {!isReordering && visibleOrder.length > 0 && (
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
            )}
            {!isReordering && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setPickerOpen(true)}
              >
                <FolderSearch size={14} />
                Browse & Add
              </Button>
            )}
            {hasMultipleSessions && !isReordering && !isVideoSet && (
              <Button
                variant={showSessionGroups ? "secondary" : "outline"}
                size="sm"
                className="gap-1.5"
                onClick={() => {
                  if (sortMode !== "user") handleSortChange("user");
                  setIsGroupBySession((v) => !v);
                }}
              >
                <Clapperboard size={14} />
                Group by session
              </Button>
            )}
            {aids.active && <RatedFilterControl value={aids.filter} onChange={changeRatedFilter} />}
            {sortSelect}
            {/* Reordering a tag-filtered subset would re-sort only what is visible */}
            {items.length > 1 && sortMode === "user" && !tagMatchSet && (
              <Button
                variant={isReordering ? "default" : "outline"}
                size="sm"
                className="gap-1.5"
                onClick={() => setIsReordering((v) => !v)}
              >
                <GripVertical size={14} />
                {isReordering ? "Done" : "Reorder"}
              </Button>
            )}
          </>
        )}
      </div>

      {/* Headless upload engine */}
      {primarySessionId && (
        <BatchUploadZone
          sessionId={primarySessionId}
          setId={entityId}
          hideDropzone
          addFilesRef={addFilesRef}
          videoSetMode={isVideoSet}
        />
      )}

      {/* Drag-anywhere overlay */}
      {isDragOver && !isReordering && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-2xl border-2 border-dashed border-entity-set/50 bg-entity-set/5 backdrop-blur-[2px] transition-all">
          <div className="flex flex-col items-center gap-2">
            <Upload size={28} className="text-entity-set/60" />
            <p className="text-sm font-medium text-entity-set/80">Drop to upload</p>
          </div>
        </div>
      )}

      <MediaPickerSheet
        setId={entityId}
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        sessionLinks={sessionLinks?.map((l) => ({ sessionId: l.sessionId, sessionName: l.sessionName }))}
      />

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

      {/* Split-to-Session dialog */}
      <Dialog open={splitDialogOpen} onOpenChange={setSplitDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Split to Session</DialogTitle>
            <DialogDescription>
              Move {selectedIds.size} selected photo{selectedIds.size !== 1 ? "s" : ""} to a
              different production session.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {!splitSelected ? (
              /* Session pick or create */
              <>
                {/* Mode toggle */}
                <div className="flex rounded-lg border bg-muted/30 p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setSplitMode("search")}
                    className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                      splitMode === "search"
                        ? "bg-background shadow-sm text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Pick existing
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitMode("create")}
                    className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                      splitMode === "create"
                        ? "bg-background shadow-sm text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Create new
                  </button>
                </div>

                {splitMode === "search" ? (
                  <>
                    <div className="relative">
                      <Search
                        size={16}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                      />
                      <Input
                        placeholder="Search sessions..."
                        value={splitQuery}
                        onChange={(e) => setSplitQuery(e.target.value)}
                        className="pl-9"
                        autoFocus
                      />
                    </div>
                    <div className="max-h-48 overflow-y-auto space-y-1">
                      {splitSearching && (
                        <div className="flex items-center justify-center gap-2 py-3 text-sm text-muted-foreground">
                          <Loader2 size={14} className="animate-spin" />
                          Searching…
                        </div>
                      )}
                      {!splitSearching && splitQuery.trim() && splitResults.length === 0 && (
                        <p className="py-2 text-center text-sm text-muted-foreground">No sessions found.</p>
                      )}
                      {!splitSearching && !splitQuery.trim() && (
                        <p className="py-2 text-center text-sm text-muted-foreground">Type to search for a session.</p>
                      )}
                      {splitResults.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setSplitSelected(r)}
                          className="w-full rounded-lg border border-transparent px-3 py-2 text-left transition-all hover:border-white/15 hover:bg-card/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium">{r.name}</span>
                            <SessionStatusBadge status={r.status} />
                          </div>
                          <div className="mt-1 text-xs text-muted-foreground">
                            {r._count.mediaItems} media · {r._count.contributions} contributions
                          </div>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  /* Create new session inline */
                  <div className="space-y-3">
                    <div>
                      <label className="mb-1.5 block text-sm font-medium">Session name</label>
                      <Input
                        placeholder="e.g. On-set BTS — March 2024"
                        value={newSessionName}
                        onChange={(e) => setNewSessionName(e.target.value)}
                        autoFocus
                      />
                    </div>
                    <Button
                      size="sm"
                      className="w-full"
                      disabled={!newSessionName.trim() || splitExecuting}
                      onClick={async () => {
                        setSplitExecuting(true);
                        const created = await createSession({ name: newSessionName.trim(), status: "DRAFT" });
                        if (!created.success || !("id" in created)) {
                          toast.error("Failed to create session");
                          setSplitExecuting(false);
                          return;
                        }
                        const result = await splitMediaToSessionAction(
                          entityId,
                          primarySessionId ?? "",
                          Array.from(selectedIds),
                          created.id,
                        );
                        setSplitExecuting(false);
                        if (result.success) {
                          toast.success(
                            `Moved ${selectedIds.size} photo${selectedIds.size !== 1 ? "s" : ""} to new session "${newSessionName.trim()}"`,
                          );
                          setSplitDialogOpen(false);
                          clearSelection();
                        } else {
                          toast.error(result.error ?? "Failed to move photos");
                        }
                      }}
                    >
                      {splitExecuting ? <Loader2 size={14} className="animate-spin mr-1" /> : null}
                      Create session &amp; move photos
                    </Button>
                  </div>
                )}
              </>
            ) : (
              /* Confirm move */
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Move {selectedIds.size} photo{selectedIds.size !== 1 ? "s" : ""} to:
                </p>
                <div className="rounded-lg border border-primary/30 bg-primary/10 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{splitSelected.name}</span>
                    <SessionStatusBadge status={splitSelected.status} />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="flex-1"
                    onClick={() => setSplitSelected(null)}
                  >
                    Change
                  </Button>
                  <Button
                    size="sm"
                    className="flex-1"
                    disabled={splitExecuting}
                    onClick={handleSplit}
                  >
                    {splitExecuting ? <Loader2 size={14} className="animate-spin mr-1" /> : null}
                    Confirm Move
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {openIndex !== null && (
        <GalleryLightbox
          composeHref={composeHref}
          items={items}
          initialIndex={openIndex}
          onClose={closeLightbox}
          onSetCover={handleSetCover}
          coverMediaItemId={coverId}
          onSetRole={handleSetRole}
          onSetArtInPhotos={handleSetArtInPhotos}
          onSetTone={handleSetTone}
          onFindSimilar={(mediaItemId) => window.open(`/media/similar?id=${mediaItemId}`, "_blank")}
          onDelete={handleLightboxDelete}
          sessionId={primarySessionId}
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
          onDecodeIssueCleared={(id) =>
            setLocalItems((prev) => prev.map((it) => (it.id === id ? { ...it, decodeIssue: null } : it)))
          }
          detailAssignContext={
            copyToReferenceTargets && copyToReferenceTargets.length > 0
              ? { restrictTo: copyToReferenceTargets.map((t) => ({ id: t.personId, name: t.name })) }
              : undefined
          }
          copyToReferenceTargets={copyToReferenceTargets}
          onCopyToReference={async (target: ReferenceCopyTarget, sourceMediaItemId: string) => {
            const result = await copyMediaItemToReferenceAction(
              sourceMediaItemId,
              target.personId,
              target.referenceSessionId ?? undefined,
            );
            if (result.success) {
              return {
                ok: true,
                message: `Copied to ${result.personName}'s reference`,
                refSessionPersonId: target.personId,
              };
            }
            return { ok: false, message: result.error };
          }}
        />
      )}
    </div>
  );
}
