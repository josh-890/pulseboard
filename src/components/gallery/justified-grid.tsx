"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { GalleryItem } from "@/lib/types";
import {
  computeRows,
  GALLERY_GAP,
  TARGET_ROW_HEIGHT,
  MOBILE_TARGET,
} from "@/lib/gallery-layout";
import { GalleryThumbnail } from "./gallery-thumbnail";
import type { SelectModifiers } from "./gallery-thumbnail";

type JustifiedGridProps = {
  items: GalleryItem[];
  /** Enable selection checkboxes (MediaManager mode) */
  selectable?: boolean;
  selectedIds?: Set<string>;
  /** Enable drag-and-drop on thumbnails */
  draggable?: boolean;
  onSelect?: (id: string, e: React.MouseEvent) => void;
  onToggleSelect?: (id: string, mods: SelectModifiers) => void;
  onOpen: (id: string) => void;
  /** Show the per-tile favorite heart badge (default true). */
  showFavoriteBadge?: boolean;
  /** Hover "open" button on each tile, for grids where a click selects. */
  showOpenButton?: boolean;
  /** Iconic / ★ / outtake buttons on hover (default true) */
  markControls?: boolean;
  /** A button of the tile's own, top-left — see GalleryThumbnail */
  tileAction?: (item: GalleryItem) => ReactNode;
  /** A badge of the tile's own, bottom-left — see GalleryThumbnail */
  tileBadge?: (item: GalleryItem) => ReactNode;
  /** Tiles to step back (2026-12-02: a person in focus — her photos with acts stay bright) */
  tileDim?: (item: GalleryItem) => boolean;
  /**
   * Rows out of view skip layout and paint (content-visibility), for grids of
   * hundreds of photos side by side — the compare page (2026-10-20)
   */
  deferOffscreenRows?: boolean;
};

export function JustifiedGrid({
  items,
  selectable,
  selectedIds,
  draggable: isDraggable,
  onSelect,
  onToggleSelect,
  onOpen,
  showFavoriteBadge = true,
  showOpenButton = false,
  markControls = true,
  tileAction,
  tileBadge,
  tileDim,
  deferOffscreenRows = false,
}: JustifiedGridProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    observer.observe(el);
    setContainerWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);

  const isMobile = containerWidth < 640;
  const targetHeight = isMobile ? MOBILE_TARGET : TARGET_ROW_HEIGHT;
  const isMultiSelectMode = (selectedIds?.size ?? 0) > 1;

  const rows = useMemo(
    () => computeRows(items, containerWidth, targetHeight),
    [items, containerWidth, targetHeight],
  );

  return (
    <div ref={containerRef} className="w-full overflow-hidden">
      {rows.map((row, rowIdx) => (
        <div
          key={rowIdx}
          className="flex"
          style={{
            gap: GALLERY_GAP,
            marginBottom: GALLERY_GAP,
            ...(deferOffscreenRows && { contentVisibility: "auto", containIntrinsicSize: `auto ${Math.round(row.height)}px` }),
          }}
        >
          {row.items.map((item) => {
            const aspect = item.originalWidth / (item.originalHeight || 1);
            const renderWidth = row.height * aspect;

            return (
              <GalleryThumbnail
                key={item.id}
                item={item}
                width={renderWidth}
                height={row.height}
                selectable={selectable}
                isSelected={selectedIds?.has(item.id)}
                isMultiSelectMode={isMultiSelectMode}
                draggable={isDraggable}
                onSelect={onSelect}
                onToggleSelect={onToggleSelect}
                onOpen={onOpen}
                showFavoriteBadge={showFavoriteBadge}
                showOpenButton={showOpenButton}
                markControls={markControls}
                tileAction={tileAction?.(item)}
                tileBadge={tileBadge?.(item)}
                dimmed={tileDim?.(item)}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
