"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Columns3, LayoutGrid, Settings2, Star, X } from "lucide-react";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { IntensityStepInput } from "@/components/settings/intensity/intensity-step-input";
import { useLevelEdit } from "@/components/atlas/use-level-edit";
import { formatPoints, intensityCap } from "@/lib/intensity";
import { compareHref, entriesMoved, familyOf, neighboursOf, rowOf, type WallEntry } from "@/lib/intensity-level-wall";
import { cn, focalStyle } from "@/lib/utils";
import type { IntensityLevelWall } from "@/lib/services/intensity-atlas-service";

export type LevelWallPanelProps = {
  entry: WallEntry;
  entries: WallEntry[];
  scenarioName: string;
  max: number;
  thumbs: IntensityLevelWall["thumbs"];
  onClose: () => void;
};

const LABEL = "text-xs font-medium text-muted-foreground";
const moves = (n: number) => `moves ${n} entr${n === 1 ? "y" : "ies"} on the wall`;

// The Level wall's side panel (2026-11-29): one entry large, its act's level
// and its actlets' points editable as in the catalog — the entry moves to its
// new row behind it, so the change is seen where it was judged. No overlay:
// the wall stays visible and live.
export function LevelWallPanel({ entry, entries, scenarioName, max, thumbs, onClose }: LevelWallPanelProps) {
  const { saveLevel, savePoints } = useLevelEdit();
  const actLevel = entry.level - entry.step;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(e.target instanceof HTMLInputElement)) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <aside
      aria-label={`Entry ${entry.name}`}
      data-testid="wall-panel"
      className="fixed inset-x-0 bottom-0 z-40 max-h-[70vh] overflow-y-auto border-t border-white/20 bg-background/95 p-4 shadow-2xl backdrop-blur-md sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:max-h-none sm:w-96 sm:border-l sm:border-t-0"
    >
      <div className="mb-3 flex items-start gap-2">
        <IntensityValue value={entry.level} max={max} className="mt-0.5 text-sm" />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold leading-tight">{entry.name}</h2>
          <p className="text-xs text-muted-foreground">
            {scenarioName}
            {!entry.gap && ` · ${entry.photos} photo${entry.photos === 1 ? "" : "s"} · ${entry.people} ${entry.people === 1 ? "person" : "people"}`}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      {entry.gap ? (
        <p className="mb-4 rounded-lg border border-dashed border-white/15 p-4 text-center text-sm text-muted-foreground">
          No photos yet — rate one in a set&rsquo;s viewer with A.
        </p>
      ) : (
        <>
          <div className="mb-1 grid grid-cols-3 gap-1.5">
            {entry.shown.map((s) => {
              const t = thumbs[s.mediaItemId];
              return (
                <div
                  key={s.mediaItemId}
                  className={cn("relative aspect-[3/4] overflow-hidden rounded-md bg-muted/30", s.sample && "opacity-70 outline-1 outline-dashed outline-white/40")}
                >
                  {t && (
                    // eslint-disable-next-line @next/next/no-img-element -- MinIO variants, sized by the box
                    <img src={t.url} alt="" className="absolute inset-0 h-full w-full object-cover" style={focalStyle(t.focalX, t.focalY)} />
                  )}
                  {!s.sample && <Star size={13} className="absolute right-1 top-1 fill-amber-400 text-amber-400 drop-shadow" aria-label="Anchor" />}
                </div>
              );
            })}
          </div>
          <p className="mb-4 text-xs text-muted-foreground">
            {entry.shown[0]?.sample ? "Samples — the latest rated. Make anchors with ★ in the Atlas." : "The band's anchors."}
          </p>
        </>
      )}

      <div className="space-y-3">
        <div className="space-y-1">
          <span className={LABEL}>Level of {entry.actName}</span>
          <div className="flex items-center gap-2">
            <IntensityStepInput
              key={`${entry.actId}-${actLevel}`}
              value={actLevel}
              label={`Level of ${entry.actName}`}
              max={intensityCap(max)}
              onCommit={(level) => saveLevel(entry.actId, level)}
              className="w-20"
            />
            <span className="text-xs text-muted-foreground">{moves(entriesMoved(entries, { actId: entry.actId }))}</span>
          </div>
        </div>
        {entry.actlets.map((a) => (
          <div key={a.id} className="space-y-1">
            <span className={LABEL}>
              Points of {a.name} <span className="tabular-nums">({formatPoints(a.points)})</span>
            </span>
            <div className="flex items-center gap-2">
              <IntensityStepInput
                key={`${a.id}-${a.points}`}
                value={a.points}
                label={`Points of ${a.name}`}
                prefix="+"
                allowNegative
                onCommit={(points) => savePoints(a.id, points)}
                className="w-20"
              />
              <span className="text-xs text-muted-foreground">{moves(entriesMoved(entries, { actletId: a.id }))}</span>
            </div>
          </div>
        ))}
      </div>

      {!entry.gap && (
        <div className="mt-5 space-y-1.5">
          <span className={LABEL}>Compare large, side by side</span>
          <div className="flex flex-wrap gap-1.5" data-testid="wall-presets">
            {(
              [
                ["Its steps", "The act alone and all its combinations", familyOf(entries, entry.key)],
                ["This level", "The same level in every scenario", rowOf(entries, entry.key)],
                ["Neighbours", "The nearest level below and above in this scenario", neighboursOf(entries, entry.key)],
              ] as const
            ).map(([label, title, group]) =>
              group.length >= 2 ? (
                <Link
                  key={label}
                  href={compareHref(group.map((x) => x.key))}
                  title={`${title} — ${group.length} entries`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-700 transition-colors hover:bg-rose-500/20 dark:text-rose-300"
                >
                  <Columns3 size={13} aria-hidden="true" /> {label} <span className="tabular-nums opacity-70">{group.length}</span>
                </Link>
              ) : (
                <span key={label} title={`${title} — nothing else there`} className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-muted-foreground/60">
                  <Columns3 size={13} aria-hidden="true" /> {label}
                </span>
              ),
            )}
          </div>
        </div>
      )}

      <div className="mt-5 flex flex-wrap gap-2">
        {!entry.gap && (
          <Link
            href={`/atlas/intensity/${entry.actId}#band-${entry.comboKey || "act"}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs transition-colors hover:bg-white/10"
          >
            <LayoutGrid size={13} aria-hidden="true" /> All its photos
          </Link>
        )}
        <Link
          href="/settings/catalogs/intensity"
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
        >
          <Settings2 size={13} aria-hidden="true" /> Catalog
        </Link>
      </div>
    </aside>
  );
}
