"use client";

import { useMemo, useState } from "react";
import { Check, Plus } from "lucide-react";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { COMPARE_MAX } from "@/lib/intensity-level-wall";
import { cn } from "@/lib/utils";
import type { CompareCandidate } from "@/lib/services/intensity-atlas-service";

export type CompareAddPickerProps = {
  candidates: CompareCandidate[];
  /** The keys on the stage */
  chosen: string[];
  max: number;
  onAdd: (key: string) => void;
  disabled?: boolean;
};

// The compare stage's "+ Add" (2026-11-29): any act or act · actlet combination
// rated, from any scenario — searched by name, scenario or level, grouped by
// scenario and ordered by level. The ones on the stage are ticked.
export function CompareAddPicker({ candidates, chosen, max, onAdd, disabled }: CompareAddPickerProps) {
  const [open, setOpen] = useState(false);
  const full = chosen.length >= COMPARE_MAX;
  const groups = useMemo(() => {
    const m = new Map<string, CompareCandidate[]>();
    for (const c of [...candidates].sort((x, y) => x.level - y.level || x.name.localeCompare(y.name)))
      m.set(c.scenarioName, [...(m.get(c.scenarioName) ?? []), c]);
    return [...m];
  }, [candidates]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled || full}
          title={full ? `At most ${COMPARE_MAX} entries` : "Add an act or a combination from any scenario"}
          className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-700 transition-colors hover:bg-rose-500/20 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 dark:text-rose-300"
        >
          <Plus size={13} aria-hidden="true" /> Add
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(22rem,calc(100vw-2rem))] p-0" align="start">
        <Command>
          <CommandInput placeholder="Act, actlet, scenario or level…" />
          <CommandList className="max-h-[60vh]">
            <CommandEmpty>Nothing rated by that name.</CommandEmpty>
            {groups.map(([scenario, list]) => (
              <CommandGroup key={scenario} heading={scenario}>
                {list.map((c) => {
                  const on = chosen.includes(c.key);
                  return (
                    <CommandItem
                      key={c.key}
                      value={`${c.key} ${c.scenarioName} ${c.name} ${c.level}`}
                      keywords={[c.scenarioName, c.name, String(c.level)]}
                      disabled={on}
                      onSelect={() => {
                        onAdd(c.key);
                        setOpen(false);
                      }}
                      data-testid="compare-add-option"
                      className={cn("gap-2", on && "opacity-60")}
                    >
                      <IntensityValue value={c.level} max={max} className="text-[11px]" />
                      <span className="min-w-0 flex-1 truncate">{c.name}</span>
                      <span className="text-[11px] tabular-nums text-muted-foreground">{c.photos}</span>
                      {on && <Check size={13} className="text-rose-500" aria-label="On the stage" />}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
