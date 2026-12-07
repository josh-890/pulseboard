"use client";

import { useMemo } from "react";
import { IntensityValue } from "@/components/intensity/intensity-value";
import type { SessionIntensity } from "@/lib/services/intensity-service";
import { IntensityHoverText } from "@/components/intensity/intensity-hover-text";
import { formatIntensity, formatPoints } from "@/lib/intensity";
import { initialPanelState, personView, relationLabelOf } from "./panel-state";
import { IntensityPanelToggle } from "./intensity-panel-toggle";
import type { SessionIntensityCatalog } from "./types";

export type IntensitySummaryProps = {
  contributions: SessionIntensity;
  catalog: SessionIntensityCatalog;
  /** On a set: ticked acts whose photos are all elsewhere — they don't count here (2026-12-02) */
  excluded?: string[];
  /** The spheres model (S5b): each woman's value from her photo acts, by contribution — replaces the acts' value */
  spheres?: Record<string, { value: number; act: string | null }>;
};

// In the sidebar while the panel is closed: each person's intensity here, and
// the way to open the panel beside the photos.
export function IntensitySummary({ contributions, catalog, excluded = [], spheres }: IntensitySummaryProps) {
  const acts = useMemo(
    () => new Map(catalog.scenarios.flatMap((s) => s.acts.map((a) => [a.id, { level: a.level, name: a.name, scenarioId: s.id, scenario: s.name }] as const))),
    [catalog.scenarios],
  );
  const state = initialPanelState(contributions);
  return (
    <div className="space-y-2">
      {contributions.length === 0 ? (
        <p className="text-sm text-muted-foreground">No one on camera yet.</p>
      ) : (
        <ul className="space-y-1">
          {contributions.map((c) => {
            if (spheres) {
              const s = spheres[c.id];
              return (
                <li key={c.id} className="text-sm">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate">
                      {c.person.name} <span className="text-xs text-muted-foreground">({c.person.icgId})</span>
                    </span>
                    <span className="shrink-0" aria-label={s ? `intensity ${formatIntensity(s.value)}` : "no value"} title={s?.act ?? "No photo act yet"}>
                      <IntensityValue value={s?.value ?? null} max={catalog.max} />
                    </span>
                  </div>
                  {s?.act && <p className="truncate text-[11px] text-muted-foreground">{s.act}</p>}
                </li>
              );
            }
            const p = state[c.id]!;
            const shown = { ...p, acts: p.acts.filter((a) => !a.id || !excluded.includes(a.id)) };
            const v = personView(shown, catalog, acts);
            // Her peak act and the relation lifting it, named (2026-12-03) — the hover says where points come from
            const top = [...v.ticked.values()].reduce<(typeof v.ticked extends Map<string, infer T> ? T : never) | null>((b, t) => (!b || t.value > b.value ? t : b), null);
            const topAct = top ? shown.acts.find((a) => a.actId === top.actId) : undefined;
            const relation = topAct ? relationLabelOf(shown, topAct, catalog) : null;
            return (
              <li key={c.id} className="text-sm">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate">
                    {c.person.name} <span className="text-xs text-muted-foreground">({c.person.icgId})</span>
                  </span>
                  <IntensityHoverText side="left" text={`${v.totalExplain}${relation ? `\nwith ${relation.label} ${formatPoints(relation.points)}` : ""}`} className="shrink-0">
                    <span aria-label={v.total === null ? "no value" : `intensity ${formatIntensity(v.total)}`}>
                      <IntensityValue value={v.total} max={catalog.max} />
                    </span>
                  </IntensityHoverText>
                </div>
                {relation && (
                  <p className="truncate text-[11px] text-muted-foreground" data-testid="summary-relation">
                    {acts.get(top!.actId)?.name} · {relation.label} {formatPoints(relation.points)}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <IntensityPanelToggle className="w-full justify-center" />
    </div>
  );
}
