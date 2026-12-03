"use client";

import { formatPoints } from "@/lib/intensity";

import { X } from "lucide-react";
import { IntensityValue } from "./intensity-value";
import { finalStateLabel, type FinalState } from "@/lib/intensity-participants";
import type { GalleryItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { PhotoIntensity } from "./use-photo-intensity";

export type PhotoActStatesProps = {
  intensity: PhotoIntensity;
  item: GalleryItem;
  /** Opens a state in the card to correct it */
  onOpen: (state: FinalState) => void;
  dark?: boolean;
};

// "On this photo" (2026-12-02, grilling round 3): what stands on the photo, as
// the tile's hover reads it — each act with its participants and actlets, its
// value; a click opens it in the card, × takes the photo back from it. Below,
// the signs per woman.
export function PhotoActStates({ intensity, item, onOpen, dark }: PhotoActStatesProps) {
  const states = intensity.statesOn(item);
  const on = intensity.peopleOn(item);
  const nameOf = (id: string) => (on.leads.find((l) => l.personId === id)?.label ?? id).replace(/ \(.*\)$/, "");
  const linked = intensity.linkedOn(item);
  const muted = dark ? "text-white/55" : "text-muted-foreground";
  const withSigns = on.leads.filter((l) => intensity.signsOn(item, l.contributionId).length > 0);
  if (states.length === 0) return null;
  return (
    <section aria-labelledby="on-this-photo" data-testid="on-this-photo" className={cn("border-t pt-2", dark ? "border-white/10" : "border-border")}>
      <h3 id="on-this-photo" className={cn("mb-1 text-[10px] font-semibold uppercase tracking-wide", muted)}>
        On this photo
      </h3>
      <ul className="space-y-0.5">
        {states.map((s) => {
          const act = intensity.actById.get(s.actId);
          if (!act) return null;
          const label = finalStateLabel(s, act.name, nameOf, (id) => intensity.actletById.get(id));
          const here = linked.filter((l) => l.act.id === s.actId);
          const value = Math.max(...here.map((l) => l.value), act.level);
          // The relation on it, named (2026-12-03)
          const relation = here.map((l) => l.relation).find((r) => r) ?? null;
          return (
            <li key={s.actId} className="flex items-center gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onOpen(s)}
                title="Open to correct it"
                className={cn("flex min-w-0 flex-1 items-center gap-1.5 rounded px-1 py-0.5 text-left text-xs", dark ? "hover:bg-white/10" : "hover:bg-muted")}
              >
                <IntensityValue value={value} max={intensity.catalog.max} className="text-[10px] leading-4" />
                <span className="min-w-0 truncate">
                  {label}
                  {relation && (
                    <span className={muted} data-testid="relation-note">
                      {" "}
                      · {relation.label} {formatPoints(relation.points)}
                    </span>
                  )}
                </span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => intensity.unlink([item], s.parts.map((p) => p.personId), s.actId)}
                aria-label={`Take this photo back from ${label}`}
                title="Take this photo back (the act stays ticked)"
                className={cn("rounded p-0.5", dark ? "text-white/50 hover:bg-white/10 hover:text-white" : "text-muted-foreground hover:bg-muted")}
              >
                <X size={12} aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
      {withSigns.length > 0 && (
        <ul className="mt-1 space-y-0.5">
          {withSigns.map((l) => (
            <li key={l.personId} className="flex flex-wrap items-center gap-1 text-[11px]">
              <span className={muted}>{nameOf(l.personId)}:</span>
              {intensity.signsOn(item, l.contributionId).map((x) => (
                <button
                  key={x.id}
                  type="button"
                  tabIndex={-1}
                  onClick={() => intensity.setSign([item], [l.personId], x.id, false)}
                  title={`Take ${x.name} off`}
                  className={cn("inline-flex items-center gap-0.5 rounded-full border px-1.5 py-px", dark ? "border-white/20 hover:border-white/40" : "border-border hover:bg-muted")}
                >
                  {x.name} <X size={9} aria-hidden />
                </button>
              ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
