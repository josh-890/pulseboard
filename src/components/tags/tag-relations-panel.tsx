"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import type { TagTreeTag } from "@/lib/services/tag-browse-service";
import { createTagAliasAction, deleteTagAliasAction, setTagExtraParentsAction, updateTagDefinitionAction } from "@/lib/actions/tag-actions";
import { impliedBy } from "@/lib/tag-relations";
import { TagPickField } from "./tag-pick-field";

export type TagRelationsPanelProps = {
  tag: TagTreeTag;
  /** every tag of the catalogue (relations cross groups) */
  catalog: TagTreeTag[];
  /** runs an action, toasts an error and refreshes */
  run: (fn: () => Promise<{ success: boolean; error?: string }>, ok?: string) => void;
  onSelect: (tagId: string) => void;
  /** left out when embedded: no close button */
  onClose?: () => void;
  /** inside the tag page's Edit panel (2027-01-01): no header, no aliases (the panel has its own), three columns */
  embedded?: boolean;
};

const chip =
  "inline-flex max-w-full items-center gap-1 rounded-full border border-white/15 bg-muted/40 px-2 py-0.5 text-xs transition-colors duration-150";
const xBtn =
  "rounded-full p-0.5 text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-destructive focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

// The inspector of the Tags page's Edit view (2026-12-31, with the user — the Danbooru / Hydrus way): one tag's
// relations in one place, each editable. Kind of = its own parent (the tree's relation); Implies = its further
// parents (a combination implies its parts); Implied by = every tag right under it, any group; Aliases.
export function TagRelationsPanel({ tag, catalog, run, onSelect, onClose, embedded = false }: TagRelationsPanelProps) {
  const byId = useMemo(() => new Map(catalog.map((t) => [t.id, t])), [catalog]);
  const children = useMemo(() => impliedBy(tag.id, catalog), [tag.id, catalog]);
  const [alias, setAlias] = useState("");
  const parent = tag.parentId ? byId.get(tag.parentId) : undefined;
  const linked = new Set([tag.id, ...(tag.parentId ? [tag.parentId] : []), ...tag.extraParentIds]);

  const name = (t: TagTreeTag) => (
    <button
      type="button"
      onClick={() => onSelect(t.id)}
      className="min-w-0 truncate text-left hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      title={`${t.group.name} › ${t.name} — show its relations`}
    >
      <span className="text-muted-foreground">{t.group.name} › </span>
      {t.name}
    </button>
  );

  return (
    <aside
      aria-label={`Relations of ${tag.name}`}
      data-testid="tag-relations"
      className={
        embedded
          ? "grid gap-4 border-t border-white/10 pt-3 sm:grid-cols-3"
          : "space-y-4 rounded-2xl border border-white/15 bg-card/70 p-4 shadow-sm backdrop-blur-sm lg:sticky lg:top-2 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto"
      }
    >
      {!embedded && (
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] tracking-wide text-muted-foreground uppercase">{tag.group.name}</p>
          <h3 className="truncate text-base font-semibold">
            <Link href={`/tags/${tag.id}`} className="hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
              {tag.name}
            </Link>
          </h3>
          {tag.description && <p className="mt-0.5 line-clamp-3 text-xs text-muted-foreground">{tag.description}</p>}
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close the relations" className={xBtn}>
            <X size={14} />
          </button>
        )}
      </header>
      )}

      <section className="space-y-1.5" aria-label="Kind of">
        <h4 className="text-xs font-semibold">Kind of</h4>
        <p className="text-[11px] text-muted-foreground">Its own parent — the tree shows it under that tag when both share a group.</p>
        {parent ? (
          <span className={chip} data-testid="tag-relations-parent">
            {name(parent)}
            <button type="button" aria-label={`Remove ${parent.name} as parent`} className={xBtn} onClick={() => run(() => updateTagDefinitionAction(tag.id, { parentId: null }), "Parent removed")}>
              <X size={11} />
            </button>
          </span>
        ) : (
          <p className="text-xs text-muted-foreground">– a top tag –</p>
        )}
        <TagPickField
          catalog={catalog}
          exclude={linked}
          placeholder={parent ? "Another parent instead…" : "Set a parent…"}
          testid="tag-relations-set-parent"
          onPick={(p) => run(() => updateTagDefinitionAction(tag.id, { parentId: p.id }), `Now a kind of “${p.name}”`)}
        />
      </section>

      <section className="space-y-1.5" aria-label="Implies">
        <h4 className="text-xs font-semibold">Implies</h4>
        <p className="text-[11px] text-muted-foreground">Further parents — a combination implies its parts (bikini-lift → bikini). Filtering by one finds this tag too.</p>
        <div className="flex flex-wrap gap-1">
          {tag.extraParentIds.length === 0 && <span className="text-xs text-muted-foreground">– nothing further –</span>}
          {tag.extraParentIds.map((id) => {
            const p = byId.get(id);
            if (!p) return null;
            return (
              <span key={id} className={chip} data-testid={`tag-relations-implies-${id}`}>
                {name(p)}
                <button
                  type="button"
                  aria-label={`No longer implies ${p.name}`}
                  className={xBtn}
                  onClick={() => run(() => setTagExtraParentsAction(tag.id, tag.extraParentIds.filter((x) => x !== id)), `No longer implies “${p.name}”`)}
                >
                  <X size={11} />
                </button>
              </span>
            );
          })}
        </div>
        <TagPickField
          catalog={catalog}
          exclude={linked}
          placeholder="Also implies…"
          testid="tag-relations-add-implies"
          onPick={(p) => run(() => setTagExtraParentsAction(tag.id, [...tag.extraParentIds, p.id]), `Now implies “${p.name}”`)}
        />
      </section>

      <section className="space-y-1.5" aria-label="Implied by">
        <h4 className="text-xs font-semibold">
          Implied by <span className="font-normal tabular-nums text-muted-foreground">{children.length}</span>
        </h4>
        {children.length === 0 ? (
          <p className="text-xs text-muted-foreground">– no tag under it –</p>
        ) : (
          <ul className="space-y-0.5" data-testid="tag-relations-children">
            {children.map((c) => (
              <li key={c.id} className="flex items-center gap-1.5 text-xs">
                <span className="inline-block size-1.5 shrink-0 rounded-full" style={{ backgroundColor: c.group.color }} aria-hidden="true" />
                {name(c)}
                <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">{c.parentId === tag.id ? "kind of" : "implies"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {!embedded && (
      <section className="space-y-1.5" aria-label="Aliases">
        <h4 className="text-xs font-semibold">Aliases</h4>
        <div className="flex flex-wrap gap-1">
          {(tag.aliases ?? []).length === 0 && <span className="text-xs text-muted-foreground">– none –</span>}
          {(tag.aliases ?? []).map((a) => (
            <span key={a.id} className={chip}>
              {a.name}
              <button type="button" aria-label={`Remove the alias ${a.name}`} className={xBtn} onClick={() => run(() => deleteTagAliasAction(a.id), `Alias “${a.name}” removed`)}>
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
        <input
          value={alias}
          onChange={(e) => setAlias(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            const n = alias.trim();
            if (!n) return;
            setAlias("");
            run(() => createTagAliasAction(tag.id, n), `Alias “${n}” added`);
          }}
          placeholder="Add an alias — Enter"
          aria-label="Add an alias"
          className="h-7 w-full rounded-md border border-white/15 bg-background/60 px-2 text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
        />
      </section>
      )}
    </aside>
  );
}
