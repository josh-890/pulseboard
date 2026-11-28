"use client";

import { TagDotStrip } from "@/components/tags";
import Image from "next/image";
import { Check, Heart } from "lucide-react";
import { cn } from "@/lib/utils";
import { useShowSetCount } from "@/lib/hooks/use-show-set-count";
import type { MediaItemWithLinks } from "@/lib/services/media-service";
import {
  MediaUsageBadge,
  MediaAnchorBadge,
  MediaLinkIcon,
  MediaCollectionIcon,
  MediaSetCountBadge,
} from "./media-badge";

type MediaThumbnailProps = {
  item: MediaItemWithLinks;
  width: number;
  height: number;
  isSelected: boolean;
  isMultiSelectMode: boolean;
  anchor?: "reference" | "production";
  onSelect: (id: string, e: React.MouseEvent) => void;
  onToggleSelect: (id: string) => void;
  onOpen: (id: string) => void;
};

export function MediaThumbnail({
  item,
  width,
  height,
  isSelected,
  isMultiSelectMode,
  anchor,
  onSelect,
  onToggleSelect,
  onOpen,
}: MediaThumbnailProps) {
  const [showSetCount] = useShowSetCount();
  const thumbUrl = item.urls.gallery_512 || item.urls.original || null;
  if (!thumbUrl) return null;

  const hasEntityLink = item.links.some(
    (l) => l.bodyMarkId || l.bodyModificationId || l.cosmeticProcedureId,
  );

  return (
    <div
      className={cn(
        "group relative shrink-0 overflow-hidden rounded-lg transition-all duration-150",
        isSelected
          ? "ring-2 ring-primary ring-offset-1 ring-offset-background shadow-lg"
          : "hover:shadow-lg",
      )}
      style={{ width, height }}
    >
      {/* Image */}
      <button
        type="button"
        onClick={(e) => {
          if (e.shiftKey || e.metaKey || e.ctrlKey || isMultiSelectMode) {
            onSelect(item.id, e);
          } else {
            onSelect(item.id, e);
          }
        }}
        onDoubleClick={() => onOpen(item.id)}
        className="h-full w-full cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
        aria-label={item.caption ?? item.filename}
      >
        <Image
          src={thumbUrl}
          alt={item.caption ?? item.filename}
          width={Math.round(width)}
          height={Math.round(height)}
          className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-105"
          unoptimized
        />
      </button>

      {/* Selection checkbox overlay */}
      <div
        className={cn(
          "absolute left-1.5 top-1.5 z-10 transition-opacity duration-100",
          isSelected || isMultiSelectMode
            ? "opacity-100"
            : "opacity-0 group-hover:opacity-100",
        )}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(item.id);
          }}
          className={cn(
            "flex h-5 w-5 items-center justify-center rounded border transition-colors",
            isSelected
              ? "border-primary bg-primary text-primary-foreground"
              : "border-white/70 bg-black/40 text-transparent hover:border-white hover:bg-black/60",
          )}
          aria-label={isSelected ? "Deselect" : "Select"}
          aria-pressed={isSelected}
        >
          <Check size={12} strokeWidth={3} />
        </button>
      </div>

      {/* Anchor badge (top-right) */}
      {anchor && (
        <div className="absolute right-1.5 top-1.5 z-10">
          <MediaAnchorBadge anchor={anchor} />
        </div>
      )}

      {/* Set count badge (bottom-left) — only when switched on in the info panel */}
      {showSetCount && item.setCount !== undefined && item.setCount > 0 && (
        <div className="absolute bottom-1.5 left-1.5 z-10">
          <MediaSetCountBadge count={item.setCount} />
        </div>
      )}

      {/* Badge tray (bottom-right) */}
      <div className="absolute bottom-1.5 right-1.5 z-10 flex items-center gap-0.5">
        {item.links.map((link) => (
            <MediaUsageBadge key={link.id} usage={link.usage} />
          ))}
        {hasEntityLink && <MediaLinkIcon />}
        {item.collectionIds.length > 0 && <MediaCollectionIcon />}
        <TagDotStrip tags={item.tags} />
        {item.isFavorite && (
          <Heart size={11} className="text-red-500" fill="currentColor" aria-label="Favorite" />
        )}
      </div>
    </div>
  );
}
