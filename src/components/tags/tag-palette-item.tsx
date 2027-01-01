"use client";

import type { ReactNode } from "react";
import { Check, Minus } from "lucide-react";
import { CommandItem } from "@/components/ui/command";
import type { PaletteTag } from "@/lib/services/tag-service";
import type { Range } from "@/lib/tag-rank";
import { cn } from "@/lib/utils";

export type TagPaletteRowState = "all" | "some" | "none";

export type TagPaletteItemProps = {
  /** unique per section (a tag may show under "On this" and under its group) */
  value: string;
  tag: PaletteTag;
  state: TagPaletteRowState;
  /** pick mode: no tick, no aria-checked */
  pick: boolean;
  onSelect: () => void;
  /** "● Group ›" before the name — the flat lists; the group browse has its heading */
  showGroup: boolean;
  parentName?: string;
  /** where the query sits in the name */
  ranges?: readonly Range[];
  /** the alias that matched, and where */
  alias?: string;
  aliasRanges?: readonly Range[];
  /** the right-hand number: usage, or "n/N" in bulk */
  count: string;
  /** "from set …" — the item already carries it by inheritance; choosing it sets it here too (2027-01-01) */
  inherited?: string;
};

/** The text with the given ranges marked (merged, in order) */
function highlight(text: string, ranges: readonly Range[] = []): ReactNode {
  if (ranges.length === 0) return text;
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [s, e] of sorted) {
    const last = merged.at(-1);
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  const out: ReactNode[] = [];
  let at = 0;
  for (const [s, e] of merged) {
    if (s > at) out.push(text.slice(at, s));
    out.push(
      <mark key={s} className="rounded-sm bg-primary/20 px-px font-semibold text-foreground">
        {text.slice(s, e)}
      </mark>,
    );
    at = e;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

// One tag row of the tag palette (2026-12-29): tick / mixed, "● Group ›" in the flat lists, the name with the
// typed letters marked, "⊂ parent", the aliases (the one that matched marked), "↳ from set …" when the item inherits
// it (2027-01-01), usage or the bulk count.
export function TagPaletteItem({
  value,
  tag,
  state,
  pick,
  onSelect,
  showGroup,
  parentName,
  ranges,
  alias,
  aliasRanges,
  count,
  inherited,
}: TagPaletteItemProps) {
  const aliases = tag.aliases ?? [];
  return (
    <CommandItem
      value={value}
      onSelect={onSelect}
      className="gap-2 py-2"
      aria-checked={pick ? undefined : state === "all" ? true : state === "some" ? "mixed" : false}
      data-testid={`tag-palette-item-${tag.name}`}
    >
      {state === "some" ? (
        <Minus className="size-4 shrink-0" aria-hidden="true" />
      ) : (
        <Check className={cn("size-4 shrink-0", state === "all" ? "opacity-100" : "opacity-0")} aria-hidden="true" />
      )}
      <span className="min-w-0 flex-1 truncate">
        {showGroup && (
          <span className="mr-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
            <span className="inline-block size-2 rounded-full" style={{ backgroundColor: tag.group.color }} aria-hidden="true" />
            {tag.group.name} ›
          </span>
        )}
        {highlight(tag.name, ranges)}
        {parentName && <span className="ml-1.5 text-xs text-muted-foreground">⊂ {parentName}</span>}
        {aliases.length > 0 && (
          <span className={cn("ml-1.5 text-xs", alias ? "text-muted-foreground" : "text-muted-foreground/60")}>
            also{" "}
            {aliases.map((a, i) => (
              <span key={a.name}>
                {i > 0 && ", "}
                {a.name === alias ? highlight(a.name, aliasRanges) : a.name}
              </span>
            ))}
          </span>
        )}
      </span>
      {inherited && (
        <span
          className="shrink-0 truncate text-[11px] text-muted-foreground"
          title={`Carried ${inherited} — ${state === "all" ? "set here too" : "choose it to set it here because it struck you"}`}
          data-testid="tag-palette-inherited"
        >
          ↳ {inherited}
        </span>
      )}
      <span className="text-xs tabular-nums text-muted-foreground/70">{count}</span>
    </CommandItem>
  );
}
