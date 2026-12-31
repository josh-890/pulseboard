"use client";

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import type { TagTreeTag } from "@/lib/services/tag-browse-service";
import { rankTags } from "@/lib/tag-rank";
import { cn } from "@/lib/utils";

export type TagPickFieldProps = {
  /** every tag of the catalogue */
  catalog: TagTreeTag[];
  /** not offered (the tag itself, those already linked) */
  exclude?: ReadonlySet<string>;
  placeholder: string;
  onPick: (tag: TagTreeTag) => void;
  testid?: string;
};

// A small "find a tag" field (2026-12-31, the /tags inspector): ranked like the palette (name and aliases, the group
// with "group:"), each hit "● Group › name"; Enter takes the first, Esc clears.
export function TagPickField({ catalog, exclude, placeholder, onPick, testid }: TagPickFieldProps) {
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    if (!q.trim()) return [];
    const pool = exclude ? catalog.filter((t) => !exclude.has(t.id)) : catalog;
    const r = rankTags(q, pool, (t) => ({ name: t.name, group: t.group.name, aliases: (t.aliases ?? []).map((a) => a.name) }));
    return [...r.hits, ...r.similar].slice(0, 8).map((h) => h.tag);
  }, [q, catalog, exclude]);
  const pick = (t: TagTreeTag) => {
    onPick(t);
    setQ("");
  };
  return (
    <div className="relative">
      <div className="flex items-center gap-1.5 rounded-md border border-white/15 bg-background/60 px-2">
        <Plus size={12} className="text-muted-foreground" aria-hidden="true" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && hits[0]) {
              e.preventDefault();
              pick(hits[0]);
            }
            if (e.key === "Escape") setQ("");
          }}
          placeholder={placeholder}
          aria-label={placeholder}
          data-testid={testid}
          className="h-7 min-w-0 flex-1 bg-transparent text-xs placeholder:text-muted-foreground focus:outline-none"
        />
      </div>
      {q.trim() && (
        <ul className="absolute inset-x-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-md border border-white/15 bg-background/95 p-1 shadow-lg backdrop-blur-md" role="listbox" aria-label="Found tags">
          {hits.length === 0 && <li className="px-2 py-1 text-xs text-muted-foreground">No tag matches.</li>}
          {hits.map((t, i) => (
            <li key={t.id}>
              <button
                type="button"
                role="option"
                aria-selected={i === 0}
                onClick={() => pick(t)}
                data-testid={testid ? `${testid}-hit-${t.id}` : undefined}
                className={cn(
                  "flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-xs transition-colors duration-150 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                  i === 0 && "bg-muted/40",
                )}
              >
                <span className="inline-block size-2 shrink-0 rounded-full" style={{ backgroundColor: t.group.color }} aria-hidden="true" />
                <span className="truncate text-muted-foreground">{t.group.name} ›</span>
                <span className="truncate">{t.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
