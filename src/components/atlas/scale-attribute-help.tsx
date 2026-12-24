"use client";

import { useOpenPhoto } from "@/components/atlas/calibration-photo-viewer";
import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ANCHOR_ORDER, anchorLabel, anchorsAt, ANCHORS, isOpening, type LevelExample, READING_RULES, SIGNS } from "@/lib/scale-anchors";
import { ATTRIBUTE_HELP } from "@/lib/scale-explanations";
import { cn } from "@/lib/utils";

export type ScaleAttributeHelpProps = {
  attribute: { key: string; name: string; levels: { ordinal: number; name: string }[] };
  /** the level set on this photo — marked in the list */
  current?: number;
  /** VP / VA: the example photos per stage and anatomy anchor, shown under stages 1–3 */
  examples?: LevelExample[];
  thumbOf?: (profileId: string) => string | null;
  children: ReactNode;
};

// The explanation of an axis on hover or focus (2026-12-21): what it measures, what it does not, every level with its
// meaning — the level set on this photo marked. The wording lives in src/lib/scale-explanations.ts. VP / VA stages 1–3
// list their anatomy anchors with sign and example photos (2026-12-22).
export function ScaleAttributeHelp({ attribute, current, examples, thumbOf, children }: ScaleAttributeHelpProps) {
  const openPhoto = useOpenPhoto();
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
                <span className="min-w-0 space-y-1">
                  <span className="block">{help?.levels[l.ordinal] ?? l.name}</span>
                  {anchorsAt(attribute.key, l.ordinal).length > 0 && (
                    <span className="flex flex-wrap gap-2">
                      {anchorsAt(attribute.key, l.ordinal).map((a) => {
                        const of = (examples ?? []).filter((e) => e.attributeKey === attribute.key && e.ordinal === l.ordinal && e.anchor === a.key);
                        return (
                          <span key={a.key} className="flex items-center gap-1" title={SIGNS[attribute.key as "VP" | "VA"][l.ordinal]?.[a.key]}>
                            <span className="text-muted-foreground text-[10px]">{anchorLabel(a)}</span>
                            {of.map((e) => {
                              const t = thumbOf?.(e.profileId);
                              // eslint-disable-next-line @next/next/no-img-element -- local media thumbnails
                              return t ? <img key={e.id} src={t} alt="" onDoubleClick={() => openPhoto(e.profileId, { ids: (examples ?? []).filter((x) => x.attributeKey === attribute.key && x.ordinal === l.ordinal).map((x) => x.profileId), label: `examples of ${attribute.key} ${l.ordinal}` })} className="h-8 w-8 cursor-zoom-in rounded object-cover" loading="lazy" /> : null;
                            })}
                          </span>
                        );
                      })}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
          {isOpening(attribute.key) && ANCHOR_ORDER[attribute.key].length > 0 && (
            <div className="space-y-1 border-t border-white/10 pt-2">
              {ANCHORS[attribute.key].filter((a) => a.mechanism).map((a) => (
                <p key={a.key}><span className="font-mono">{a.key}</span> <span className="font-medium">{anchorLabel(a)}</span>: {a.mechanism}{a.stage3 && <span className="text-muted-foreground"> — stage 3: {a.stage3}</span>}</p>
              ))}
              <p className="font-medium">Anchor: {ANCHOR_ORDER[attribute.key].map((q, i) => `${i + 1}. ${q}`).join(" ")}</p>
              <p className="text-muted-foreground">{READING_RULES[attribute.key].map((r) => `${r.name}: ${r.rule}`).join(" · ")}</p>
            </div>
          )}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
