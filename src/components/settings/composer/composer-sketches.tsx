"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { EyeOff, GitFork, Loader2, Pencil, Plus, RotateCcw, Trash2, Unlink } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PoseFigure } from "@/components/composer/pose-figure";
import { PoseTracerDialog, type TraceTarget } from "@/components/composer/pose-tracer-dialog";
import {
  deletePoseSketchAction,
  demoteBaseSketchAction,
  detachVariantsAction,
  dismissPoseVariantAction,
  listPoseDismissalsAction,
  listPoseSketchesAction,
  promoteToBaseSketchAction,
  undismissPoseVariantAction,
  updatePoseSketchAction,
} from "@/lib/actions/pose-sketch-actions";
import { basePostureIds, poseEmphasisOf, poseVariantSlots, type ComposerCatalog } from "@/lib/composer";
import type { PoseView } from "@/lib/pose-figure";
import type { PoseSketchRow } from "@/lib/services/pose-sketch-service";
import { ComposerSegmented } from "./composer-segmented";

export type ComposerSketchesProps = {
  catalog: ComposerCatalog;
  /** After a change: refresh the page's data (tiles' figures) */
  onChanged: () => void;
};

type Show = "all" | "unlinked";
type Result = { success: boolean; error?: string };

const VIEWS: PoseView[] = ["side", "front"];
const VIEW_LABEL: Record<PoseView, string> = { side: "Side", front: "Front" };

/**
 * The pose sketch library, as sets (2026-12-05, sets 2026-12-06): per Base posture a base sketch
 * per view (Side / Front); under each its variants by Composer section — drawn ones, and
 * placeholders for the values still missing ("Derive" / "Doesn't fit"); then the free sketches
 * traced on photos. Unsorted (no group) comes first — the inbox.
 */
export function ComposerSketches({ catalog, onChanged }: ComposerSketchesProps) {
  const [rows, setRows] = useState<PoseSketchRow[] | null>(null);
  const [dismissed, setDismissed] = useState<Record<string, string[]>>({});
  const [show, setShow] = useState<Show>("all");
  const [showHidden, setShowHidden] = useState(false);
  const [q, setQ] = useState("");
  const [tracing, setTracing] = useState<TraceTarget | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const baseIds = useMemo(() => basePostureIds(catalog), [catalog]);

  const load = useCallback(() => Promise.all([listPoseSketchesAction().then(setRows), listPoseDismissalsAction().then(setDismissed)]), []);
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (id: string, fn: () => Promise<Result>, ok?: string) => {
    setBusy(id);
    const r = await fn();
    setBusy(null);
    if (!r.success) return void toast.error(r.error ?? "That did not work");
    if (ok) toast.success(ok);
    await load();
    onChanged();
  };

  const matches = useCallback(
    (s: PoseSketchRow) => {
      const n = q.trim().toLowerCase();
      return !n || (s.name ?? "").toLowerCase().includes(n) || s.tags.some((t) => t.name.toLowerCase().includes(n));
    },
    [q],
  );

  /** A variant's (or any card's) emphasis: its first link's, by hand or from that tag's section */
  const emphasisOf = useCallback(
    (s: PoseSketchRow): string[] => {
      const t = s.tags[0];
      if (!t) return [];
      return t.emphasisManual ? t.emphasis : poseEmphasisOf(catalog, t.id);
    },
    [catalog],
  );

  const groups = useMemo(() => {
    const all = rows ?? [];
    const known = new Set(baseIds);
    const free = (id: string | null) =>
      all
        .filter((s) => s.kind === "free" && (id === null ? !s.baseTagId || !known.has(s.baseTagId) : s.baseTagId === id))
        .filter((s) => show === "all" || s.tags.length === 0)
        .filter(matches);
    return [
      { id: null as string | null, name: "Unsorted", free: free(null), bases: [] as { view: PoseView; sketch: PoseSketchRow | null }[] },
      ...baseIds.map((id) => ({
        id: id as string | null,
        name: catalog.tags[id]?.name ?? id,
        free: free(id),
        bases: VIEWS.map((view) => ({ view, sketch: all.find((s) => s.kind === "base" && s.baseTagId === id && s.view === view) ?? null })),
      })),
    ].filter((g) => g.id !== null || g.free.length > 0);
  }, [rows, baseIds, catalog, show, matches]);

  const remove = (s: PoseSketchRow) => {
    if (s.tags.length > 0 && !window.confirm(`This sketch illustrates ${s.tags.map((t) => t.name).join(", ")}. Delete it anyway?`)) return;
    void run(s.id, () => deletePoseSketchAction(s.id), "Sketch deleted");
  };

  const card = (s: PoseSketchRow, extra?: React.ReactNode, compact = false) => (
    <li key={s.id} className="glass flex flex-col gap-1.5 rounded-xl border border-white/20 p-2 dark:border-white/10" data-testid="composer-sketch" data-sketch={s.id} data-kind={s.kind}>
      <div className="relative aspect-square rounded-lg bg-muted/40 p-1 text-foreground">
        <PoseFigure figure={s.figure} emphasis={s.kind === "variant" ? emphasisOf(s) : undefined} className="h-full w-full" title={s.name ?? s.tags[0]?.name ?? "Untitled sketch"} />
        {s.source && !compact && (
          // eslint-disable-next-line @next/next/no-img-element -- MinIO URL; provenance thumbnail
          <img
            src={s.source.thumbUrl}
            alt="Traced on this photo"
            title="Traced on this photo"
            className="absolute bottom-1 right-1 h-10 w-10 rounded border border-white/60 object-cover shadow-sm"
          />
        )}
      </div>
      {s.kind === "variant" ? (
        <span className="truncate text-xs font-medium">{s.tags.map((t) => t.name).join(", ") || <span className="text-muted-foreground">Not linked</span>}</span>
      ) : (
        <span className="truncate text-xs font-medium" title={s.name ?? undefined}>
          {s.name ?? <span className="text-muted-foreground">Untitled</span>}
        </span>
      )}
      {s.kind === "free" && (
        <select
          value={s.baseTagId ?? ""}
          disabled={busy === s.id}
          onChange={(e) => void run(s.id, () => updatePoseSketchAction(s.id, { baseTagId: e.target.value || null }))}
          aria-label="Group (Base posture)"
          data-testid="composer-sketch-base"
          className="w-full rounded-md border border-border/60 bg-background/60 px-1.5 py-0.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">Unsorted</option>
          {baseIds.map((id) => (
            <option key={id} value={id}>
              {catalog.tags[id]?.name ?? id}
            </option>
          ))}
        </select>
      )}
      {s.kind !== "variant" &&
        (s.tags.length > 0 ? (
          <ul className="flex flex-wrap gap-1">
            {s.tags.map((t) => (
              <li key={t.id} className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary" title={t.isPrimary ? "On this tag's tile" : undefined}>
                {t.isPrimary ? "★ " : ""}
                {t.name}
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-[10px] text-muted-foreground">Not linked</span>
        ))}
      <div className="mt-auto flex flex-wrap gap-1">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2"
          onClick={() => setTracing({ kind: "sketch", sketch: s, emphasis: s.kind === "variant" ? emphasisOf(s) : undefined })}
          disabled={busy === s.id}
          data-testid="composer-sketch-edit"
        >
          <Pencil size={12} aria-hidden="true" />
          Edit
        </Button>
        {extra}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2"
          onClick={() => remove(s)}
          disabled={busy === s.id}
          aria-label={`Delete sketch ${s.name ?? "Untitled"}`}
          data-testid="composer-sketch-delete"
        >
          <Trash2 size={12} aria-hidden="true" />
        </Button>
      </div>
    </li>
  );

  /** One base slot: its base sketch (or an empty slot), then its variants and placeholders by section */
  const slot = (baseId: string, baseName: string, view: PoseView, base: PoseSketchRow | null, freeInGroup: PoseSketchRow[]) => {
    const variants = base ? (rows ?? []).filter((s) => s.kind === "variant" && s.parentId === base.id) : [];
    const hidden = new Set(dismissed[baseId] ?? []);
    const drawn = new Set(variants.flatMap((v) => v.tags.map((t) => t.id)));
    const slots = base ? poseVariantSlots(catalog, baseId, view) : [];
    return (
      <div key={view} className="space-y-2 rounded-xl border border-border/40 p-2" data-testid="composer-sketch-slot" data-view={view}>
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{VIEW_LABEL[view]}</h4>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {base ? (
            card(
              base,
              variants.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2"
                  disabled={busy === base.id}
                  onClick={() =>
                    window.confirm(`Detach its ${variants.length} variant${variants.length === 1 ? "" : "s"}? They become free sketches with their figure as drawn now.`) &&
                    void run(base.id, () => detachVariantsAction(base.id), "Variants detached")
                  }
                  title="The variants become free sketches"
                  data-testid="composer-sketch-detach"
                >
                  <Unlink size={12} aria-hidden="true" />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2"
                  disabled={busy === base.id}
                  onClick={() => void run(base.id, () => demoteBaseSketchAction(base.id), "Now a free sketch")}
                  title="Make it a free sketch again"
                  data-testid="composer-sketch-demote"
                >
                  <RotateCcw size={12} aria-hidden="true" />
                </Button>
              ),
            )
          ) : (
            <li className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/60 p-3 text-center" data-testid="composer-sketch-empty-slot">
              <span className="text-xs text-muted-foreground">No {view} base sketch</span>
              <Button type="button" size="sm" variant="outline" onClick={() => setTracing({ kind: "base", baseTagId: baseId, baseName, view })} data-testid="composer-sketch-draw-base">
                <Plus size={12} aria-hidden="true" />
                Draw
              </Button>
              {freeInGroup.length > 0 && (
                <select
                  value=""
                  onChange={(e) => e.target.value && void run(e.target.value, () => promoteToBaseSketchAction(e.target.value, view), `Base sketch for ${baseName}, ${view}`)}
                  aria-label={`Use a free ${baseName} sketch as the ${view} base sketch`}
                  data-testid="composer-sketch-promote"
                  className="w-full rounded-md border border-border/60 bg-background/60 px-1.5 py-0.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">or use a free sketch…</option>
                  {freeInGroup.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name ?? (s.tags.map((t) => t.name).join(", ") || "Untitled")}
                    </option>
                  ))}
                </select>
              )}
            </li>
          )}
        </ul>
        {base &&
          (() => {
            // Variants whose value is no longer drawn in this view (its view changed since)
            const inSlots = new Set(slots.flatMap((x) => x.tagIds));
            const other = variants.filter((v) => !v.tags.some((t) => inSlots.has(t.id)) && matches(v));
            return other.length > 0 ? (
              <div className="space-y-1" data-testid="composer-sketch-variants" data-section="Other">
                <h5 className="text-[11px] font-medium text-muted-foreground">Other — values now drawn in another view, or without a section</h5>
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8">{other.map((v) => card(v, undefined, true))}</ul>
              </div>
            ) : null;
          })()}
        {base &&
          slots.map(({ section, tagIds }) => {
            const own = variants.filter((v) => v.tags.some((t) => tagIds.includes(t.id)) && matches(v));
            const open = tagIds.filter((id) => !drawn.has(id) && (showHidden || !hidden.has(id)));
            if (own.length === 0 && open.length === 0) return null;
            return (
              <div key={section.id} className="space-y-1" data-testid="composer-sketch-variants" data-section={section.name}>
                <h5 className="text-[11px] font-medium text-muted-foreground">
                  {section.name} <span className="font-normal">· {own.length} of {tagIds.length}</span>
                </h5>
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8">
                  {own.map((v) => card(v, undefined, true))}
                  {open.map((tagId) => {
                    const name = catalog.tags[tagId]?.name ?? tagId;
                    const isHidden = hidden.has(tagId);
                    return (
                      <li
                        key={tagId}
                        className={cn("flex flex-col gap-1 rounded-xl border border-dashed border-border/60 p-2", isHidden && "opacity-50")}
                        data-testid="composer-sketch-placeholder"
                        data-tag={name}
                        data-hidden={isHidden ? "true" : undefined}
                      >
                        <span className="truncate text-xs font-medium" title={name}>
                          {name}
                        </span>
                        {isHidden ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 justify-start px-1.5 text-xs"
                            onClick={() => void run(`${baseId}-${tagId}`, () => undismissPoseVariantAction(baseId, tagId))}
                            data-testid="composer-sketch-undismiss"
                          >
                            <RotateCcw size={12} aria-hidden="true" />
                            Fits after all
                          </Button>
                        ) : (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 justify-start px-1.5 text-xs"
                              onClick={() => setTracing({ kind: "variant", parent: base, tagId, tagName: name, emphasis: poseEmphasisOf(catalog, tagId) })}
                              data-testid="composer-sketch-derive"
                            >
                              <GitFork size={12} aria-hidden="true" />
                              Derive
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 justify-start px-1.5 text-xs text-muted-foreground"
                              disabled={busy === `${baseId}-${tagId}`}
                              onClick={() => void run(`${baseId}-${tagId}`, () => dismissPoseVariantAction(baseId, tagId))}
                              title={`${name} does not occur with ${baseName} — hide this placeholder`}
                              data-testid="composer-sketch-dismiss"
                            >
                              <EyeOff size={12} aria-hidden="true" />
                              Doesn&apos;t fit
                            </Button>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
      </div>
    );
  };

  return (
    <div className="space-y-5" data-testid="composer-sketches">
      <div className="flex flex-wrap items-end gap-3">
        <ComposerSegmented
          label="Free sketches"
          value={show}
          options={[
            { value: "all", label: "All" },
            { value: "unlinked", label: "Not linked", hint: "Free sketches that illustrate no tag yet" },
          ]}
          onChange={setShow}
          testId="composer-sketches-show"
        />
        <label className="space-y-1">
          <span className="block text-xs font-medium text-muted-foreground">Title or tag</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search…"
            data-testid="composer-sketches-search"
            className="w-56 rounded-md border border-border/60 bg-background/60 px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
        <label className="flex items-center gap-1.5 pb-1 text-xs">
          <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} data-testid="composer-sketches-show-hidden" />
          Show hidden placeholders
        </label>
        <p className="ml-auto max-w-sm text-xs text-muted-foreground">
          Per posture: a base sketch per view, variants derived from it. Free sketches come from any photo — open it and use <strong>Trace pose</strong>.
        </p>
      </div>

      {rows === null ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Loading the library…
        </p>
      ) : groups.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/60 p-6 text-center text-sm text-muted-foreground" data-testid="composer-sketches-empty">
          No Base posture section in the Composer — sketches have nowhere to group.
        </p>
      ) : (
        groups.map((g) => (
          <section key={g.id ?? "unsorted"} aria-label={g.name} data-testid="composer-sketches-section" data-section={g.name} className="space-y-2">
            <h3 className="text-sm font-semibold">{g.name}</h3>
            {g.id !== null && <div className="space-y-2">{g.bases.map((b) => slot(g.id as string, g.name, b.view, b.sketch, g.free))}</div>}
            {g.free.length > 0 && (
              <div className="space-y-1">
                {g.id !== null && <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Free sketches · {g.free.length}</h4>}
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">{g.free.map((s) => card(s))}</ul>
              </div>
            )}
          </section>
        ))
      )}

      {tracing && (
        <PoseTracerDialog
          target={tracing}
          onClose={() => setTracing(null)}
          onSaved={() => {
            void load();
            onChanged();
          }}
        />
      )}
    </div>
  );
}
