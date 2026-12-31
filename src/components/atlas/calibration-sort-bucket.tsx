"use client";

import { useRef, useState, type DragEvent } from "react";
import { Pin } from "lucide-react";
import { acceptsSortDrag, draggedId, SORT_DRAG } from "@/components/atlas/calibration-sort-thumb";
import { cn } from "@/lib/utils";

export type SortBucket = { ordinal: number; name: string; help?: string; levelId: string | null; target: number };

export type CalibrationSortBucketProps = {
  axis: string;
  bucket: SortBucket;
  /** the photos the user put here (rule ones only counted) */
  own: string[];
  ruled: number;
  thumbOf: (id: string) => string | null;
  /** a hint to check the photo (amber ring), null = none */
  checkOf: (id: string) => string | null;
  /** the chosen photo lies in this bucket */
  holdsSelected: boolean;
  /** shown in the middle right now (peek or pinned) */
  active: boolean;
  pinned: boolean;
  /** hover / drag over long enough → compare; leaving → back */
  onPeek: (ordinal: number | null) => void;
  onPin: (ordinal: number) => void;
  onDrop: (id: string) => void;
  onTarget: (levelId: string, target: number | null) => void;
};

const PEEK_MS = 300;
const EXAMPLES = 4;

// One level of the axis in the sort workspace (2026-12-31): number, name, the level's definition in a line or two,
// the count against the target, and up to four of the photos the user put here (uncropped). Hovering ~0.3 s (or a photo
// dragged over it) opens the comparison in the middle, a click pins it; a drop puts the photo here.
export function CalibrationSortBucket({ axis, bucket: b, own, ruled, thumbOf, checkOf, holdsSelected, active, pinned, onPeek, onPin, onDrop, onTarget }: CalibrationSortBucketProps) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [over, setOver] = useState(false);
  const clear = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  const enter = () => { clear(); timer.current = setTimeout(() => onPeek(b.ordinal), PEEK_MS); };
  const leave = () => { clear(); onPeek(null); };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    leave();
    const id = draggedId(e);
    if (id) onDrop(id);
  };
  // the definition without its leading "Name:" (the name stands above it)
  const stripped = b.help && b.help.toLowerCase().startsWith(b.name.toLowerCase()) ? b.help.slice(b.help.indexOf(":") + 1).trim() || b.help : b.help;
  const definition = stripped ? stripped.charAt(0).toUpperCase() + stripped.slice(1) : stripped;
  const fill = Math.min(own.length / Math.max(b.target, 1), 1);
  const overTarget = own.length > b.target;
  return (
    <section data-testid={`axis-sort-bucket-${b.ordinal}`} data-active={active ? "1" : undefined}
      onMouseEnter={enter} onMouseLeave={leave}
      onDragOver={(e) => { if (!acceptsSortDrag(e)) return; e.preventDefault(); if (!over) { setOver(true); onPeek(b.ordinal); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) { setOver(false); leave(); } }}
      onDrop={drop}
      className={cn("flex min-h-[5.5rem] shrink-0 cursor-pointer flex-col gap-1 overflow-hidden rounded-lg border px-2 py-1.5 transition-colors motion-reduce:transition-none md:min-h-[4.75rem] md:shrink md:flex-1",
        over ? "border-rose-400 bg-rose-500/15" : active ? "border-rose-400/60 bg-rose-500/10" : holdsSelected ? "border-amber-400/60 bg-amber-500/10" : "border-border hover:bg-muted/50")}
      onClick={() => onPin(b.ordinal)}>
      <div className="flex items-baseline gap-1.5 text-xs">
        <span className="font-mono font-semibold">{b.ordinal}</span>
        <span className="min-w-0 flex-1 truncate font-medium">{b.name}</span>
        <button type="button" onClick={(e) => { e.stopPropagation(); onPin(b.ordinal); }} aria-pressed={pinned} data-testid={`axis-sort-pin-${b.ordinal}`}
          aria-label={pinned ? `Unpin level ${b.ordinal}` : `Pin level ${b.ordinal} — keep its photos in view`} title={pinned ? "Unpin (Esc)" : "Pin — keep this level's photos in view, scroll through them with the wheel"}
          className={cn("shrink-0 rounded p-0.5 transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none",
            pinned ? "bg-rose-500/20 text-rose-500" : "text-muted-foreground/60 hover:bg-muted hover:text-foreground")}>
          <Pin size={12} className={pinned ? "fill-current" : ""} aria-hidden="true" />
        </button>
        <span className={cn("shrink-0 tabular-nums", overTarget ? "text-amber-600 dark:text-amber-300" : "text-muted-foreground")} data-testid={`axis-sort-count-${b.ordinal}`}>{own.length} / </span>
        {b.levelId ? (
          <input type="number" min={0} max={99} defaultValue={b.target} key={`${b.levelId}:${b.target}`} aria-label={`Target of ${axis} ${b.ordinal}`}
            onClick={(e) => e.stopPropagation()}
            onBlur={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); if (v !== b.target) onTarget(b.levelId!, v); }}
            className="bg-card w-9 shrink-0 rounded border border-border px-1 py-0 text-xs tabular-nums focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none" />
        ) : <span className="text-muted-foreground tabular-nums">{b.target}</span>}
      </div>
      <div className="bg-muted h-1 overflow-hidden rounded-full" aria-hidden="true">
        <div className={cn("h-full rounded-full", overTarget ? "bg-amber-400" : fill >= 1 ? "bg-emerald-500" : "bg-rose-400/70")} style={{ width: `${fill * 100}%` }} />
      </div>
      {definition && <p className="text-muted-foreground line-clamp-2 text-[11px] leading-snug" title={b.help}>{definition}</p>}
      <div className="flex min-h-0 items-center gap-1">
        {own.slice(0, EXAMPLES).map((id) => {
          const t = thumbOf(id);
          return (
            <span key={id} draggable onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData(SORT_DRAG, id); e.dataTransfer.setData("text/plain", id); }}
              title={checkOf(id) ?? undefined}
              className={cn("flex h-11 w-9 shrink-0 items-center justify-center overflow-hidden rounded bg-black/20", checkOf(id) && "ring-2 ring-amber-400")} data-testid={`axis-sort-bucket-photo-${id}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local media, already sized variants */}
              {t ? <img src={t} alt="" loading="lazy" draggable={false} className="h-full w-full object-contain" /> : null}
            </span>
          );
        })}
        {own.length > EXAMPLES && <span className="text-muted-foreground text-[11px] tabular-nums">+{own.length - EXAMPLES}</span>}
        {ruled > 0 && <span className="text-[11px] text-sky-600 dark:text-sky-300">+{ruled} by rule</span>}
        {own.length === 0 && ruled === 0 && <span className="text-muted-foreground text-[11px]">empty</span>}
      </div>
    </section>
  );
}
