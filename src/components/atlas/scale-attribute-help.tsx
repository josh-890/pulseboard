"use client";

import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ATTRIBUTE_HELP } from "@/lib/scale-explanations";
import { cn } from "@/lib/utils";

export type ScaleAttributeHelpProps = {
  attribute: { key: string; name: string; levels: { ordinal: number; name: string }[] };
  /** the level set on this photo — marked in the list */
  current?: number;
  children: ReactNode;
};

// The explanation of an axis on hover or focus (2026-12-21): what it measures, what it does not, every level with its
// meaning — the level set on this photo marked. The wording lives in src/lib/scale-explanations.ts.
export function ScaleAttributeHelp({ attribute, current, children }: ScaleAttributeHelpProps) {
  const help = ATTRIBUTE_HELP[attribute.key];
  return (
    <TooltipProvider delayDuration={250}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" className="min-w-0 cursor-help truncate rounded text-left underline decoration-dotted decoration-white/30 underline-offset-4 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
            {children}
          </button>
        </TooltipTrigger>
        <TooltipContent side="left" sideOffset={8} className="bg-card text-foreground max-w-md space-y-2 border border-white/20 p-3 text-left text-xs shadow-xl" data-testid={`scale-help-${attribute.key}`}>
          <p className="text-sm font-semibold"><span className="font-mono">{attribute.key}</span> {attribute.name}</p>
          {help && <p>{help.what}</p>}
          {help?.not && <p className="text-muted-foreground">{help.not}</p>}
          <ol className="space-y-1">
            {attribute.levels.map((l) => (
              <li key={l.ordinal} aria-current={l.ordinal === (current ?? 0) ? "true" : undefined} className={cn("flex gap-2 rounded px-1 py-0.5", l.ordinal === (current ?? 0) && "bg-rose-500/15 ring-1 ring-rose-400/40")}>
                <span className="text-muted-foreground w-3 shrink-0 text-right font-mono tabular-nums">{l.ordinal}</span>
                <span>{help?.levels[l.ordinal] ?? l.name}</span>
              </li>
            ))}
          </ol>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
