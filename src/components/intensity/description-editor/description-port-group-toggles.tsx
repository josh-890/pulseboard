"use client";

import { cn } from "@/lib/utils";
import { PORT_GROUPS, type Closeness } from "./description-port-groups";

export type DescriptionPortGroupTogglesProps = { shown: Set<Closeness>; onToggle: (g: Closeness) => void };

// The small toggles g · i · ni (2026-12-16): which port groups a canvas menu lists
export function DescriptionPortGroupToggles({ shown, onToggle }: DescriptionPortGroupTogglesProps) {
  return (
    <span className="ml-auto flex gap-0.5" role="group" aria-label="Port groups">
      {PORT_GROUPS.map((g) => (
        <button key={g.id} type="button" aria-pressed={shown.has(g.id)} onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onToggle(g.id); }}
          title={`${shown.has(g.id) ? "Hide" : "Show"} the ${g.label} ports`} data-testid={`graph-port-group-${g.short}`}
          className={cn("min-w-6 rounded border px-1 text-[10px] font-semibold leading-4 transition-colors duration-150",
            shown.has(g.id) ? "border-sky-300/70 bg-sky-500/30 text-white" : "border-white/20 text-white/50 hover:text-white")}>{g.short}</button>
      ))}
    </span>
  );
}
