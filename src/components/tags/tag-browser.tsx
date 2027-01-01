"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Pencil, Settings2 } from "lucide-react";
import type { NearDuplicatePair } from "@/lib/services/tag-service";
import type { TagCounts, TagCover, TagTreeGroup } from "@/lib/services/tag-browse-service";
import type { OutlineArea } from "@/lib/tag-areas";
import { useStoredValue } from "@/lib/hooks/use-stored-value";
import { cn } from "@/lib/utils";
import { TagAreaNav, type NavGroup } from "./tag-area-nav";
import { TagCatalogTree } from "./tag-catalog-tree";

export type TagBrowserProps = {
  outline: OutlineArea<TagTreeGroup>[];
  covers: Record<string, TagCover>;
  nearDuplicates: NearDuplicatePair[];
};

const total = (c: TagCounts) => c.person + c.session + c.set + c.media + c.project + c.archive;

const pill = (active: boolean) =>
  cn(
    "rounded-md px-2 py-0.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
    active ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground",
  );

// The Tags page (2026-12-31, with the user — master-detail like Eagle / Lightroom / digiKam): left the tag areas ›
// sections (the Composer's structure, the same in every tag view), right the chosen section's groups as picture tiles.
// "Edit" turns the tiles into the managing rows of before (ticks, bulk bar, drag, keys, clean-up filters) for this
// section or all; a right-click on a tile opens its ⋯ menu without it. The section, mode, order and the unused switch
// are remembered per browser.
export function TagBrowser({ outline, covers, nearDuplicates }: TagBrowserProps) {
  const [stored, setStored] = useStoredValue<string>("pulseboard.tags.section", "");
  const [mode, setMode] = useStoredValue<"view" | "edit">("pulseboard.tags.mode", "view");
  const [order, setOrder] = useStoredValue<"catalogue" | "count">("pulseboard.tags.order", "catalogue");
  const [unused, setUnused] = useStoredValue<"fold" | "show">("pulseboard.tags.unused", "fold");
  const [scope, setScope] = useState<"section" | "all">("section");
  const [highlight, setHighlight] = useState<string | null>(null);

  const sections = useMemo(() => outline.flatMap((a) => a.sections.map((s) => ({ area: a, section: s }))), [outline]);
  const used = (gs: TagTreeGroup[]) => gs.some((g) => g.tags.some((t) => total(t.counts) > 0));
  const current =
    sections.find((x) => x.section.id === stored) ?? sections.find((x) => used(x.section.groups)) ?? sections[0] ?? null;

  const navOutline = useMemo<OutlineArea<NavGroup>[]>(
    () =>
      outline.map((a) => ({
        ...a,
        sections: a.sections.map((s) => ({
          ...s,
          groups: s.groups.map((g) => ({
            id: g.id,
            name: g.name,
            color: g.color,
            tags: g.tags.map((t) => ({ id: t.id, name: t.name, count: total(t.counts), aliases: (t.aliases ?? []).map((x) => x.name) })),
          })),
        })),
      })),
    [outline],
  );

  const select = (id: string) => {
    setStored(id);
    setHighlight(null);
    setScope("section");
  };
  const editing = mode === "edit";
  // ⋯ › Relations… on a tile: switch to Edit with that tag's relations open (2027-01-01)
  const [inspectOnEdit, setInspectOnEdit] = useState<string | null>(null);
  const allGroups = useMemo(() => outline.flatMap((a) => a.sections.flatMap((s) => s.groups)), [outline]);
  const allTags = useMemo(() => allGroups.flatMap((g) => g.tags), [allGroups]);
  const groups = editing && scope === "all" ? allGroups : (current?.section.groups ?? []);
  const tagsHere = groups.reduce((n, g) => n + g.tags.length, 0);
  const usedHere = groups.reduce((n, g) => n + g.tags.filter((t) => total(t.counts) > 0).length, 0);

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="md:sticky md:top-2 md:max-h-[calc(100vh-7rem)] md:self-start md:overflow-y-auto md:pr-1">
        <TagAreaNav
          outline={navOutline}
          selected={current?.section.id ?? null}
          onSelect={select}
          onFind={(sectionId, tagId) => {
            setStored(sectionId);
            setScope("section");
            // a folded unused tag has to show to be found
            if (!sections.find((x) => x.section.id === sectionId)?.section.groups.some((g) => g.tags.some((t) => t.id === tagId && total(t.counts) > 0)))
              setUnused("show");
            setHighlight(tagId);
          }}
        />
      </aside>

      <section aria-label={current ? `${current.area.name} › ${current.section.name}` : "Tags"} className="min-w-0 space-y-4" data-testid="tag-browser-detail">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold leading-tight" data-testid="tag-browser-title">
              {editing && scope === "all" ? (
                "All tags"
              ) : current ? (
                <>
                  <span className="text-muted-foreground">{current.area.name} › </span>
                  {current.section.name}
                </>
              ) : (
                "No tags"
              )}
            </h2>
            <p className="text-xs text-muted-foreground tabular-nums">
              {usedHere} of {tagsHere} tags used · {groups.length} group{groups.length === 1 ? "" : "s"}
            </p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {!editing && (
              <>
                <div className="flex rounded-lg border border-white/15 p-0.5" role="group" aria-label="Order">
                  <button type="button" className={pill(order === "catalogue")} aria-pressed={order === "catalogue"} onClick={() => setOrder("catalogue")}>
                    Catalogue order
                  </button>
                  <button type="button" className={pill(order === "count")} aria-pressed={order === "count"} onClick={() => setOrder("count")} data-testid="tag-browser-by-count">
                    By count
                  </button>
                </div>
                <div className="flex rounded-lg border border-white/15 p-0.5" role="group" aria-label="Unused tags">
                  <button type="button" className={pill(unused === "fold")} aria-pressed={unused === "fold"} onClick={() => setUnused("fold")}>
                    Used
                  </button>
                  <button type="button" className={pill(unused === "show")} aria-pressed={unused === "show"} onClick={() => setUnused("show")} data-testid="tag-browser-all">
                    All
                  </button>
                </div>
              </>
            )}
            {editing && (
              <>
                <div className="flex rounded-lg border border-white/15 p-0.5" role="group" aria-label="Edit scope">
                  <button type="button" className={pill(scope === "section")} aria-pressed={scope === "section"} onClick={() => setScope("section")}>
                    This section
                  </button>
                  <button type="button" className={pill(scope === "all")} aria-pressed={scope === "all"} onClick={() => setScope("all")} data-testid="tag-browser-scope-all">
                    All sections
                  </button>
                </div>
                <Link
                  href="/settings/catalogs/composer"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <Settings2 size={12} aria-hidden="true" /> Edit areas
                </Link>
              </>
            )}
            <button
              type="button"
              aria-pressed={editing}
              onClick={() => {
                setInspectOnEdit(null);
                setMode(editing ? "view" : "edit");
              }}
              data-testid="tag-browser-edit"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                editing ? "border-primary/50 bg-primary/15 text-primary" : "border-white/15 text-muted-foreground hover:text-foreground",
              )}
            >
              <Pencil size={12} aria-hidden="true" /> {editing ? "Done" : "Edit"}
            </button>
          </div>
        </header>

        <TagCatalogTree
          key={`${editing ? "edit" : "view"}:${editing && scope === "all" ? "all" : (current?.section.id ?? "")}`}
          groups={groups}
          nearDuplicates={nearDuplicates}
          display={editing ? "rows" : "tiles"}
          covers={covers}
          order={order}
          showUnused={unused === "show"}
          highlightId={highlight}
          catalog={allTags}
          initialInspect={editing ? inspectOnEdit : null}
          onRelations={(id) => {
            setInspectOnEdit(id);
            setMode("edit");
          }}
        />
      </section>
    </div>
  );
}
