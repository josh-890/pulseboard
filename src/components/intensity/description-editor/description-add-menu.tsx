"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export type DescriptionAddItem = { group: string; label: string; hint?: string; onPick: () => void };

export type DescriptionAddMenuProps = { items: DescriptionAddItem[]; label: string; text?: string };

// The one quiet "+" of a place in a sentence (layout review L3, 2026-12-15 — Notion / Linear "add property"): what can
// still be set there, grouped; a set value shows as its chip, never as a dashed placeholder.
export function DescriptionAddMenu({ items, label, text }: DescriptionAddMenuProps) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={label} title={label}
          className="inline-flex h-5 items-center gap-0.5 rounded-full px-1.5 text-[11px] text-white/40 transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 [@media(pointer:coarse)]:h-8">
          <Plus size={11} aria-hidden="true" />{text}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="dark max-h-72 w-60 overflow-y-auto border-white/15 bg-zinc-900 p-1 text-white">
        <ul aria-label={label}>
          {groups.map((g) => (
            <li key={g}>
              <p className="px-2 pt-1.5 text-[10px] uppercase tracking-wider text-white/40">{g}</p>
              <ul>
                {items.filter((i) => i.group === g).map((i, k) => (
                  <li key={`${g}-${k}`}>
                    <button type="button" title={i.hint} onClick={() => { i.onPick(); setOpen(false); }} className="w-full rounded px-2 py-1 text-left text-[12px] hover:bg-white/10">
                      {i.label}
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
