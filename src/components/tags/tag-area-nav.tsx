"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Search } from "lucide-react";
import type { OutlineArea } from "@/lib/tag-areas";
import { rankTags } from "@/lib/tag-rank";
import { cn } from "@/lib/utils";

/** What the navigation needs of a group: its tags with counts */
export type NavGroup = { id: string; name: string; color: string; tags: { id: string; name: string; count: number; aliases: string[] }[] };

export type TagAreaNavProps = {
  outline: OutlineArea<NavGroup>[];
  selected: string | null;
  onSelect: (sectionId: string) => void;
  /** a search hit: its section is chosen, the tag ringed */
  onFind: (sectionId: string, tagId: string) => void;
};

const sum = (groups: NavGroup[]) => groups.reduce((n, g) => n + g.tags.reduce((m, t) => m + t.count, 0), 0);

// The Tags page navigation (2026-12-31): the tag areas with their sections (the Composer's paths and sections — one
// structure for every tag view), each with how much its tags carry and a bar; empty ones pale; areas fold. The search
// on top ranks tags like the palette and jumps to the hit.
export function TagAreaNav({ outline, selected, onSelect, onFind }: TagAreaNavProps) {
  const [folded, setFolded] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");

  const sectionOfGroup = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of outline) for (const s of a.sections) for (const g of s.groups) m.set(g.id, s.id);
    return m;
  }, [outline]);
  const hits = useMemo(() => {
    if (!search.trim()) return [];
    const all = outline.flatMap((a) => a.sections.flatMap((s) => s.groups.flatMap((g) => g.tags.map((t) => ({ g, t })))));
    const r = rankTags(search, all, ({ g, t }) => ({ name: t.name, group: g.name, aliases: t.aliases, usage: t.count }));
    return [...r.hits, ...r.similar].slice(0, 10).map((h) => h.tag);
  }, [outline, search]);
  const max = Math.max(1, ...outline.flatMap((a) => a.sections.map((s) => sum(s.groups))));

  const pick = (sectionId: string, tagId: string) => {
    onFind(sectionId, tagId);
    setSearch("");
  };

  return (
    <nav aria-label="Tag areas" className="space-y-2" data-testid="tag-area-nav">
      <div className="relative">
        <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-muted/30 px-2.5">
          <Search size={14} className="text-muted-foreground" aria-hidden="true" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && hits[0]) pick(sectionOfGroup.get(hits[0].g.id) ?? "", hits[0].t.id);
              if (e.key === "Escape") setSearch("");
            }}
            placeholder="Find a tag…"
            aria-label="Find a tag"
            data-testid="tag-area-search"
            className="h-9 min-w-0 flex-1 bg-transparent text-sm placeholder:text-muted-foreground focus:outline-none"
          />
        </div>
        {search.trim() && (
          <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-lg border border-white/15 bg-background/95 p-1 shadow-lg backdrop-blur-md" role="listbox" aria-label="Found tags">
            {hits.length === 0 && <li className="px-2 py-1.5 text-xs text-muted-foreground">No tag matches.</li>}
            {hits.map(({ g, t }, i) => (
              <li key={t.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={i === 0}
                  onClick={() => pick(sectionOfGroup.get(g.id) ?? "", t.id)}
                  data-testid={`tag-area-hit-${t.id}`}
                  className={cn(
                    "flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-sm transition-colors duration-150 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                    i === 0 && "bg-muted/40",
                  )}
                >
                  <span className="inline-block size-2 shrink-0 rounded-full" style={{ backgroundColor: g.color }} aria-hidden="true" />
                  <span className="truncate text-xs text-muted-foreground">{g.name} ›</span>
                  <span className="truncate">{t.name}</span>
                  <span className="ml-auto text-xs tabular-nums text-muted-foreground">{t.count || "–"}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ul className="space-y-1">
        {outline.map((a) => {
          const key = a.id ?? "without-area";
          const isFolded = folded.has(key);
          const n = sum(a.sections.flatMap((s) => s.groups));
          return (
            <li key={key}>
              <button
                type="button"
                aria-expanded={!isFolded}
                onClick={() =>
                  setFolded((f) => {
                    const next = new Set(f);
                    if (next.has(key)) next.delete(key);
                    else next.add(key);
                    return next;
                  })
                }
                data-testid={`tag-area-${key}`}
                className={cn(
                  "flex w-full items-center gap-1 rounded-md px-1.5 py-1 text-left text-xs font-semibold tracking-wide uppercase transition-colors duration-150 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                  a.id === null ? "text-amber-700 dark:text-amber-300" : "text-foreground/80",
                )}
              >
                {isFolded ? <ChevronRight size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />}
                <span className="flex-1 truncate">{a.name}</span>
                <span className="font-normal tabular-nums text-muted-foreground normal-case">{n.toLocaleString()}</span>
              </button>
              {!isFolded && (
                <ul className="mt-0.5 space-y-px">
                  {a.sections.map((s) => {
                    const c = sum(s.groups);
                    const active = selected === s.id;
                    return (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() => onSelect(s.id)}
                          aria-current={active ? "true" : undefined}
                          data-testid={`tag-section-${s.id}`}
                          className={cn(
                            "w-full rounded-md py-1 pr-1.5 pl-5 text-left text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                            active ? "bg-primary/15 text-primary" : "hover:bg-muted/40",
                            c === 0 && !active && "text-muted-foreground/60",
                          )}
                        >
                          <span className="flex items-center gap-1.5">
                            <span className="flex-1 truncate">{s.name}</span>
                            {!s.inComposer && a.id !== null && (
                              <span className="text-[9px] text-muted-foreground/70" title="Not asked in the Composer">
                                ◌
                              </span>
                            )}
                            <span className="text-xs tabular-nums text-muted-foreground">{c ? c.toLocaleString() : "–"}</span>
                          </span>
                          <span className="mt-0.5 block h-0.5 overflow-hidden rounded-full bg-muted/60" aria-hidden="true">
                            {c > 0 && <span className="block h-full rounded-full bg-primary/60" style={{ width: `${Math.max(3, (c / max) * 100)}%` }} />}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
