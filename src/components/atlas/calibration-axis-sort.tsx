"use client";

import { useEffect, useMemo, useState, type DragEvent } from "react";
import { useOpenPhoto } from "@/components/atlas/calibration-photo-viewer";
import { DETAILS } from "@/lib/scale-coverage";
import { ATTRIBUTE_HELP } from "@/lib/scale-explanations";
import { DEFAULT_TARGET, DETAILS_AXIS, isChosen, missingAxes, SOLO_AXES } from "@/lib/scale-rules";
import { STRAIN_PORT, strainAllowed } from "@/lib/scale-strain";
import { useStoredValue } from "@/lib/hooks/use-stored-value";
import type { ScaleAttributeView } from "@/lib/scale-calibration";
import { cn } from "@/lib/utils";

export type AxisSortPhoto = { id: string; thumb: string | null; levels: Record<string, number>; rule: string[]; details: number | null };

export type CalibrationAxisSortProps = {
  attributes: ScaleAttributeView[];
  photos: AxisSortPhoto[];
  busy: boolean;
  /** sets (ordinal) or takes away (null) one axis of a photo */
  onSet: (id: string, key: string, ordinal: number | null) => Promise<void>;
  onDetails: (id: string, details: number | null) => Promise<void>;
  onTarget: (levelId: string, target: number | null) => Promise<void>;
  /** opens the photo on the card */
  onOpenCard: (id: string) => void;
};

const AXIS_KEY = "pulseboard.calibration.sort-axis";
const DRAG = "application/x-pulseboard-calibration-photo";
type Bucket = { ordinal: number; name: string; help?: string; levelId: string | null; target: number };

// Sort by axis (2026-12-28, agreed with the user): one axis at a time, the photos laid into a bucket per level — judged
// against the photos already in it, not in the abstract. Each bucket has a target ("Soll", 5 by default): fill every
// level with good examples, the rest stays in the whole bucket. A photo is chosen once anything is set on it; for the
// next axis the chosen photos without a level come first, so the axes overlap and every chosen photo ends complete (the
// Gaps view lists what is missing). Levels set by a rule are framed dashed in sky and marked "rule" — the user can
// override them. Keys: ←/→ choose a photo, 0–9 put it into that level, Backspace takes the level away, Enter opens it
// on the card; drag works too, and on a phone: tap a photo, then the bucket.
export function CalibrationAxisSort({ attributes, photos, busy, onSet, onDetails, onTarget, onOpenCard }: CalibrationAxisSortProps) {
  const openPhoto = useOpenPhoto();
  const axes = useMemo(() => [...SOLO_AXES.filter((k) => attributes.some((a) => a.key === k)), DETAILS_AXIS], [attributes]);
  const [storedAxis, setStoredAxis] = useStoredValue<string>(AXIS_KEY, "Z");
  const axis = axes.includes(storedAxis) ? storedAxis : axes[0] ?? "Z";
  const [view, setView] = useState<"sort" | "gaps">("sort");
  const [selected, setSelected] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const attribute = attributes.find((a) => a.key === axis);
  const isDetails = axis === DETAILS_AXIS;
  const valueOf = (p: AxisSortPhoto) => (isDetails ? p.details ?? undefined : p.levels[axis]);

  const chosen = photos.filter((p) => isChosen(p.levels, p.rule, p.details));
  const open = chosen.filter((p) => valueOf(p) === undefined);
  const rest = photos.filter((p) => !isChosen(p.levels, p.rule, p.details));
  const buckets: Bucket[] = isDetails
    ? DETAILS.map((d, i) => ({ ordinal: i, name: d, levelId: null, target: DEFAULT_TARGET }))
    : (attribute?.levels ?? []).map((l) => ({ ordinal: l.ordinal, name: l.name, help: ATTRIBUTE_HELP[axis]?.levels[l.ordinal], levelId: l.id, target: l.target ?? DEFAULT_TARGET }));
  const membersOf = (o: number) => photos.filter((p) => valueOf(p) === o);
  // the order ←/→ walk: the open chosen photos, the whole bucket, then the buckets
  const order = [...open, ...rest, ...buckets.flatMap((b) => membersOf(b.ordinal))].map((p) => p.id);
  const byId = new Map(photos.map((p) => [p.id, p]));
  const help = ATTRIBUTE_HELP[axis];

  const put = async (id: string, ordinal: number | null) => {
    const p = byId.get(id);
    if (!p) return;
    setWarning(null);
    if (!isDetails && ordinal != null && ordinal > 0 && !strainAllowed(axis, p.levels)) {
      setWarning(`${axis} needs ${STRAIN_PORT[axis]} in view on this photo — set ${STRAIN_PORT[axis]} first.`);
      return;
    }
    // the next photo of the strip it came from is chosen next
    const strip = open.some((x) => x.id === id) ? open : rest.some((x) => x.id === id) ? rest : null;
    if (strip && ordinal != null) {
      const at = strip.findIndex((x) => x.id === id);
      setSelected(strip[at + 1]?.id ?? strip[at - 1]?.id ?? null);
    }
    if (isDetails) await onDetails(id, ordinal);
    else await onSet(id, axis, ordinal);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey || view !== "sort") return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const at = selected ? order.indexOf(selected) : -1;
        const next = order[e.key === "ArrowRight" ? at + 1 : Math.max(at - 1, 0)];
        if (next) setSelected(next);
        return;
      }
      if (!selected) return;
      if (/^[0-9]$/.test(e.key)) {
        const o = Number(e.key);
        if (!buckets.some((b) => b.ordinal === o)) return;
        e.preventDefault();
        void put(selected, o);
      } else if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        if (valueOf(byId.get(selected)!) !== undefined) void put(selected, null);
      } else if (e.key === "Enter") {
        e.preventDefault();
        onOpenCard(selected);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onDrop = (ordinal: number | null) => (e: DragEvent) => {
    e.preventDefault();
    const id = e.dataTransfer.getData(DRAG) || e.dataTransfer.getData("text/plain");
    if (!id) return;
    const p = byId.get(id);
    if (!p || (ordinal == null && valueOf(p) === undefined) || valueOf(p) === ordinal) return;
    void put(id, ordinal);
  };
  const allowDrop = (e: DragEvent) => { if (e.dataTransfer.types.includes(DRAG) || e.dataTransfer.types.includes("text/plain")) e.preventDefault(); };

  const thumb = (p: AxisSortPhoto, size: "sm" | "md", ids: string[]) => {
    const rule = !isDetails && p.rule.includes(axis);
    return (
      <div key={p.id} role="button" tabIndex={0} draggable onDragStart={(e) => { e.dataTransfer.setData(DRAG, p.id); e.dataTransfer.setData("text/plain", p.id); e.dataTransfer.effectAllowed = "move"; }}
        onClick={() => setSelected(p.id === selected ? null : p.id)} onDoubleClick={() => openPhoto(p.id, { ids })}
        onKeyDown={(e) => { if (e.key === " ") { e.preventDefault(); setSelected(p.id === selected ? null : p.id); } }}
        aria-pressed={p.id === selected} aria-label={rule ? "Photo — level set by a rule" : "Photo"} data-testid={`axis-sort-photo-${p.id}`} data-rule={rule ? "1" : undefined}
        title={rule ? "Set by a rule — put it into a bucket to set it yourself" : "Click to choose, double-click to view; drag into a bucket or press its number"}
        className={cn("relative shrink-0 cursor-grab overflow-hidden rounded-md border-2 transition-[box-shadow,opacity] duration-150 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none",
          size === "sm" ? "h-16 w-16" : "h-20 w-20",
          rule ? "border-dashed border-sky-400 opacity-75" : "border-transparent",
          p.id === selected && "ring-2 ring-rose-400 ring-offset-1 ring-offset-transparent")}>
        {p.thumb
          // eslint-disable-next-line @next/next/no-img-element -- local media, already sized variants
          ? <img src={p.thumb} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover" />
          : <span className="bg-muted block h-full w-full" />}
        {rule && <span className="absolute right-0 bottom-0 rounded-tl bg-sky-500/90 px-1 text-[9px] leading-tight font-medium text-white">rule</span>}
      </div>
    );
  };

  const strip = (title: string, items: AxisSortPhoto[], testid: string, hint: string) => (
    <section onDragOver={allowDrop} onDrop={onDrop(null)} aria-label={title} data-testid={testid} className="rounded-xl border border-white/15 p-2">
      <h4 className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium">{title} <span className="text-muted-foreground tabular-nums">({items.length})</span></span>
        <span className="text-muted-foreground hidden sm:inline">{hint}</span>
      </h4>
      {items.length ? (
        <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">{items.map((p) => thumb(p, "md", items.map((x) => x.id)))}</div>
      ) : <p className="text-muted-foreground py-2 text-xs">Nothing here.</p>}
    </section>
  );

  const gaps = chosen.map((p) => ({ p, missing: missingAxes(p.levels, p.details, axes.filter((k) => k !== DETAILS_AXIS)) })).filter((g) => g.missing.length);
  const complete = chosen.length - gaps.length;

  return (
    <div className="space-y-3" data-testid="axis-sort">
      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Axis">
        {axes.map((k) => {
          const set = chosen.filter((p) => (k === DETAILS_AXIS ? p.details != null : p.levels[k] !== undefined)).length;
          return (
            <button key={k} type="button" role="tab" aria-selected={view === "sort" && k === axis} onClick={() => { setStoredAxis(k); setView("sort"); setWarning(null); }}
              data-testid={`axis-sort-tab-${k}`}
              className={cn("rounded-lg border px-2 py-1 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none",
                view === "sort" && k === axis ? "border-rose-400/60 bg-rose-500/15" : "border-white/15 hover:bg-white/10")}>
              <span className="font-mono">{k}</span> <span className="text-muted-foreground tabular-nums">{set}/{chosen.length}</span>
            </button>
          );
        })}
        <button type="button" role="tab" aria-selected={view === "gaps"} onClick={() => setView("gaps")} data-testid="axis-sort-tab-gaps"
          className={cn("ml-auto rounded-lg border px-2 py-1 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none",
            view === "gaps" ? "border-amber-400/60 bg-amber-500/15" : "border-white/15 hover:bg-white/10")}>
          Gaps <span className="tabular-nums">{gaps.length}</span> · complete <span className="tabular-nums">{complete}/{chosen.length}</span>
        </button>
      </div>

      {view === "gaps" ? (
        <section data-testid="axis-sort-gaps" className="space-y-1.5">
          <p className="text-muted-foreground text-xs">Chosen photos with axes still missing — a value is comparable only when every axis is set on purpose (rule values count as set). Click an axis to sort it, the photo to open it on the card.</p>
          {gaps.length ? gaps.map(({ p, missing }) => (
            <div key={p.id} className="flex items-center gap-2 rounded-lg border border-white/10 p-1.5" data-testid={`axis-sort-gap-${p.id}`}>
              <button type="button" onClick={() => onOpenCard(p.id)} title="Open on the card" className="h-12 w-12 shrink-0 overflow-hidden rounded-md focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
                {p.thumb
                  // eslint-disable-next-line @next/next/no-img-element -- local media, already sized variants
                  ? <img src={p.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
                  : <span className="bg-muted block h-full w-full" />}
              </button>
              <div className="flex flex-wrap gap-1">
                {missing.map((k) => (
                  <button key={k} type="button" onClick={() => { setStoredAxis(k); setView("sort"); setSelected(p.id); }}
                    className="rounded-md border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[11px] transition-colors hover:bg-amber-500/20 focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:outline-none">{k}</button>
                ))}
              </div>
            </div>
          )) : <p className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-3 text-center text-sm">{chosen.length ? "Every chosen photo is complete." : "No photo chosen yet — sort one into a bucket."}</p>}
        </section>
      ) : (
        <>
          <div className="text-sm">
            <span className="font-mono text-xs">{axis}</span> <span className="font-medium">{isDetails ? "Details — closeness of the lens" : attribute?.name}</span>
            {help && (
              <details className="text-muted-foreground mt-1 text-xs">
                <summary className="cursor-pointer select-none">What it measures</summary>
                <p className="mt-1">{help.what}</p>
                {help.not && <p className="mt-1">Not: {help.not}</p>}
              </details>
            )}
          </div>
          {warning && <p role="alert" className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-700 dark:text-amber-200">{warning}</p>}
          <div className="grid gap-2 md:grid-cols-2">
            {strip("Chosen, no level here yet", open, "axis-sort-open", "sort these first")}
            {strip("All photos", rest, "axis-sort-rest", "take more where a bucket is short")}
          </div>
          <div className="space-y-1.5" aria-busy={busy}>
            {buckets.map((b) => {
              const members = membersOf(b.ordinal);
              const own = members.filter((p) => isDetails || !p.rule.includes(axis));
              const ruled = members.length - own.length;
              const short = own.length < b.target;
              return (
                <section key={b.ordinal} onDragOver={allowDrop} onDrop={onDrop(b.ordinal)} data-testid={`axis-sort-bucket-${b.ordinal}`}
                  className={cn("grid gap-2 rounded-xl border p-2 sm:grid-cols-[14rem_minmax(0,1fr)]", short ? "border-white/20 bg-white/[0.03]" : own.length > b.target ? "border-amber-400/40" : "border-emerald-400/30")}>
                  <div className="min-w-0 text-xs">
                    <button type="button" disabled={!selected || busy} onClick={() => selected && void put(selected, b.ordinal)} title={b.help ?? "Put the chosen photo here"}
                      className="hover:text-foreground w-full rounded-md text-left transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none disabled:cursor-default">
                      <span className="font-mono">{b.ordinal}</span> <span className="font-medium">{b.name}</span>
                    </button>
                    <span className="text-muted-foreground mt-0.5 flex items-center gap-1">
                      <span className={cn("tabular-nums", own.length > b.target && "text-amber-600 dark:text-amber-300")} data-testid={`axis-sort-count-${b.ordinal}`}>{own.length} / </span>
                      {b.levelId ? (
                        <input type="number" min={0} max={99} defaultValue={b.target} key={`${b.levelId}:${b.target}`} aria-label={`Target of ${axis} ${b.ordinal}`}
                          onBlur={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); if (v !== b.target) void onTarget(b.levelId!, v); }}
                          className="bg-card w-10 rounded border border-white/15 px-1 py-0 text-xs tabular-nums focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none" />
                      ) : <span className="tabular-nums">{b.target}</span>}
                      {ruled > 0 && <span className="text-sky-600 dark:text-sky-300">· +{ruled} by rule</span>}
                    </span>
                  </div>
                  <div className="flex min-h-16 flex-wrap gap-1.5">{members.map((p) => thumb(p, "sm", members.map((x) => x.id)))}</div>
                </section>
              );
            })}
          </div>
          <p className="text-muted-foreground text-xs">←/→ choose a photo · <span className="font-mono">0–9</span> put it into that level · ⌫ take the level away · Enter open it on the card · double-click to view. On a phone: tap a photo, then the level&apos;s name.</p>
        </>
      )}
    </div>
  );
}
