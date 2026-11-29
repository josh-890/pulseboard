"use client";

import { Check, Plus, Star } from "lucide-react";
import { formatPoints } from "@/lib/intensity";
import type { WallEntry } from "@/lib/intensity-level-wall";
import { cn, focalStyle } from "@/lib/utils";
import type { IntensityLevelWall } from "@/lib/services/intensity-atlas-service";

export type LevelWallCardProps = {
  entry: WallEntry;
  thumbs: IntensityLevelWall["thumbs"];
  dim: boolean;
  family: boolean;
  selected: boolean;
  onHover: (actId: string | null) => void;
  onOpen: () => void;
  /** In the compare tray */
  comparing: boolean;
  onCompare: () => void;
};

/** One entry: the act, or its step ("+0.5 Arched"), with up to three photos */
export function LevelWallCard({ entry: e, thumbs, dim, family, selected, onHover, onOpen, comparing, onCompare }: LevelWallCardProps) {
  const combo = e.comboKey !== "";
  return (
    <div className="group/card relative">
    <button
      type="button"
      onClick={onOpen}
      onMouseEnter={() => onHover(e.actId)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(e.actId)}
      onBlur={() => onHover(null)}
      aria-pressed={selected}
      data-testid="wall-entry"
      data-act={e.actId}
      title={`${e.name}${e.gap ? " — no photos yet" : ` — ${e.photos} photo${e.photos === 1 ? "" : "s"}`}`}
      className={cn(
        "w-40 rounded-lg border p-1.5 text-left transition-[opacity,box-shadow,border-color] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
        e.gap ? "border-dashed border-white/20 bg-transparent" : "border-white/15 bg-background/50 hover:border-rose-500/40",
        dim && "opacity-30",
        family && "border-rose-500/50 shadow-[0_0_0_1px] shadow-rose-500/30",
        selected && "ring-2 ring-rose-500",
      )}
    >
      <div className="mb-1 min-w-0 leading-tight">
        {combo ? (
          <>
            <span className="block truncate text-[11px] text-muted-foreground">{e.actName}</span>
            <span className="block truncate text-xs font-semibold">
              <span className="tabular-nums text-rose-600 dark:text-rose-400">{formatPoints(e.step)}</span> {e.actlets.map((a) => a.name).join(" + ")}
            </span>
          </>
        ) : (
          <span className="block truncate text-xs font-semibold">{e.actName}</span>
        )}
      </div>
      {e.gap ? (
        <span className="block py-2 text-center text-[11px] italic text-muted-foreground">no photos</span>
      ) : (
        <>
          <div className="flex gap-1">
            {e.shown.map((s) => {
              const t = thumbs[s.mediaItemId];
              return (
                <div key={s.mediaItemId} className={cn("relative aspect-[3/4] flex-1 overflow-hidden rounded bg-muted/30", s.sample && "opacity-60 outline-1 outline-dashed outline-white/40")}>
                  {t && (
                    // eslint-disable-next-line @next/next/no-img-element -- MinIO variants, sized by the box
                    <img src={t.url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" style={focalStyle(t.focalX, t.focalY)} />
                  )}
                  {!s.sample && <Star size={10} className="absolute right-0.5 top-0.5 fill-amber-400 text-amber-400 drop-shadow" aria-hidden="true" />}
                </div>
              );
            })}
            {Array.from({ length: Math.max(0, 3 - e.shown.length) }, (_, i) => (
              <div key={`e${i}`} className="aspect-[3/4] flex-1" aria-hidden="true" />
            ))}
          </div>
          <span className="mt-1 block text-[10px] text-muted-foreground">
            {e.photos} photo{e.photos === 1 ? "" : "s"} · {e.people} {e.people === 1 ? "person" : "people"}
          </span>
        </>
      )}
    </button>
    {!e.gap && (
      <button
        type="button"
        onClick={onCompare}
        aria-pressed={comparing}
        aria-label={comparing ? `Take ${e.name} out of the comparison` : `Add ${e.name} to the comparison`}
        title={comparing ? "In the comparison — click to take it out" : "Add to the comparison"}
        data-testid="wall-compare-toggle"
        className={cn(
          "absolute bottom-1 right-1 rounded-md p-0.5 transition-opacity focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
          comparing ? "bg-rose-500 text-white opacity-100" : "bg-background/80 text-muted-foreground opacity-50 hover:text-foreground group-hover/card:opacity-100 [@media(hover:none)]:opacity-100",
        )}
      >
        {comparing ? <Check size={12} aria-hidden="true" /> : <Plus size={12} aria-hidden="true" />}
      </button>
    )}
    </div>
  );
}
