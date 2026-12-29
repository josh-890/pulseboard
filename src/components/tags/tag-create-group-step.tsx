"use client";

import { useMemo } from "react";
import { ListTodo, Lock, Plus } from "lucide-react";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import type { PaletteGroup } from "@/lib/services/tag-service";
import type { GroupSuggestion } from "@/lib/tag-rank";
import { wordTier } from "@/lib/tag-rank";
import { TagNameClashHint } from "./tag-name-clash-hint";

export type TagCreateGroupStepProps = {
  /** the name the tag will get (kebab-case) */
  name: string;
  /** what is typed into the box now — filters the groups */
  groupQuery: string;
  suggestions: GroupSuggestion<PaletteGroup>[];
  /** every group this entity may use, in palette order */
  groups: PaletteGroup[];
  creating: boolean;
  onCreate: (group: PaletteGroup) => void;
  /** take the clash hint's qualified name */
  onRename: (name: string) => void;
};

/** a group: colour dot, name, one-per-item / workflow marks */
function groupLabel(group: PaletteGroup) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span className="inline-block size-2 shrink-0 rounded-full" style={{ backgroundColor: group.color }} aria-hidden="true" />
      <span className="truncate">{group.name}</span>
      {group.isExclusive && <Lock size={10} aria-label="one per item" />}
      {group.kind === "WORKFLOW" && <ListTodo size={11} aria-label="workflow" />}
    </span>
  );
}

// The second step of "+ Create …" in the tag palette (2026-12-29, agreed with the user): which group the new tag goes
// into. Suggested first (the name's prefix, the groups of similar tags, the group last used) — the best one is
// preselected, so Enter, Enter creates as fast as before; then every group. Typing filters the groups by name;
// Esc goes back to the search.
export function TagCreateGroupStep({ name, groupQuery, suggestions, groups, creating, onCreate, onRename }: TagCreateGroupStepProps) {
  const q = groupQuery.trim();
  const suggested = useMemo(() => (q ? suggestions.filter((s) => wordTier(s.group.name, q)) : suggestions), [q, suggestions]);
  const others = useMemo(() => {
    const taken = new Set(suggested.map((s) => s.group.id));
    const rest = groups.filter((g) => !taken.has(g.id));
    if (!q) return rest;
    return rest
      .map((g, i) => ({ g, i, m: wordTier(g.name, q) }))
      .filter((x) => x.m)
      .sort((a, b) => a.m!.tier - b.m!.tier || a.i - b.i)
      .map((x) => x.g);
  }, [groups, suggested, q]);
  const firstGroup = suggested[0]?.group ?? others[0];

  return (
    <>
      <div className="flex items-center gap-2 border-b px-3 py-2 text-sm" data-testid="tag-create-step">
        <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">
          Group for “<span className="font-mono font-medium">{name}</span>”
        </span>
        <span className="shrink-0 text-[11px] text-muted-foreground">Enter create · Esc back</span>
      </div>
      {firstGroup && <TagNameClashHint name={name} groupName={firstGroup.name} onUseSuggestion={onRename} className="mx-3 mt-2" />}
      {suggested.length > 0 && (
        <CommandGroup heading="Suggested">
          {suggested.map((s) => (
            <CommandItem
              key={s.group.id}
              value={`suggested:${s.group.id}`}
              onSelect={() => onCreate(s.group)}
              disabled={creating}
              className="gap-2 py-2"
              data-testid={`tag-create-group-${s.group.name}`}
            >
              <span className="min-w-0 flex-1">
                {groupLabel(s.group)}
              </span>
              <span className="truncate text-xs text-muted-foreground">{s.reasons.join(" · ")}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      )}
      {others.length > 0 && (
        <CommandGroup heading={suggested.length > 0 ? "All groups" : "Groups"}>
          {others.map((g) => (
            <CommandItem
              key={g.id}
              value={`group:${g.id}`}
              onSelect={() => onCreate(g)}
              disabled={creating}
              className="gap-2 py-2"
              data-testid={`tag-create-group-${g.name}`}
            >
              {groupLabel(g)}
            </CommandItem>
          ))}
        </CommandGroup>
      )}
      {suggested.length === 0 && others.length === 0 && (
        <div className="py-6 text-center text-sm text-muted-foreground">No group matches “{q}”.</div>
      )}
    </>
  );
}
