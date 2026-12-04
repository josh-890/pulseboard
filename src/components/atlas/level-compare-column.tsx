"use client";

import { ChevronLeft, ChevronRight, Pin, PinOff, Star, X } from "lucide-react";
import { IntensityValue } from "@/components/intensity/intensity-value";
import {
  ZoomableImage,
  type ZoomView,
} from "@/components/media/zoomable-image";
import { IntensityStepInput } from "@/components/settings/intensity/intensity-step-input";
import { useLevelEdit } from "@/components/atlas/use-level-edit";
import { formatPoints, intensityCap } from "@/lib/intensity";
import { cn, focalStyle } from "@/lib/utils";
import type {
  CompareColumn,
  IntensityCompare,
} from "@/lib/services/intensity-atlas-service";

export type LevelCompareColumnProps = {
  column: CompareColumn;
  data: IntensityCompare;
  /** The photo shown (an index into `column.photos`) */
  index: number;
  onIndex: (index: number) => void;
  focused: boolean;
  onFocus: () => void;
  pinned: boolean;
  onPin: () => void;
  /** Takes the entry off the stage (absent while a change is on its way) */
  onRemove?: () => void;
  /** The column's anchors one under another instead of one photo */
  stacked: boolean;
  onAnchor: (photo: CompareColumn["photos"][number]) => void;
  /** With Link zoom, the view every column shares */
  view?: ZoomView;
  onViewChange?: (view: ZoomView) => void;
  /** Its number on the keyboard (1–4), shown in the header */
  hotkey: number | null;
  /** Blind mode (C2): its letter, the letter it is tied to, revealed or not, the mismatches once revealed; drag to reorder */
  blind?: {
    letter: string;
    tiedTo: string | null;
    revealed: boolean;
    issues: string[];
    onDragStart: () => void;
    /** `after`: dropped on its right half */
    onDrop: (after: boolean) => void;
  };
};

const ICON =
  "rounded-md p-1 text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-30";

// One column of the compare stage (2026-11-29): an entry's header — level,
// step, the act's level and the actlets' points editable — one photo large
// (anchors first) with a strip of all of them below, or its anchors stacked.
export function LevelCompareColumn({
  column: c,
  data,
  index,
  onIndex,
  focused,
  onFocus,
  pinned,
  onPin,
  onRemove,
  stacked,
  onAnchor,
  view,
  onViewChange,
  hotkey,
  blind,
}: LevelCompareColumnProps) {
  const { saveLevel, savePoints } = useLevelEdit();
  const photo = c.photos[index];
  const image = photo ? data.images[photo.mediaItemId] : undefined;
  const anchors = c.photos.filter((p) => p.isAnchor);
  const who = photo
    ? photo.personIds.map((id) => data.people[id] ?? id).join(", ")
    : "";
  // While blind, nothing that names the act or its level
  const hidden = !!blind && !blind.revealed;
  const label = hidden ? `Column ${blind.letter}` : c.name;

  return (
    <section
      aria-label={label}
      data-testid="compare-column"
      data-key={c.key}
      data-letter={blind?.letter}
      onDragOver={blind ? (e) => e.preventDefault() : undefined}
      onDrop={
        blind
          ? (e) => {
              e.preventDefault();
              const r = e.currentTarget.getBoundingClientRect();
              blind.onDrop(e.clientX > r.left + r.width / 2);
            }
          : undefined
      }
      onPointerDown={onFocus}
      onFocusCapture={onFocus}
      className={cn(
        "bg-card/60 flex min-h-0 min-w-0 flex-1 snap-start flex-col rounded-xl border backdrop-blur-sm transition-colors",
        focused ? "border-rose-500/60" : "border-white/15",
      )}
    >
      {/* Header */}
      <header
        className={cn(
          "min-h-[7rem] space-y-1.5 border-b border-white/10 p-2 sm:min-h-[5.5rem]",
          blind && "cursor-grab active:cursor-grabbing",
        )}
        draggable={!!blind}
        onDragStart={
          blind
            ? (e) => {
                e.dataTransfer.effectAllowed = "move";
                blind.onDragStart();
              }
            : undefined
        }
        title={
          blind
            ? "Drag to move it — or [ / ] with the column chosen, = ties it to its left neighbour"
            : undefined
        }
      >
        {blind && (
          <div className="flex items-center gap-2">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-md bg-rose-500/15 text-sm font-bold text-rose-600 dark:text-rose-400"
              data-testid="blind-letter"
            >
              {blind.letter}
            </span>
            {blind.tiedTo && (
              <span
                className="text-muted-foreground rounded-full border border-white/20 px-1.5 text-[11px] tabular-nums"
                data-testid="blind-tie"
                title={`You hold it equal to ${blind.tiedTo}`}
              >
                = {blind.tiedTo}
              </span>
            )}
            {hidden && (
              <span className="text-muted-foreground text-[11px]">
                {c.photos.length} photo{c.photos.length === 1 ? "" : "s"}
                {hotkey !== null && (
                  <kbd className="ml-1.5 rounded border border-white/15 px-1 text-[10px]">
                    {hotkey}
                  </kbd>
                )}
              </span>
            )}
          </div>
        )}
        {blind?.revealed && blind.issues.length > 0 && (
          <ul
            className="space-y-0.5 text-[11px] text-amber-700 dark:text-amber-300"
            data-testid="blind-issues"
          >
            {blind.issues.map((x) => (
              <li key={x}>≠ {x}</li>
            ))}
          </ul>
        )}
        {!hidden && (
          <>
            <div className="flex items-start gap-2">
              <IntensityValue
                value={c.level}
                max={data.max}
                className="mt-0.5 text-xs"
              />
              <div className="min-w-0 flex-1 leading-tight">
                {c.comboKey ? (
                  <>
                    <span className="text-muted-foreground block truncate text-[11px]">
                      {c.actName}
                    </span>
                    <span className="block truncate text-sm font-semibold">
                      <span className="text-rose-600 tabular-nums dark:text-rose-400">
                        {formatPoints(c.step)}
                      </span>{" "}
                      {c.actlets.map((a) => a.name).join(" + ")}
                    </span>
                  </>
                ) : (
                  <span className="block truncate text-sm font-semibold">
                    {c.actName}
                  </span>
                )}
                <span className="text-muted-foreground block truncate text-[11px]">
                  {c.scenarioName} · {c.photos.length} photo
                  {c.photos.length === 1 ? "" : "s"}
                  {hotkey !== null && (
                    <kbd className="ml-1.5 rounded border border-white/15 px-1 text-[10px]">
                      {hotkey}
                    </kbd>
                  )}
                </span>
              </div>
              {!blind && (
                <>
                  <button
                    type="button"
                    onClick={onPin}
                    aria-pressed={pinned}
                    aria-label={
                      pinned
                        ? `Unpin ${c.name}`
                        : `Pin ${c.name} as the reference`
                    }
                    title={
                      pinned
                        ? "Unpin"
                        : "Pin as the reference — it stays first and holds still"
                    }
                    className={cn(ICON, pinned && "text-rose-500")}
                  >
                    {pinned ? (
                      <PinOff size={14} aria-hidden="true" />
                    ) : (
                      <Pin size={14} aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onRemove}
                    disabled={!onRemove}
                    aria-label={`Remove ${c.name} from the comparison`}
                    title="Remove from the comparison"
                    className={ICON}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
            <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
              <label className="flex items-center gap-1">
                Level
                <IntensityStepInput
                  key={`${c.actId}-${c.actLevel}`}
                  value={c.actLevel}
                  label={`Level of ${c.actName}`}
                  max={intensityCap(data.max)}
                  onCommit={(level) => saveLevel(c.actId, level)}
                  className="w-14"
                />
              </label>
              {c.actlets.map((a) => (
                <label key={a.id} className="flex items-center gap-1">
                  {a.name}
                  <IntensityStepInput
                    key={`${a.id}-${a.points}`}
                    value={a.points}
                    label={`Points of ${a.name}`}
                    prefix="+"
                    allowNegative
                    onCommit={(points) => savePoints(a.id, points)}
                    className="w-14"
                  />
                </label>
              ))}
            </div>
          </>
        )}
      </header>

      {stacked ? (
        <div
          className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2"
          data-testid="compare-stacked"
        >
          {anchors.length === 0 && (
            <p className="text-muted-foreground py-8 text-center text-xs italic">
              No anchors yet — ★ a photo to make it one.
            </p>
          )}
          {anchors.map((p) => {
            const im = data.images[p.mediaItemId];
            return (
              <div
                key={p.mediaItemId}
                className="relative overflow-hidden rounded-lg bg-black/40"
              >
                {im && (
                  // eslint-disable-next-line @next/next/no-img-element -- MinIO variants, sized by the column
                  <img
                    src={im.fitUrl}
                    alt=""
                    className="mx-auto max-h-[70vh] w-auto object-contain"
                  />
                )}
                <Star
                  size={14}
                  className="absolute top-1.5 right-1.5 fill-amber-400 text-amber-400 drop-shadow"
                  aria-label="Anchor"
                />
              </div>
            );
          })}
        </div>
      ) : (
        <>
          {/* The photo */}
          <div className="relative min-h-0 flex-1 bg-black/40">
            {image ? (
              <ZoomableImage
                key={photo!.mediaItemId}
                fitUrl={image.fitUrl}
                zoomUrl={image.zoomUrl}
                width={image.width}
                height={image.height}
                alt={who ? `Photo of ${who}` : "Photo"}
                view={view}
                onViewChange={onViewChange}
              />
            ) : (
              <p className="text-muted-foreground absolute inset-0 flex items-center justify-center text-xs italic">
                No photo
              </p>
            )}
            {photo && (
              <button
                type="button"
                onClick={() => onAnchor(photo)}
                aria-pressed={photo.isAnchor}
                aria-label={
                  photo.isAnchor
                    ? "Take the anchor off"
                    : "Make this photo an anchor"
                }
                title={
                  photo.isAnchor
                    ? "Anchor — click to take it off (A)"
                    : "Make it an anchor of this band (A)"
                }
                data-testid="compare-anchor"
                className="focus-visible:ring-ring absolute top-2 right-2 z-10 rounded-full bg-black/50 p-1.5 backdrop-blur-sm transition-colors hover:bg-black/70 focus-visible:ring-2 focus-visible:outline-none"
              >
                <Star
                  size={16}
                  className={
                    photo.isAnchor
                      ? "fill-amber-400 text-amber-400"
                      : "text-white/80"
                  }
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          {/* Pager + strip */}
          <div className="space-y-1.5 border-t border-white/10 p-2">
            <div className="text-muted-foreground flex items-center gap-1 text-[11px]">
              <button
                type="button"
                className={ICON}
                onClick={() => onIndex(index - 1)}
                disabled={index <= 0}
                aria-label="Previous photo"
              >
                <ChevronLeft size={14} aria-hidden="true" />
              </button>
              <span className="tabular-nums" data-testid="compare-position">
                {c.photos.length ? index + 1 : 0}/{c.photos.length}
              </span>
              <button
                type="button"
                className={ICON}
                onClick={() => onIndex(index + 1)}
                disabled={index >= c.photos.length - 1}
                aria-label="Next photo"
              >
                <ChevronRight size={14} aria-hidden="true" />
              </button>
              <span className="ml-1 min-w-0 flex-1 truncate" title={who}>
                {who}
              </span>
            </div>
            <div
              className="flex gap-1 overflow-x-auto pb-0.5"
              role="listbox"
              aria-label={`Photos of ${label}`}
            >
              {c.photos.map((p, i) => {
                const im = data.images[p.mediaItemId];
                return (
                  <button
                    key={p.mediaItemId}
                    type="button"
                    role="option"
                    aria-selected={i === index}
                    onClick={() => onIndex(i)}
                    className={cn(
                      "bg-muted/30 focus-visible:ring-ring relative h-12 w-9 shrink-0 overflow-hidden rounded transition-opacity focus-visible:ring-2 focus-visible:outline-none",
                      i === index
                        ? "ring-2 ring-rose-500"
                        : "opacity-70 hover:opacity-100",
                    )}
                  >
                    {im && (
                      // eslint-disable-next-line @next/next/no-img-element -- MinIO variants, sized by the box
                      <img
                        src={im.thumbUrl}
                        alt=""
                        loading="lazy"
                        className="absolute inset-0 h-full w-full object-cover"
                        style={focalStyle(im.focalX, im.focalY)}
                      />
                    )}
                    {p.isAnchor && (
                      <Star
                        size={9}
                        className="absolute top-0.5 right-0.5 fill-amber-400 text-amber-400 drop-shadow"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
