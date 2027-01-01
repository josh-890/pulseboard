"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { SearchSyntaxChips } from "@/components/shared/search-syntax-hint";
import { TAG_SEARCH_FIELDS } from "@/lib/search-fields";
import { ListTodo, Lock, Plus } from "lucide-react";
import { toast } from "sonner";
import { CommandDialog, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { createInlineTagAction } from "@/lib/actions/tag-actions";
import { toTagName } from "@/lib/tag-names";
import { rankTags, suggestCreateGroups } from "@/lib/tag-rank";
import type { TaggableEntity } from "@/lib/services/entity-tag-service";
import type { PaletteGroup, PaletteTag } from "@/lib/services/tag-service";
import { TagCreateGroupStep } from "./tag-create-group-step";
import { TagPaletteItem, type TagPaletteRowState } from "./tag-palette-item";

type PaletteData = { groups: PaletteGroup[]; tags: PaletteTag[]; recentIds?: string[] };

// The last list per entity type, shown at once when the palette opens; every
// open also re-reads the catalogue (2026-10-14: a tag added under Settings →
// Tags was missing until a full reload, because this cache lived for the tab)
const paletteCache = new Map<TaggableEntity, Promise<PaletteData>>();

function fetchPaletteData(entityType: TaggableEntity): Promise<PaletteData> {
  return fetch(`/api/tags/palette?entityType=${entityType}`).then((r) => {
    if (!r.ok) throw new Error(`palette ${r.status}`);
    return r.json() as Promise<PaletteData>;
  });
}

const LAST_GROUP_KEY = (entityType: TaggableEntity) => `pulseboard:tag-create-group:${entityType}`;

function readLastGroup(entityType: TaggableEntity): string | null {
  try {
    return localStorage.getItem(LAST_GROUP_KEY(entityType));
  } catch {
    return null;
  }
}

function writeLastGroup(entityType: TaggableEntity, groupId: string) {
  try {
    localStorage.setItem(LAST_GROUP_KEY(entityType), groupId);
  } catch {
    // Per-viewer convenience only
  }
}

const ENTITY_NOUN: Record<TaggableEntity, string> = {
  PERSON: "person",
  SESSION: "session",
  SET: "set",
  MEDIA_ITEM: "image",
  PROJECT: "project",
  ARCHIVE_FOLDER: "folder",
  CHANNEL: "channel",
  LABEL: "label",
  ARTIST: "artist",
};

const ENTITY_PLURAL: Record<TaggableEntity, string> = {
  PERSON: "people",
  SESSION: "sessions",
  SET: "sets",
  MEDIA_ITEM: "images",
  PROJECT: "projects",
  ARCHIVE_FOLDER: "folders",
  CHANNEL: "channels",
  LABEL: "labels",
  ARTIST: "artists",
};

const RECENT_MAX = 8;

export type TagPaletteProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entityType: TaggableEntity;
  /** Direct tags of the single item being tagged */
  selectedTagIds?: string[];
  /** Tags the single item inherits, by id → "from set …" (2027-01-01): shown on the row, choosing sets it here too */
  inheritedFrom?: Record<string, string>;
  /** Toggle one tag; the palette stays open for the next one */
  onToggle?: (tag: PaletteTag, on: boolean) => void;
  /**
   * Bulk mode: how many of the `selectionSize` selected items carry each tag.
   * Rows show ✓ (all) / – (some) / blank (none); choosing a row adds the tag
   * to all, or removes it when every item already has it.
   */
  selectionCounts?: Record<string, number>;
  selectionSize?: number;
  /** Pick mode: choosing a tag hands it over and closes (arming, slot setup) */
  onPick?: (tag: PaletteTag) => void;
  /** Overrides the dialog title */
  title?: string;
  /** Search text to start with (read on mount — mount the palette per use) */
  initialQuery?: string;
};

// ADR-0033 tag palette (cmdk), the tagging twin of the collection quick-add palette (ADR-0019). Rebuilt 2026-12-29
// (agreed with the user — cmdk never re-sorted its groups and matched the group name, so "sceni" listed 79 tags of
// 29 groups with theme-scenic far down):
// - empty box: "On this …" (the tags set) · "Recent" (last set by hand on this kind of item) · the groups to browse;
// - typing: one flat list ranked by src/lib/tag-rank.ts (name and aliases: exact · prefix · word start · contained),
//   "● Group ›" on each row, the typed letters marked, the best hit preselected; near misses apart as "Similar";
// - "+ Create …" opens a second step: the group, suggested ones first (Enter, Enter creates).
// The search syntax (name:, group:, =x, !x, mar*) still works. cmdk keeps the keyboard; the order is ours.
export function TagPalette({
  open,
  onOpenChange,
  entityType,
  selectedTagIds = [],
  inheritedFrom,
  onToggle,
  selectionCounts,
  selectionSize,
  onPick,
  title,
  initialQuery,
}: TagPaletteProps) {
  const isBulk = selectionCounts !== undefined && selectionSize !== undefined;
  const pick = !!onPick;
  const rowState = (tagId: string): TagPaletteRowState => {
    if (onPick) return "none";
    if (isBulk) {
      const n = selectionCounts[tagId] ?? 0;
      return n === 0 ? "none" : n >= selectionSize ? "all" : "some";
    }
    return selectedTagIds.includes(tagId) ? "all" : "none";
  };
  const [data, setData] = useState<PaletteData | null>(null);
  const [query, setQuery] = useState(initialQuery ?? "");
  // the second step of Create: the name it saves, and what is typed to filter the groups
  const [createStep, setCreateStep] = useState<{ name: string; groupQuery: string } | null>(null);
  const [isCreating, startCreate] = useTransition();
  // the highlighted row — steered when the step changes (cmdk would keep a value that is gone)
  const [active, setActive] = useState("");

  useEffect(() => {
    if (!open) return;
    let alive = true;
    let freshArrived = false;
    const cached = paletteCache.get(entityType);
    cached
      ?.then((d) => {
        if (alive && !freshArrived) setData(d);
      })
      .catch(() => {});
    const fresh = fetchPaletteData(entityType);
    paletteCache.set(entityType, fresh);
    fresh
      .then((d) => {
        freshArrived = true;
        if (alive) setData(d);
      })
      .catch(() => {
        // Keep the last good list; only complain when there is nothing to show
        if (cached) paletteCache.set(entityType, cached);
        else paletteCache.delete(entityType);
        if (alive && !cached) toast.error("Could not load tags");
      });
    return () => {
      alive = false;
    };
  }, [open, entityType]);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      // In the group step, Esc (or a click outside) goes back to the search first
      if (!next && createStep) {
        setCreateStep(null);
        setActive("__create__");
        return;
      }
      if (!next) setQuery("");
      onOpenChange(next);
    },
    [onOpenChange, createStep],
  );

  const groups = useMemo(() => data?.groups ?? [], [data]);
  const tags = useMemo(() => data?.tags ?? [], [data]);
  const fitsGroup = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const g of groups) m.set(g.id, g.typicalLevel === entityType);
    return m;
  }, [groups, entityType]);
  const tagsByGroup = useMemo(() => {
    const m = new Map<string, PaletteTag[]>();
    for (const t of tags) m.set(t.group.id, [...(m.get(t.group.id) ?? []), t]);
    return m;
  }, [tags]);
  const byId = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const trimmed = query.trim();
  const norm = trimmed.toLowerCase();
  // The name a Create would save — the one spelling (kebab-case)
  const asTagName = toTagName(trimmed);
  const exactMatch = useMemo(
    () =>
      !!norm &&
      tags.some(
        (t) =>
          t.name.toLowerCase() === norm ||
          t.slug === asTagName ||
          (t.aliases ?? []).some((a) => a.name.toLowerCase() === norm || toTagName(a.name) === asTagName),
      ),
    [tags, norm, asTagName],
  );
  const showCreate = !!asTagName && !exactMatch && groups.length > 0;

  const ranked = useMemo(
    () =>
      rankTags(trimmed, tags, (t) => ({
        name: t.name,
        aliases: (t.aliases ?? []).map((a) => a.name),
        group: t.group.name,
        fits: fitsGroup.get(t.group.id) ?? false,
        usage: t.usageCount,
      })),
    [trimmed, tags, fitsGroup],
  );

  // Empty box: the tags on this item (bulk: on some or all), then the recent ones not set
  const onThis = useMemo(() => {
    if (pick) return [];
    const ids = isBulk ? Object.keys(selectionCounts).filter((id) => (selectionCounts[id] ?? 0) > 0) : selectedTagIds;
    return ids.map((id) => byId.get(id)).filter((t): t is PaletteTag => !!t);
  }, [pick, isBulk, selectionCounts, selectedTagIds, byId]);
  const recent = useMemo(() => {
    const set = new Set(onThis.map((t) => t.id));
    return (data?.recentIds ?? [])
      .filter((id) => !set.has(id))
      .map((id) => byId.get(id))
      .filter((t): t is PaletteTag => !!t)
      .slice(0, RECENT_MAX);
  }, [data, onThis, byId]);

  const lastGroupId = readLastGroup(entityType);
  const suggestions = useMemo(
    () =>
      createStep
        ? suggestCreateGroups(createStep.name, tags, (t) => ({ name: t.name, groupId: t.group.id }), groups, lastGroupId)
        : asTagName && showCreate
          ? suggestCreateGroups(asTagName, tags, (t) => ({ name: t.name, groupId: t.group.id }), groups, lastGroupId, 1)
          : [],
    [createStep, asTagName, showCreate, tags, groups, lastGroupId],
  );
  const createHint = suggestions[0]?.group ?? groups.find((g) => g.id === lastGroupId) ?? null;

  const openCreateStep = () => {
    const best = suggestCreateGroups(asTagName, tags, (t) => ({ name: t.name, groupId: t.group.id }), groups, lastGroupId, 1)[0];
    setCreateStep({ name: asTagName, groupQuery: "" });
    setActive(best ? `suggested:${best.group.id}` : groups[0] ? `group:${groups[0].id}` : "");
  };

  const choose = (tag: PaletteTag) => {
    if (onPick) {
      onPick(tag);
      handleOpenChange(false);
      return;
    }
    // Some or none → add to all; all → remove from all
    onToggle?.(tag, rowState(tag.id) !== "all");
    setQuery("");
  };

  const create = (group: PaletteGroup) => {
    const name = createStep?.name;
    if (!name) return;
    startCreate(async () => {
      const res = await createInlineTagAction(group.id, name);
      if (!res.success || !res.id) {
        toast.error(res.error ?? "Failed to create tag");
        return;
      }
      writeLastGroup(entityType, group.id);
      const created: PaletteTag = {
        id: res.id,
        name,
        slug: name,
        description: null,
        parentId: null,
        typicalLevel: null,
        sortOrder: Number.MAX_SAFE_INTEGER,
        group: {
          id: group.id,
          name: group.name,
          slug: "",
          color: group.color,
          isExclusive: group.isExclusive,
          domain: "ANY",
          typicalLevel: group.typicalLevel,
          kind: group.kind,
        },
        aliases: [],
        usageCount: 0,
      };
      // Every palette (any entity type) re-reads the catalogue next time
      paletteCache.clear();
      setData((d) => (d ? { ...d, tags: [...d.tags, created] } : d));
      setCreateStep(null);
      setActive("");
      if (onPick) {
        onPick(created);
        setQuery("");
        onOpenChange(false);
      } else {
        onToggle?.(created, true);
        setQuery("");
      }
      toast.success(`Created “${name}” in ${group.name}`);
    });
  };

  const countOf = (t: PaletteTag) => {
    const state = rowState(t.id);
    return isBulk && state !== "none" ? `${selectionCounts[t.id] ?? 0}/${selectionSize}` : t.usageCount ? String(t.usageCount) : "";
  };
  const item = (section: string, t: PaletteTag, showGroup: boolean, hit?: (typeof ranked.hits)[number]) => (
    <TagPaletteItem
      key={`${section}:${t.id}`}
      value={`${section}:${t.id}`}
      tag={t}
      state={rowState(t.id)}
      pick={pick}
      onSelect={() => choose(t)}
      showGroup={showGroup}
      parentName={t.parentId ? byId.get(t.parentId)?.name : undefined}
      ranges={hit?.ranges}
      alias={hit?.alias}
      aliasRanges={hit?.aliasRanges}
      count={countOf(t)}
      inherited={isBulk || pick ? undefined : inheritedFrom?.[t.id]}
    />
  );

  const dialogTitle =
    title ??
    (isBulk
      ? `Tag ${selectionSize} ${selectionSize === 1 ? ENTITY_NOUN[entityType] : ENTITY_PLURAL[entityType]}`
      : `Tag this ${ENTITY_NOUN[entityType]}`);
  const noun = isBulk ? "selection" : ENTITY_NOUN[entityType];

  return (
    <CommandDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={dialogTitle}
      shouldFilter={false}
      value={active}
      onValueChange={setActive}
    >
      {createStep ? (
        <CommandInput
          key="group"
          placeholder="Type to filter the groups…"
          value={createStep.groupQuery}
          onValueChange={(v) => setCreateStep((s) => (s ? { ...s, groupQuery: v } : s))}
          aria-label="Filter the groups"
          autoFocus
        />
      ) : (
        <CommandInput
          key="search"
          placeholder={`${dialogTitle} — type to find or create…`}
          value={query}
          onValueChange={setQuery}
          aria-label="Search or create a tag"
          autoFocus
        />
      )}
      {!createStep && <SearchSyntaxChips query={query} fields={TAG_SEARCH_FIELDS} className="border-b px-3 py-1.5" />}
      <CommandList className="max-h-[420px]">
        {!data ? (
          <div className="py-6 text-center text-sm text-muted-foreground">Loading tags…</div>
        ) : createStep ? (
          <TagCreateGroupStep
            name={createStep.name}
            groupQuery={createStep.groupQuery}
            suggestions={suggestions}
            groups={groups}
            creating={isCreating}
            onCreate={create}
            onRename={(name) => setCreateStep((s) => (s ? { ...s, name: toTagName(name) } : s))}
          />
        ) : trimmed ? (
          <>
            {ranked.hits.length > 0 && (
              <CommandGroup heading={`${ranked.hits.length} ${ranked.hits.length === 1 ? "match" : "matches"}`} data-testid="tag-palette-matches">
                {ranked.hits.map((h) => item("hit", h.tag, true, h))}
              </CommandGroup>
            )}
            {ranked.similar.length > 0 && (
              <CommandGroup heading="Similar" data-testid="tag-palette-similar">
                {ranked.similar.map((h) => item("similar", h.tag, true, h))}
              </CommandGroup>
            )}
            {ranked.hits.length === 0 && ranked.similar.length === 0 && !showCreate && (
              <div className="py-6 text-center text-sm text-muted-foreground">No matching tags.</div>
            )}
            {showCreate && (
              <CommandGroup heading="Create">
                <CommandItem
                  value="__create__"
                  onSelect={openCreateStep}
                  className="gap-2 py-2"
                  data-testid="tag-palette-create"
                >
                  <Plus className="size-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">
                    Create “<span className="font-mono font-medium">{asTagName}</span>”
                    {createHint && (
                      <>
                        {" "}in{" "}
                        <span className="inline-flex items-center gap-1 font-medium">
                          <span className="inline-block size-2 rounded-full" style={{ backgroundColor: createHint.color }} />
                          {createHint.name}
                        </span>
                      </>
                    )}
                  </span>
                  <span className="text-[11px] text-muted-foreground">choose group ›</span>
                </CommandItem>
              </CommandGroup>
            )}
          </>
        ) : (
          <>
            {onThis.length > 0 && (
              <CommandGroup heading={`On this ${noun}`} data-testid="tag-palette-on-this">
                {onThis.map((t) => item("on", t, true))}
              </CommandGroup>
            )}
            {recent.length > 0 && (
              <CommandGroup heading="Recent" data-testid="tag-palette-recent">
                {recent.map((t) => item("recent", t, true))}
              </CommandGroup>
            )}
            {groups.map((g) => {
              const list = tagsByGroup.get(g.id) ?? [];
              if (list.length === 0) return null;
              return (
                <CommandGroup
                  key={g.id}
                  heading={
                    <span className="flex items-center gap-1.5">
                      <span className="inline-block size-2 rounded-full" style={{ backgroundColor: g.color }} />
                      {g.name}
                      {g.isExclusive && <Lock size={10} aria-label="one per item" />}
                      {g.kind === "WORKFLOW" && <ListTodo size={11} aria-label="workflow" />}
                    </span>
                  }
                >
                  {list.map((t) => item("group", t, false))}
                </CommandGroup>
              );
            })}
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}
