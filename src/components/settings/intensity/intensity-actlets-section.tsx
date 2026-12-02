"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { InlineEditable } from "@/components/shared/inline-editable";
import { TagPicker } from "@/components/shared/tag-picker";
import {
  createIntensityActletAction,
  createIntensityActletGroupAction,
  deleteIntensityActletAction,
  deleteIntensityActletGroupAction,
  getIntensityActletUsageAction,
  moveIntensityActletAction,
  setIntensityActletGroupSideAction,
  setIntensityActletGroupPartnerAction,
  setIntensityActletTagsAction,
  updateIntensityActletAction,
} from "@/lib/actions/intensity-catalog-actions";
import { formatIntensity } from "@/lib/intensity";
import type { IntensityActletUsage, IntensityCatalog } from "@/lib/services/intensity-catalog-service";
import { IntensityAddInput } from "./intensity-add-input";
import { IntensityStepInput } from "./intensity-step-input";
import { useCatalogCall } from "./use-catalog-call";

type Act = IntensityCatalog["scenarios"][number]["acts"][number];
type Actlet = Act["actlets"][number];

export type IntensityActletsSectionProps = {
  act: Act;
};

const LABEL = "text-muted-foreground block text-xs font-medium";
const ICON = "text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded p-1 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const signed = (p: number) => (p > 0 ? `+${formatIntensity(p)}` : p < 0 ? `−${formatIntensity(-p)}` : "±0");

// An act's actlets (2026-11-29): refinements (±0) and bonuses that belong to
// this act alone. Each has points, an optional group (one of a group per
// photo) and the tags it implies — a marked photo is found by them; they are
// never written to the photo. Deleting one names what goes with it.
export function IntensityActletsSection({ act }: IntensityActletsSectionProps) {
  const { call, run } = useCatalogCall();
  const [deleting, setDeleting] = useState<{ actlet: Actlet; usage: IntensityActletUsage } | null>(null);

  async function askDelete(actlet: Actlet) {
    const usage = await getIntensityActletUsageAction(actlet.id);
    setDeleting({ actlet, usage });
  }

  return (
    <section className="space-y-2" aria-labelledby={`actlets-${act.id}`}>
      <div>
        <h4 id={`actlets-${act.id}`} className={LABEL}>
          Actlets
        </h4>
        <p className="text-muted-foreground text-[11px]">
          Refinements (±0) or bonuses of this act alone — chosen only on it; act + actlet counts as an act of its own.
        </p>
      </div>

      {act.actlets.length > 0 && (
        <ul className="space-y-1.5" aria-label={`Actlets of ${act.name}`}>
          {act.actlets.map((a, i) => (
            <li key={a.id} className="bg-muted/20 space-y-1.5 rounded-lg border border-white/10 p-2" data-testid="actlet-row">
              <div className="flex items-center gap-1.5">
                <InlineEditable value={a.name} onSave={(name) => call(() => updateIntensityActletAction(a.id, { name }))} className="min-w-0 flex-1 px-1 text-sm font-medium">
                  <span className="truncate">{a.name}</span>
                </InlineEditable>
                <IntensityStepInput
                  key={`${a.id}-${a.points}`}
                  value={a.points}
                  label={`Points of ${a.name}`}
                  prefix="+"
                  allowNegative
                  onCommit={(points) => call(() => updateIntensityActletAction(a.id, { points }))}
                  className="w-16"
                />
                <button type="button" className={ICON} aria-label={`Move ${a.name} up`} disabled={i === 0} onClick={() => run(() => moveIntensityActletAction(a.id, -1))}>
                  <ArrowUp size={12} aria-hidden />
                </button>
                <button
                  type="button"
                  className={ICON}
                  aria-label={`Move ${a.name} down`}
                  disabled={i === act.actlets.length - 1}
                  onClick={() => run(() => moveIntensityActletAction(a.id, 1))}
                >
                  <ArrowDown size={12} aria-hidden />
                </button>
                <button type="button" className={`${ICON} hover:text-destructive`} aria-label={`Delete ${a.name}…`} onClick={() => void askDelete(a)}>
                  <Trash2 size={12} aria-hidden />
                </button>
              </div>
              <InlineEditable
                type="textarea"
                value={a.description ?? ""}
                onSave={(description) => call(() => updateIntensityActletAction(a.id, { description }))}
                placeholder="What it means…"
                className="px-1 text-xs"
              >
                {a.description ? <span className="whitespace-pre-line">{a.description}</span> : <span className="text-muted-foreground italic">Add a description</span>}
              </InlineEditable>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="flex items-center gap-1">
                  <span className="text-muted-foreground">Group</span>
                  <select
                    value={a.groupId ?? ""}
                    onChange={(e) => run(() => updateIntensityActletAction(a.id, { groupId: e.target.value || null }))}
                    aria-label={`Group of ${a.name}`}
                    className="bg-muted/30 h-6 rounded-md border border-white/15 px-1 text-xs"
                  >
                    <option value="">None — combinable</option>
                    {act.actletGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} — one per photo
                      </option>
                    ))}
                  </select>
                </label>
                {act.actletGroups.some((g) => g.id === a.groupId && g.isSide) && (
                  <label
                    className="text-muted-foreground inline-flex items-center gap-1"
                    title="No woman takes this side with a man (giving Cunnilingus): with a man as her partner the picker sets the other side and does not ask"
                  >
                    <input
                      type="checkbox"
                      checked={a.notWithMan}
                      onChange={(e) => run(() => updateIntensityActletAction(a.id, { notWithMan: e.target.checked }))}
                      aria-label={`${a.name}: not with a man`}
                      className="h-3 w-3 accent-primary"
                    />
                    not with a man
                  </label>
                )}
                <span className="text-muted-foreground">
                  {a._count.ticks} {a._count.ticks === 1 ? "tick" : "ticks"} · {a._count.marks} {a._count.marks === 1 ? "photo" : "photos"}
                </span>
              </div>
              <div className="space-y-1">
                <span className="text-muted-foreground text-[11px]">Implies tags — a marked photo is found by them</span>
                <TagPicker
                  scope="MEDIA_ITEM"
                  compact
                  showRecent={false}
                  placeholder="Add an implied tag…"
                  selectedTagIds={a.tags.map((t) => t.tagDefinition.id)}
                  selectedTags={a.tags.map((t) => t.tagDefinition)}
                  onChange={(ids) => run(() => setIntensityActletTagsAction(a.id, ids))}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <IntensityAddInput placeholder="+ Actlet" label={`New actlet of ${act.name}`} onAdd={(name) => call(() => createIntensityActletAction(act.id, name, 0))} />

      <div className="space-y-1">
        <span className="text-muted-foreground text-[11px]">
          Groups — a photo shows at most one actlet of a group. A <em>side</em> group holds giving / receiving, a <em>partner</em> group Woman / Man — both set per person in the viewer.
        </span>
        <ul className="flex flex-wrap gap-1" aria-label={`Actlet groups of ${act.name}`}>
          {act.actletGroups.map((g) => (
            <li key={g.id} className="bg-muted/30 inline-flex items-center gap-1 rounded-md border border-white/10 py-0.5 pl-2 pr-0.5 text-xs">
              {g.name}
              <label
                className="text-muted-foreground ml-1 inline-flex items-center gap-1"
                title="The person's side (giving / receiving): set per person in the viewer like a role; both may be on one photo"
              >
                <input
                  type="checkbox"
                  checked={g.isSide}
                  onChange={(e) => run(() => setIntensityActletGroupSideAction(g.id, e.target.checked))}
                  aria-label={`${g.name} is the side (giving / receiving)`}
                  className="h-3 w-3 accent-primary"
                />
                side
              </label>
              <label
                className="text-muted-foreground ml-1 inline-flex items-center gap-1"
                title="Whom she does it with (Woman / Man): set per person in the viewer like the side; one per photo"
              >
                <input
                  type="checkbox"
                  checked={g.isPartner}
                  onChange={(e) => run(() => setIntensityActletGroupPartnerAction(g.id, e.target.checked))}
                  aria-label={`${g.name} is the partner (Woman / Man)`}
                  className="h-3 w-3 accent-primary"
                />
                partner
              </label>
              <button type="button" className={ICON} aria-label={`Delete the group ${g.name}`} onClick={() => run(() => deleteIntensityActletGroupAction(g.id))}>
                <Trash2 size={11} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <IntensityAddInput placeholder="+ Group" label={`New actlet group of ${act.name}`} onAdd={(name) => call(() => createIntensityActletGroupAction(act.id, name))} />
      </div>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete the actlet {deleting?.actlet.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting && (deleting.usage.ticks > 0 || deleting.usage.photos > 0)
                ? `It goes with its ${signed(deleting.actlet.points)} — ticked ${deleting.usage.ticks} ${deleting.usage.ticks === 1 ? "time" : "times"} in ${deleting.usage.sessions} ${deleting.usage.sessions === 1 ? "session" : "sessions"}, on ${deleting.usage.photos} ${deleting.usage.photos === 1 ? "photo" : "photos"}. Those become plain ${act.name}; the photos stay evidence. This cannot be undone.`
                : `Not used anywhere. This cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const id = deleting?.actlet.id;
                setDeleting(null);
                if (id) run(() => deleteIntensityActletAction(id));
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
