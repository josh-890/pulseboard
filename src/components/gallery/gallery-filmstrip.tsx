"use client";

import { useEffect, useRef } from "react";
import { cn, focalStyle } from "@/lib/utils";
import type { GalleryItem } from "@/lib/types";

type GalleryFilmstripProps = {
  items: GalleryItem[];
  activeIndex: number;
  onNavigate: (index: number) => void;
  /** Marked photos (S4c): Ctrl/⌘ + click marks one, Shift + click a range from the last one */
  marked?: Set<string>;
  onMark?: (ids: string[], on: boolean) => void;
};

export function GalleryFilmstrip({
  items,
  activeIndex,
  onNavigate,
  marked,
  onMark,
}: GalleryFilmstripProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const anchor = useRef<number | null>(null);
  const activeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [activeIndex]);

  return (
    <div className="shrink-0 border-t border-white/10 bg-black/40 px-4 py-2">
      <div
        ref={scrollRef}
        className="flex gap-1.5 overflow-x-auto scroll-smooth scrollbar-thin scrollbar-track-transparent scrollbar-thumb-white/20"
        style={{ scrollSnapType: "x mandatory" }}
      >
        {items.map((item, i) => {
          const isActive = i === activeIndex;
          const isMarked = marked?.has(item.id) ?? false;
          const aspectRatio = item.originalWidth / item.originalHeight;
          const thumbUrl =
            item.urls.profile_128 ?? item.urls.gallery_512 ?? item.urls.original ?? "";

          return (
            <button
              key={item.id}
              ref={isActive ? activeRef : undefined}
              type="button"
              onClick={(e) => {
                if (onMark && (e.ctrlKey || e.metaKey)) { onMark([item.id], !isMarked); anchor.current = i; return; }
                if (onMark && e.shiftKey) {
                  const from = anchor.current ?? activeIndex;
                  const [a, b] = from < i ? [from, i] : [i, from];
                  onMark(items.slice(a, b + 1).map((x) => x.id), true);
                  anchor.current = i;
                  return;
                }
                onNavigate(i);
              }}
              title={onMark ? "Ctrl-click marks it, Shift-click a range" : undefined}
              className={cn(
                "relative shrink-0 rounded-md overflow-hidden transition-all duration-150",
                isActive
                  ? "ring-2 ring-primary scale-105 opacity-100"
                  : "opacity-50 hover:opacity-80",
                isMarked && !isActive && "ring-2 ring-sky-400 opacity-90",
              )}
              style={{
                height: 56,
                width: Math.round(56 * Math.max(aspectRatio, 0.5)),
                scrollSnapAlign: "center",
              }}
              aria-label={`View image ${i + 1}${isMarked ? " (marked)" : ""}`}
              aria-current={isActive ? "true" : undefined}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={thumbUrl}
                alt=""
                className="h-full w-full object-cover"
                style={focalStyle(item.focalX, item.focalY)}
                draggable={false}
              />
              {isMarked && (
                <span aria-hidden="true" className="absolute right-0.5 top-0.5 rounded-full bg-sky-400 px-1 text-[9px] font-bold leading-4 text-black">✓</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
