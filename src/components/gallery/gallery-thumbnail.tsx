"use client";

import { TagDotStrip } from "@/components/tags";
import Image from "next/image";
import type { ReactNode } from "react";
import { AlertTriangle, Check, Frame, Maximize2, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GalleryItem } from "@/lib/types";
import {
  MediaUsageBadge,
  MediaLinkIcon,
  MediaCollectionIcon,
  MediaSetCountBadge,
} from "@/components/media/media-badge";
import { GalleryTileMarks } from "./gallery-tile-marks";
import { useMarkTags } from "@/hooks/use-mark-tags";
import { useShowSetCount } from "@/lib/hooks/use-show-set-count";

/** The modifier keys a selection gesture carries (mouse or keyboard). */
export type SelectModifiers = { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean };

type GalleryThumbnailProps = {
  item: GalleryItem;
  width: number;
  height: number;
  selectable?: boolean;
  isSelected?: boolean;
  isMultiSelectMode?: boolean;
  draggable?: boolean;
  onSelect?: (id: string, e: React.MouseEvent) => void;
  onToggleSelect?: (id: string, mods: SelectModifiers) => void;
  onOpen: (id: string) => void;
  showFavoriteBadge?: boolean;
  /** A hover button that opens the lightbox — for grids where a click selects. */
  showOpenButton?: boolean;
  /** Iconic / ★ / outtake toggle on hover (badges only when off) */
  markControls?: boolean;
  /** A tile's own button, top-left (e.g. "pin to compare") — the cover badge moves aside */
  tileAction?: ReactNode;
  /** A badge of the tile's own, bottom-left — e.g. the photo's intensity */
  tileBadge?: ReactNode;
  /** Stepped back — another person is in focus (2026-12-02) */
  dimmed?: boolean;
};

export function GalleryThumbnail({
  item,
  width,
  height,
  selectable,
  isSelected = false,
  isMultiSelectMode = false,
  draggable: isDraggable = false,
  onSelect,
  onToggleSelect,
  onOpen,
  showFavoriteBadge = true,
  showOpenButton = false,
  markControls = true,
  tileAction,
  tileBadge,
  dimmed = false,
}: GalleryThumbnailProps) {
  const markTags = useMarkTags();
  const [showSetCount] = useShowSetCount();
  const setCount = showSetCount && item.setCount !== undefined && item.setCount > 0 ? item.setCount : 0;
  const imgSrc = item.urls.gallery_512 ?? item.urls.original;
  if (!imgSrc) return null;

  const hasEntityLink = item.links?.some(
    (l) => l.bodyMarkId || l.bodyModificationId || l.cosmeticProcedureId,
  );
  const hasCollections = (item.collectionIds?.length ?? 0) > 0;

  // Per-image appearance (ADR-0023): show a subset badge ONLY when this image
  // doesn't show its full session cast (i.e. someone was deselected).
  const sessionCastCount = item.sessionCastIds?.length ?? 0;
  const castSet = item.sessionCastIds ? new Set(item.sessionCastIds) : null;
  const hiddenCount = castSet
    ? (item.hiddenPersonIds ?? []).filter((id) => castSet.has(id)).length
    : 0;
  const isSubset = sessionCastCount > 0 && hiddenCount > 0;
  const shownCount = sessionCastCount - hiddenCount;
  // ADR-0039: leads shown here but only in the shot (not the focus) — a `bg` hint
  const backgroundIds = castSet
    ? (item.backgroundPersonIds ?? []).filter((id) => castSet.has(id) && !(item.hiddenPersonIds ?? []).includes(id))
    : [];
  const hasBackground = backgroundIds.length > 0;
  const badgeLabel = [
    isSubset ? `${shownCount} of ${sessionCastCount} people shown` : null,
    hasBackground ? `${backgroundIds.length} only in the shot, not the focus` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  function handleClick(e: React.MouseEvent) {
    if (selectable && onSelect) {
      onSelect(item.id, e);
    } else {
      onOpen(item.id);
    }
  }

  function handleDoubleClick() {
    if (selectable) {
      onOpen(item.id);
    }
  }

  function handleCheckboxClick(e: React.MouseEvent) {
    e.stopPropagation();
    onToggleSelect?.(item.id, e);
  }

  return (
    <div
      role="button"
      tabIndex={0}
      draggable={isDraggable}
      onDragStart={
        isDraggable
          ? (e) => {
              e.dataTransfer.setData("application/x-media-id", item.id);
              e.dataTransfer.effectAllowed = "copy";
            }
          : undefined
      }
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onMouseDown={(e) => {
        // Shift+click extends a selection; without this the browser also
        // highlights the text between the two clicks.
        if (selectable && e.shiftKey) e.preventDefault();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") onOpen(item.id);
        else if (e.key === " " && selectable && onToggleSelect) {
          e.preventDefault();
          onToggleSelect(item.id, e);
        }
      }}
      className={cn(
        "group relative shrink-0 overflow-hidden rounded-lg transition-shadow duration-150 focus-visible:outline-2 focus-visible:outline-primary",
        selectable ? "cursor-pointer" : "cursor-zoom-in",
        selectable && isSelected && "ring-2 ring-primary ring-offset-1 ring-offset-background",
        dimmed && !isSelected && "opacity-25 transition-opacity duration-200 hover:opacity-70",
      )}
      style={{ width, height }}
      aria-label={item.caption ?? "Gallery image"}
      data-media-id={item.id}
      data-dimmed={dimmed || undefined}
    >
      <Image
        src={imgSrc}
        alt={item.caption ?? "Gallery image"}
        width={Math.round(width)}
        height={Math.round(height)}
        className={cn(
          "h-full w-full object-contain transition-transform duration-150",
          !selectable && "group-hover:scale-105",
        )}
        unoptimized
      />

      {/* Damaged source file, decoded leniently — red frame until "Looks fine" or a replacement */}
      {item.decodeIssue && (
        <span
          className="pointer-events-none absolute inset-0 rounded-lg ring-[3px] ring-inset ring-red-500"
          aria-hidden="true"
        />
      )}

      {/* Selection checkbox (selectable mode) */}
      {selectable && (
        <button
          type="button"
          onClick={handleCheckboxClick}
          className={cn(
            "absolute left-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded border transition-all",
            isSelected
              ? "border-primary bg-primary text-primary-foreground"
              : "border-white/50 bg-black/30 text-transparent",
            !isMultiSelectMode && !isSelected && "opacity-0 group-hover:opacity-100",
          )}
          aria-label={isSelected ? "Deselect" : "Select"}
        >
          <Check size={12} />
        </button>
      )}

      {/* Cover badge — shift right when select checkbox is visible */}
      {item.isCover && (
        <span
          className={cn(
            "absolute top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-white pointer-events-none",
            selectable || tileAction ? "left-8" : "left-1.5",
          )}
          aria-label="Cover image"
        >
          <Frame size={10} />
        </span>
      )}

      {/* Cover art let into the photos (ADR-0040) */}
      {item.role === "COVER_ART" && (
        <span
          className={cn(
            "absolute top-1.5 rounded-full bg-sky-600/90 px-1.5 py-0.5 text-[9px] font-semibold uppercase leading-none tracking-wide text-white pointer-events-none",
            selectable || tileAction ? (item.isCover ? "left-14" : "left-8") : item.isCover ? "left-8" : "left-1.5",
          )}
          data-testid="cover-art-badge"
        >
          cover art
        </span>
      )}

      {tileAction && <div className="absolute left-1.5 top-1.5">{tileAction}</div>}

      {/* Open in lightbox — the click itself may be busy selecting */}
      {showOpenButton && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpen(item.id);
          }}
          className={cn(
            "absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded bg-black/55 text-white",
            "opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100",
            "hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          )}
          aria-label="Open image"
          title="Open"
        >
          <Maximize2 size={12} />
        </button>
      )}

      {/* Marks (top-right): iconic, ★ (ADR-0019) and outtake — badges, buttons on hover */}
      <GalleryTileMarks
        item={item}
        interactive={markControls && !isMultiSelectMode}
        showFavorite={showFavoriteBadge}
        className={cn("absolute right-1.5", showOpenButton ? "top-9" : "top-1.5")}
      />

      {/* Bottom-left: the tile's own badge (intensity) and the set count — only when switched on in the info panel */}
      {(tileBadge || setCount > 0) && (
        <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1">
          {tileBadge}
          {setCount > 0 && <MediaSetCountBadge count={setCount} />}
        </div>
      )}

      {/* Badge tray */}
      <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1">
        {item.decodeIssue && (
          <span
            className="inline-flex items-center gap-0.5 rounded-full bg-red-600/90 px-1.5 py-0.5 text-[10px] font-medium text-white"
            title={`Damaged file: ${item.decodeIssue} — open to check`}
            aria-label={`Damaged file: ${item.decodeIssue}`}
          >
            <AlertTriangle size={9} /> damaged
          </span>
        )}
        {/* Subset badge — only when not all of the session cast is shown (ADR-0023),
            or someone shown is only in the shot (`bg`, ADR-0039) */}
        {(isSubset || hasBackground) && (
          <span
            data-testid="people-badge"
            className="pointer-events-none inline-flex items-center gap-0.5 rounded-full bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white"
            title={badgeLabel}
            aria-label={badgeLabel}
          >
            <Users size={9} />
            {isSubset && ` ${shownCount}/${sessionCastCount}`}
            {hasBackground && <span className="ml-0.5 rounded-sm bg-sky-400/30 px-0.5 text-[9px] uppercase tracking-wide text-sky-100">bg</span>}
          </span>
        )}
        {/* Usage badges (MediaManager mode) */}
        {item.links?.map((link) => (
          <MediaUsageBadge key={link.id} usage={link.usage} />
        ))}
        {hasEntityLink && <MediaLinkIcon />}
        {hasCollections && <MediaCollectionIcon />}
        {/* Iconic / outtake have their own badges up top */}
        <TagDotStrip tags={markTags ? item.tags?.filter((t) => t.id !== markTags.iconic.id && t.id !== markTags.outtake.id) : item.tags} />
      </div>
    </div>
  );
}
