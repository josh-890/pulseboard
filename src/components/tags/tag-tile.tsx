"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { CornerDownRight, Tag } from "lucide-react";
import type { TagCover } from "@/lib/services/tag-browse-service";
import { cropStyle } from "@/lib/tag-example";
import { cn } from "@/lib/utils";

export type TagTileProps = {
  id: string;
  name: string;
  description?: string | null;
  /** everything carrying it (own tags, every kind) */
  count: number;
  /** the largest count of the section — the bar's full width */
  max: number;
  cover?: TagCover;
  /** a sub-tag shown under its parent */
  sub?: boolean;
  /** parents the tree would not show (another group, further parents) — "⊂ a, b" under the name */
  parents?: string[];
  /** found by the search — ringed and scrolled into view */
  highlight?: boolean;
  onContextMenu?: (e: MouseEvent) => void;
  /** the ⋯ menu, rendered in the corner (shown on hover / focus, or while open) */
  menu?: ReactNode;
  menuOpen?: boolean;
};

// One tag on the Tags page (2026-12-31): its picture (title example crop, else a photo or set cover carrying it), name,
// how much carries it with a bar against the section's largest, and the first line of its description. A click opens
// the tag's page; right-click the ⋯ menu.
export function TagTile({ id, name, description, count, max, cover, sub, parents, highlight, onContextMenu, menu, menuOpen }: TagTileProps) {
  const unused = count === 0;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (highlight) ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [highlight]);
  const pos = cover && !cover.crop ? `${(cover.focalX ?? 0.5) * 100}% ${(cover.focalY ?? 0.5) * 100}%` : undefined;
  return (
    <div
      ref={ref}
      data-testid={`tag-tile-${id}`}
      data-highlight={highlight ? "1" : undefined}
      onContextMenu={onContextMenu}
      className={cn(
        "group/tile relative flex flex-col overflow-hidden rounded-xl border bg-card/60 transition-[box-shadow,opacity] duration-150 motion-reduce:transition-none",
        highlight ? "border-primary ring-2 ring-primary/60" : "border-white/15 hover:border-white/30",
        unused && "opacity-55",
      )}
    >
      <Link
        href={`/tags/${id}`}
        className="flex flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`${name} — ${count} ${count === 1 ? "item" : "items"}`}
      >
        <div className="relative aspect-[4/5] w-full overflow-hidden bg-muted/40">
          {cover ? (
            cover.crop ? (
              // eslint-disable-next-line @next/next/no-img-element -- local media, already sized variants; a crop of the title example
              <img src={cover.url} alt="" loading="lazy" className="absolute max-w-none" style={cropStyle(cover.crop)} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- local media, already sized variants
              <img src={cover.url} alt="" loading="lazy" className="h-full w-full object-cover" style={{ objectPosition: pos }} />
            )
          ) : (
            <span className="flex h-full w-full items-center justify-center text-muted-foreground/40" aria-hidden="true">
              <Tag size={22} />
            </span>
          )}
        </div>
        <div className="space-y-1 px-2 py-1.5">
          <p className="flex items-center gap-1 text-sm font-medium leading-tight">
            {sub && <CornerDownRight size={11} className="shrink-0 text-muted-foreground" aria-label="sub-tag" />}
            <span className="truncate" title={name}>
              {name}
            </span>
            <span className="ml-auto shrink-0 text-xs tabular-nums text-muted-foreground">{unused ? "–" : count.toLocaleString()}</span>
          </p>
          <div className="h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            {count > 0 && <div className="h-full rounded-full bg-primary/70" style={{ width: `${Math.max(4, (count / Math.max(max, 1)) * 100)}%` }} />}
          </div>
          {parents && parents.length > 0 && (
            <p className="truncate text-[11px] text-sky-700 dark:text-sky-300" title={`Implies ${parents.join(", ")}`} data-testid={`tag-tile-parents-${id}`}>
              ⊂ {parents.join(", ")}
            </p>
          )}
          {description && (
            <p className="line-clamp-1 text-[11px] text-muted-foreground" title={description}>
              {description}
            </p>
          )}
        </div>
      </Link>
      {menu && (
        <div className={cn("absolute top-1 right-1 rounded-md bg-background/80 transition-opacity group-hover/tile:opacity-100 focus-within:opacity-100", menuOpen ? "opacity-100" : "opacity-0")}>
          {menu}
        </div>
      )}
    </div>
  );
}
