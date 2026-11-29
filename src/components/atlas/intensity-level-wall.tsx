"use client";

import { useCallback, useMemo, useState } from "react";
import { Star } from "lucide-react";
import { LevelWallCard } from "@/components/atlas/level-wall-card";
import { LevelOrderToggle } from "@/components/atlas/level-order-toggle";
import { LevelWallPanel } from "@/components/atlas/level-wall-panel";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { TrailScope } from "@/components/shared/trail-scope";
import { useStoredValue } from "@/lib/hooks/use-stored-value";
import type { LevelOrder } from "@/lib/intensity-atlas";
import { levelWallRows, type WallEntry } from "@/lib/intensity-level-wall";
import { cn } from "@/lib/utils";
import type { IntensityLevelWall as WallData } from "@/lib/services/intensity-atlas-service";

export type IntensityLevelWallProps = {
  data: WallData;
};

const SEGMENT = "px-2.5 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring";
const ON = "bg-rose-500/15 text-rose-600 dark:text-rose-400";
const OFF = "text-muted-foreground hover:bg-white/10 hover:text-foreground";

// The Level wall (2026-11-29): a row per level, a column per scenario, every
// act and act · actlet combination rated at its level with its anchors (or the
// latest photos as samples). Down a column the steps within a scenario, across
// a row the same level elsewhere. Pointing at an entry lights up its act's
// family; a click opens the panel to move it (level, points).
export function IntensityLevelWall({ data }: IntensityLevelWallProps) {
  const [order, setOrder] = useStoredValue<LevelOrder>("atlas.intensity.order", "asc");
  const [gapMode, setGapMode] = useStoredValue<"on" | "off">("atlas.levels.gaps", "off");
  const gaps = gapMode === "on";
  const [hovered, setHovered] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const close = useCallback(() => setSelectedKey(null), []);

  const entries = useMemo(() => data.entries.filter((e) => gaps || !e.gap), [data.entries, gaps]);
  const rows = useMemo(() => {
    const r = levelWallRows(entries);
    return order === "asc" ? r : r.reverse();
  }, [entries, order]);
  const cells = useMemo(() => {
    const m = new Map<string, WallEntry[]>();
    for (const e of entries) {
      const k = `${e.level}|${e.scenarioId}`;
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return m;
  }, [entries]);
  const scenarios = data.scenarios.filter((s) => entries.some((e) => e.scenarioId === s.id));
  // The selected entry from the latest data — after a change it has moved
  const selected = data.entries.find((e) => e.key === selectedKey) ?? null;
  const focusAct = hovered ?? selected?.actId ?? null;

  if (data.entries.every((e) => e.gap)) {
    return <p className="rounded-2xl border border-white/20 bg-card/70 p-12 text-center text-sm text-muted-foreground shadow-md backdrop-blur-sm">No photos are rated with an act yet. Rate one in a set&rsquo;s viewer with A.</p>;
  }

  return (
    <TrailScope title="Atlas · Level wall">
      <div className={cn("space-y-4 pb-20", selected && "sm:pr-96")}>
        <div className="flex flex-wrap items-center gap-3">
          <LevelOrderToggle order={order} onChange={setOrder} />
          <button
            type="button"
            aria-pressed={gaps}
            onClick={() => setGapMode(gaps ? "off" : "on")}
            title="Also the catalog's acts that have no photo yet, at their level"
            className={cn("rounded-lg border border-white/15 bg-background/60 text-xs", SEGMENT, gaps ? ON : OFF)}
          >
            Show catalog gaps
          </button>
          <span className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Star size={12} className="fill-amber-400 text-amber-400" aria-hidden="true" /> anchor
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-3 w-2.5 rounded-sm outline-1 outline-dashed outline-white/50" aria-hidden="true" /> sample (no anchor yet)
            </span>
          </span>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-white/20 bg-card/70 shadow-md backdrop-blur-sm">
          <table className="w-full min-w-max border-collapse text-sm" data-testid="level-wall">
            <thead>
              <tr className="border-b border-white/10">
                <th scope="col" className="w-16 px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Level
                </th>
                {scenarios.map((s) => (
                  <th key={s.id} scope="col" className="min-w-[12rem] border-l border-white/10 px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((level) => {
                const empty = scenarios.every((s) => !cells.has(`${level}|${s.id}`));
                return (
                  <tr key={level} className="border-b border-white/5 align-top last:border-b-0" data-testid="wall-row" data-level={level}>
                    <th scope="row" className={cn("px-2 text-left", empty ? "py-0.5" : "py-2")}>
                      {empty ? <span className="text-[10px] tabular-nums text-muted-foreground/60">{level}</span> : <IntensityValue value={level} max={data.max} className="text-xs" />}
                    </th>
                    {scenarios.map((s) => (
                      <td key={s.id} className={cn("border-l border-white/10 px-2", empty ? "py-0.5" : "py-2")}>
                        <div className="flex flex-wrap gap-2">
                          {(cells.get(`${level}|${s.id}`) ?? []).map((e) => (
                            <LevelWallCard
                              key={e.key}
                              entry={e}
                              thumbs={data.thumbs}
                              dim={focusAct !== null && focusAct !== e.actId}
                              family={focusAct === e.actId}
                              selected={selectedKey === e.key}
                              onHover={setHovered}
                              onOpen={() => setSelectedKey(selectedKey === e.key ? null : e.key)}
                            />
                          ))}
                        </div>
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <LevelWallPanel
          key={selected.key}
          entry={selected}
          entries={data.entries}
          scenarioName={data.scenarios.find((s) => s.id === selected.scenarioId)?.name ?? ""}
          max={data.max}
          thumbs={data.thumbs}
          onClose={close}
        />
      )}
    </TrailScope>
  );
}
