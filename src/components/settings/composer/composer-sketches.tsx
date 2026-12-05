"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PoseFigure } from "@/components/composer/pose-figure";
import { PoseTracerDialog } from "@/components/composer/pose-tracer-dialog";
import { deletePoseSketchAction, listPoseSketchesAction, updatePoseSketchAction } from "@/lib/actions/pose-sketch-actions";
import { basePostureIds, type ComposerCatalog } from "@/lib/composer";
import type { PoseSketchRow } from "@/lib/services/pose-sketch-service";
import { ComposerSegmented } from "./composer-segmented";

export type ComposerSketchesProps = {
  catalog: ComposerCatalog;
  /** After a change: refresh the page's data (tiles' figures) */
  onChanged: () => void;
};

type Show = "all" | "unlinked";

/**
 * The pose sketch library (2026-12-05): sections by Base posture, Unsorted first (the
 * inbox of freshly traced poses); a sketch's group can be set right on its card; edit
 * re-opens the tracer (points, props, title, group, tags), delete asks when it is linked.
 */
export function ComposerSketches({ catalog, onChanged }: ComposerSketchesProps) {
  const [rows, setRows] = useState<PoseSketchRow[] | null>(null);
  const [show, setShow] = useState<Show>("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<PoseSketchRow | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const baseIds = useMemo(() => basePostureIds(catalog), [catalog]);

  const load = useCallback(() => listPoseSketchesAction().then(setRows), []);
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (rows ?? [])
      .filter((s) => show === "all" || s.tags.length === 0)
      .filter((s) => !n || (s.name ?? "").toLowerCase().includes(n) || s.tags.some((t) => t.name.toLowerCase().includes(n)));
  }, [rows, show, q]);

  const sections = useMemo(() => {
    const known = new Set(baseIds);
    const by = (id: string | null) => filtered.filter((s) => (id === null ? !s.baseTagId || !known.has(s.baseTagId) : s.baseTagId === id));
    return [
      { id: null as string | null, name: "Unsorted", items: by(null) },
      ...baseIds.map((id) => ({ id: id as string | null, name: catalog.tags[id]?.name ?? id, items: by(id) })),
    ].filter((s) => s.items.length > 0);
  }, [filtered, baseIds, catalog]);

  const run = async (id: string, fn: () => Promise<{ success: boolean; error?: string }>, ok?: string) => {
    setBusy(id);
    const r = await fn();
    setBusy(null);
    if (!r.success) return void toast.error(r.error ?? "That did not work");
    if (ok) toast.success(ok);
    await load();
    onChanged();
  };

  const remove = (s: PoseSketchRow) => {
    if (s.tags.length > 0 && !window.confirm(`This sketch illustrates ${s.tags.map((t) => t.name).join(", ")}. Delete it anyway?`)) return;
    void run(s.id, () => deletePoseSketchAction(s.id), "Sketch deleted");
  };

  return (
    <div className="space-y-4" data-testid="composer-sketches">
      <div className="flex flex-wrap items-end gap-3">
        <ComposerSegmented
          label="Show"
          value={show}
          options={[
            { value: "all", label: "All" },
            { value: "unlinked", label: "Not linked", hint: "Sketches that illustrate no tag yet" },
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
        <p className="ml-auto max-w-sm text-xs text-muted-foreground">New sketches come from any photo: open it and use <strong>Trace pose</strong> in its toolbar.</p>
      </div>

      {rows === null ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Loading the library…
        </p>
      ) : sections.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border/60 p-6 text-center text-sm text-muted-foreground" data-testid="composer-sketches-empty">
          {rows.length === 0 ? "No sketches yet — open a photo and use Trace pose." : "No sketch matches."}
        </p>
      ) : (
        sections.map((sec) => (
          <section key={sec.id ?? "unsorted"} aria-label={sec.name} data-testid="composer-sketches-section" data-section={sec.name}>
            <h3 className="mb-2 text-sm font-semibold">
              {sec.name} <span className="font-normal text-muted-foreground">· {sec.items.length}</span>
            </h3>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
              {sec.items.map((s) => (
                <li key={s.id} className="glass flex flex-col gap-1.5 rounded-xl border border-white/20 p-2 dark:border-white/10" data-testid="composer-sketch" data-sketch={s.id}>
                  <div className="relative aspect-square rounded-lg bg-muted/40 p-1 text-foreground">
                    <PoseFigure figure={s.figure} className="h-full w-full" title={s.name ?? "Untitled sketch"} />
                    {s.source && (
                      // eslint-disable-next-line @next/next/no-img-element -- MinIO URL; provenance thumbnail
                      <img
                        src={s.source.thumbUrl}
                        alt="Traced on this photo"
                        title="Traced on this photo"
                        className="absolute bottom-1 right-1 h-10 w-10 rounded border border-white/60 object-cover shadow-sm"
                      />
                    )}
                  </div>
                  <span className="truncate text-xs font-medium" title={s.name ?? undefined}>
                    {s.name ?? <span className="text-muted-foreground">Untitled</span>}
                  </span>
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
                  {s.tags.length > 0 ? (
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
                  )}
                  <div className="mt-auto flex gap-1">
                    <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={() => setEditing(s)} disabled={busy === s.id} data-testid="composer-sketch-edit">
                      <Pencil size={12} aria-hidden="true" />
                      Edit
                    </Button>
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
              ))}
            </ul>
          </section>
        ))
      )}

      {editing && (
        <PoseTracerDialog
          target={{ kind: "sketch", sketch: editing }}
          onClose={() => setEditing(null)}
          onSaved={() => {
            void load();
            onChanged();
          }}
        />
      )}
    </div>
  );
}
