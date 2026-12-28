"use client";

import { useOpenPhoto } from "@/components/atlas/calibration-photo-viewer";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CalibrationAxisDiff } from "@/components/atlas/calibration-axis-diff";
import { CalibrationAxisEdit } from "@/components/atlas/calibration-axis-edit";
import { CalibrationSuggestion } from "@/components/atlas/calibration-suggestion";
import { suggest } from "@/lib/scale-suggestion";
import type { CompareEdit, SuggestionInput } from "@/components/atlas/calibration-compare";
import { CalibrationNameEdit } from "@/components/atlas/calibration-name-edit";
import { CalibrationValueField } from "@/components/atlas/calibration-value-field";
import { CalibrationComparePhoto, type ComparePhoto } from "@/components/atlas/calibration-compare-photo";
import { membersByReference, valuePlacement, type PlacementState } from "@/lib/scale-categories";
import type { ScaleAttributeView } from "@/lib/scale-calibration";
import { cn } from "@/lib/utils";

export type CalibrationCompareInsideProps = {
  unitKey: string;
  /** the photo to show first on the right (else the first after the reference) */
  candidate: string | null;
  state: PlacementState;
  photos: Map<string, ComparePhoto>;
  attributes: ScaleAttributeView[];
  categories: { id: string; name: string; description?: string | null }[];
  history: boolean;
  busy: boolean;
  onPlace: (inputs: { profileId: string; value: number }[]) => Promise<boolean>;
  onMove: (profileId: string, categoryId: string | null) => Promise<void>;
  onOpenPhoto: (profileId: string) => void;
  edit: CompareEdit;
  /** a single photo named into a new category: Inside follows it to the category's key */
  onFollow?: (unitKey: string) => void;
  /** opens Between with this category on the left */
  onBetween?: () => void;
  /** the model's suggestion for the single photo's axes (2026-12-27) */
  suggestion?: SuggestionInput;
};

// Inside a category (2026-12-22, Lightroom's Compare): the reference photo ★ fixed on the left, a candidate on the right,
// ←/→ through the category's photos; the axis strip between shows what differs. "Make reference" places the category by
// the candidate at its own current value — no photo's value changes, only the ★ moves. "Move to …" takes the candidate
// to another category (or alone), with the usual move rules. The workbench (2026-12-23): the name (✎), the value (typed)
// and both photos' levels and Details (in the strip) are edited in place. With a single photo (2026-12-24) it is the
// workbench for that photo: large on the left, its axes and Details beside it (CalibrationAxisEdit); a photo without a
// category can be named into one (+ name it); "→ Between" sets the category beside its neighbour.
export function CalibrationCompareInside({ unitKey, candidate, state, photos, attributes, categories, history, busy, onPlace, onMove, onOpenPhoto, edit, onFollow, onBetween, suggestion }: CalibrationCompareInsideProps) {
  const openPhoto = useOpenPhoto();
  const unit = state.units.get(unitKey);
  const members = unit ? membersByReference(unit) : [];
  const left = members[0] ?? null;
  const others = members.slice(1);
  const row = { ids: members, label: categories.find((c) => c.id === unit?.categoryId)?.name };
  const [cand, setCand] = useState<string | null>(candidate && candidate !== left ? candidate : others[0] ?? null);
  const current = cand && others.includes(cand) ? cand : others[0] ?? null;
  const at = current ? others.indexOf(current) : -1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
      if (!others.length) return;
      if (e.key === "ArrowRight") { e.preventDefault(); setCand(others[(at + 1) % others.length]!); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); setCand(others[(at - 1 + others.length) % others.length]!); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [others, at]);

  if (!unit) return <p className="text-muted-foreground p-6 text-sm">This category no longer exists.</p>;
  const name = unit.categoryId ? categories.find((c) => c.id === unit.categoryId)?.name ?? "?" : "single photo";
  const L = left ? photos.get(left) : undefined;
  const R = current ? photos.get(current) : undefined;
  const pl = left ? state.photos.get(left) : undefined;
  const pr = current ? state.photos.get(current) : undefined;
  const placed = unit.value != null;

  const makeReference = async () => {
    if (!current || pr?.value == null) return;
    const old = left;
    if (await onPlace([{ profileId: current, value: pr.value }]) && old) setCand(old);
  };

  return (
    <div className="flex min-h-0 flex-none flex-col gap-3 md:flex-1" data-testid="calibration-compare-inside" data-unit={unit.key}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
          <CalibrationNameEdit name={unit.categoryId ? name : null} disabled={busy} testId="calibration-compare-inside-name"
            onRename={(n) => { if (unit.categoryId) { edit.onRename(unit.categoryId, n); return; } if (left) void edit.onName(left, n).then((id) => { if (id) onFollow?.(id); }); }} />
          <span className="text-muted-foreground">· {members.length} photo{members.length === 1 ? "" : "s"} ·</span>
          {placed
            ? <span className="text-muted-foreground inline-flex items-baseline gap-1">at <CalibrationValueField value={unit.value} onCommit={(v) => { const p = valuePlacement(unit, v); if (p) void onPlace([p]); }} disabled={busy} label="Value of the category" testId="calibration-compare-inside-value" /></span>
            : unit.stale ? <span className="text-amber-300">to place again</span> : <span className="text-muted-foreground">not placed yet</span>}
        </span>
        <span className="text-muted-foreground inline-flex items-center gap-3 text-xs">
          {onBetween && <button type="button" onClick={onBetween} data-testid="calibration-compare-inside-between" className="hover:text-foreground rounded-md border border-border px-2 py-0.5 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">→ Between</button>}
          {others.length > 0 ? "←/→ next photo · Esc closes" : "Esc closes"}
        </span>
      </div>
      {unit.categoryId && categories.find((c) => c.id === unit.categoryId)?.description && (
        <p className="text-muted-foreground -mt-1 text-xs" data-testid="calibration-compare-description">{categories.find((c) => c.id === unit.categoryId)!.description}</p>
      )}

      {others.length === 0 ? (
        <div className="grid min-h-0 flex-none gap-3 md:flex-1 md:grid-cols-[minmax(0,1fr)_18rem]" data-testid="calibration-compare-single">
          <CalibrationComparePhoto photo={L} row={row} testId="calibration-compare-left" reference={!!left && unit.referenceId === left}
            caption={left && unit.referenceId === left ? "Reference" : "The only photo"} value={pl?.value ?? null} own={history && !pl?.isReference ? pl?.own : null} />
          <div className="md:overflow-y-auto">
            {left && <CalibrationAxisEdit levels={L?.levels ?? {}} details={L?.details ?? null} attributes={attributes} disabled={busy}
              onLevel={(k, o) => edit.onLevel(left, k, o)} onDetails={(d) => edit.onDetails(left, d)} />}
            {left && suggestion && (
              <CalibrationSuggestion className="mt-3" suggestion={suggestion.fit ? suggest(suggestion.fit, L?.levels ?? {}) : null} loading={suggestion.loading} neighbours={[]} attributes={attributes}
                meta={suggestion.fit ? { rms: suggestion.fit.rms, points: suggestion.fit.points, judgments: suggestion.fit.judgments } : null} />
            )}
          </div>
        </div>
      ) : (
        <div className="grid min-h-0 flex-none gap-3 md:flex-1 md:grid-cols-[minmax(0,1fr)_15rem_minmax(0,1fr)]">
          <CalibrationComparePhoto photo={L} row={row} testId="calibration-compare-left" reference={unit.referenceId === left}
            caption={unit.referenceId === left ? "Reference" : "First photo (no reference yet)"} value={pl?.value ?? null} own={history && !pl?.isReference ? pl?.own : null} />
          <div className="order-last md:order-none md:overflow-y-auto">
            <CalibrationAxisDiff left={L?.levels ?? {}} right={R?.levels ?? {}} attributes={attributes} details={{ from: L?.details ?? null, to: R?.details ?? null }}
              edit={left && current ? {
                disabled: busy,
                onLevel: (s, k, o) => edit.onLevel(s === "left" ? left : current, k, o),
                onDetails: (s, d) => edit.onDetails(s === "left" ? left : current, d),
              } : undefined} />
          </div>
          <div className="flex min-h-0 min-w-0 flex-col gap-1.5">
            <CalibrationComparePhoto photo={R} row={row} testId="calibration-compare-right" caption={`Photo ${at + 2} of ${members.length}`} value={pr?.value ?? null} own={history ? pr?.own : null} />
            <div className="flex items-center justify-between gap-2">
              <button type="button" aria-label="Previous photo" onClick={() => setCand(others[(at - 1 + others.length) % others.length]!)}
                className="rounded-lg border border-border p-1.5 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none"><ChevronLeft size={16} aria-hidden="true" /></button>
              <button type="button" onClick={() => current && onOpenPhoto(current)} className="text-muted-foreground hover:text-foreground text-xs underline-offset-2 hover:underline">Open on the card</button>
              <button type="button" aria-label="Next photo" onClick={() => setCand(others[(at + 1) % others.length]!)}
                className="rounded-lg border border-border p-1.5 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none"><ChevronRight size={16} aria-hidden="true" /></button>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-2 border-t border-border pt-2">
        <div className="flex gap-1.5 overflow-x-auto pb-1" role="listbox" aria-label="The photos of this category" data-testid="calibration-compare-strip">
          {members.map((id) => {
            const t = photos.get(id);
            const isLeft = id === left;
            return (
              <button key={id} type="button" role="option" aria-selected={id === current} disabled={isLeft} onClick={() => setCand(id)} onDoubleClick={() => openPhoto(id, row)} title={t?.label}
                className={cn("relative h-14 w-14 shrink-0 overflow-hidden rounded-md border border-border bg-muted/50 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none", id === current && "ring-2 ring-rose-400", isLeft && "cursor-default opacity-70")}>
                {t?.thumb
                  // eslint-disable-next-line @next/next/no-img-element -- local media thumbnails
                  ? <img src={t.thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
                  : <span className="text-muted-foreground block p-1 text-left text-[10px] leading-tight">{t?.label ?? "?"}</span>}
                {isLeft && unit.referenceId === id && <span aria-hidden="true" className="absolute top-0.5 right-0.5 rounded bg-black/70 px-0.5 text-[10px] leading-none text-amber-300">★</span>}
              </button>
            );
          })}
        </div>
        {current && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <button type="button" onClick={() => void makeReference()} disabled={busy || !placed} data-testid="calibration-compare-make-reference"
              title={placed ? "Place the category by this photo at its current value — no value changes, only the ★ moves" : "The category is not placed yet"}
              className="rounded-lg border border-amber-400/40 px-2.5 py-1 text-amber-700 dark:text-amber-200 transition-colors hover:bg-amber-400/10 disabled:cursor-not-allowed disabled:opacity-40">★ Make reference</button>
            <label className="text-muted-foreground flex items-center gap-1.5 text-xs">
              Move this photo to
              <select value="" disabled={busy} onChange={(e) => { const v = e.target.value; if (v) void onMove(current, v === "__single" ? null : v); }} data-testid="calibration-compare-move"
                className="bg-card max-w-[12rem] rounded-md border border-border px-1 py-0.5 text-xs focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
                <option value="">choose …</option>
                {unit.categoryId && <option value="__single">no category (alone)</option>}
                {categories.filter((c) => c.id !== unit.categoryId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
