"use client";

import { Trash2 } from "lucide-react";
import { InlineEditable } from "@/components/shared/inline-editable";
import {
  createIntensitySignAction,
  createIntensitySignGroupAction,
  deleteIntensitySignGroupAction,
  renameIntensitySignGroupAction,
} from "@/lib/actions/intensity-catalog-actions";
import type { IntensityCatalog } from "@/lib/services/intensity-catalog-service";
import { IntensityAddInput } from "./intensity-add-input";
import { IntensitySignRow } from "./intensity-sign-row";
import { useCatalogCall } from "./use-catalog-call";

export type IntensitySignsPanelProps = {
  signs: IntensityCatalog["signs"];
  groups: IntensityCatalog["signGroups"];
};

const card = "space-y-2 rounded-2xl border border-white/20 bg-card/70 p-3 shadow-sm backdrop-blur-md dark:border-white/10";

// The signs (2026-11-30) as the extras are laid out: those that combine freely
// on the left, a new group and one card per group (one per person and photo)
// on the right.
export function IntensitySignsPanel({ signs, groups }: IntensitySignsPanelProps) {
  const { call, run } = useCatalogCall();
  return (
    <div className="grid items-start gap-3 sm:grid-cols-2" data-testid="intensity-signs">
      <section aria-label="Signs without a group" className={card}>
        <header className="flex items-center justify-between px-1">
          <h3 className="text-sm font-semibold">No group</h3>
          <span className="text-muted-foreground text-[11px]">any combination</span>
        </header>
        {signs.filter((x) => !x.groupId).length === 0 && <p className="text-muted-foreground px-1 text-xs italic">No signs yet.</p>}
        <ul className="space-y-1.5">
          {signs
            .filter((x) => !x.groupId)
            .map((x) => (
              <IntensitySignRow key={x.id} sign={x} groups={groups} />
            ))}
        </ul>
        <IntensityAddInput placeholder="New sign…" label="Add a sign without a group" onAdd={(name) => call(() => createIntensitySignAction(name, 0, null))} />
      </section>
      <div className="space-y-3">
        <section aria-label="New sign group" className={card}>
          <h3 className="px-1 text-sm font-semibold">New group</h3>
          <p className="text-muted-foreground px-1 text-xs">Signs in a group exclude each other on a photo — like tied or restrained.</p>
          <IntensityAddInput placeholder="Group name…" label="Add a sign group" onAdd={(name) => call(() => createIntensitySignGroupAction(name))} />
        </section>
        {groups.map((g) => {
          const members = signs.filter((x) => x.groupId === g.id);
          return (
            <section key={g.id} aria-label={`Sign group ${g.name}`} className={card}>
              <header className="flex items-center gap-1">
                <InlineEditable value={g.name} onSave={(name) => call(() => renameIntensitySignGroupAction(g.id, name))} className="min-w-0 flex-1 px-1">
                  <h3 className="truncate text-sm font-semibold">{g.name}</h3>
                </InlineEditable>
                <span className="text-muted-foreground text-[11px]">pick one</span>
                <button
                  type="button"
                  onClick={() => run(() => deleteIntensitySignGroupAction(g.id))}
                  aria-label={`Delete group ${g.name}`}
                  title="Delete the group — its signs stay, ungrouped"
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive rounded p-1 transition-colors"
                >
                  <Trash2 size={12} aria-hidden="true" />
                </button>
              </header>
              {members.length === 0 && <p className="text-muted-foreground px-1 text-xs italic">No signs in this group yet.</p>}
              <ul className="space-y-1.5">
                {members.map((x) => (
                  <IntensitySignRow key={x.id} sign={x} groups={groups} />
                ))}
              </ul>
              <IntensityAddInput placeholder="New sign…" label={`Add a sign to ${g.name}`} onAdd={(name) => call(() => createIntensitySignAction(name, 0, g.id))} />
            </section>
          );
        })}
      </div>
    </div>
  );
}
