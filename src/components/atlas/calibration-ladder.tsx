"use client";

import { useOpenPhoto } from "@/components/atlas/calibration-photo-viewer";
import { Fragment } from "react";
import { DETAILS } from "@/lib/scale-coverage";
import type { LadderRow, PlacementState } from "@/lib/scale-categories";
import { cn } from "@/lib/utils";

export type LadderThumb = { thumb: string | null; short: string; label: string; details: number | null };
export type CalibrationLadderProps = {
  rows: { placed: LadderRow[]; again: LadderRow[]; open: LadderRow[] };
  state: PlacementState;
  photos: Map<string, LadderThumb>;
  categories: { id: string; name: string; boundaryId: string | null }[];
  /** the ruler's landmarks (boundaries at their fitted value) */
  landmarks: { label: string; value: number }[];
  /** live boundary id → its label in this version */
  boundaries: { id: string; label: string }[];
  activeId: string | null;
  onPick: (profileId: string) => void;
  onLink: (categoryId: string, boundaryId: string | null) => void;
  /** History on: the photos' own earlier placements (amber ring, evidence range) are shown */
  history: boolean;
  /** opens the compare view inside a category / the line-up */
  onCompare: (unitKey: string) => void;
  onLineup: () => void;
};

const f1 = (v: number) => v.toFixed(1);

// The ladder (2026-12-21): every category and single photo by value, low to high, with all its photos — the quick
// overview below the ruler. The boundaries stand between the rows at their value; each row shows the gap to the row
// before, what differs inside a category (axes, Details) and the range of its photos' own placements (evidence). ★ =
// the reference photo the category was placed by; an amber ring = the photo's own placement lies more than 1 from its
// value. Then the categories to place again (their reference photo left) and what is not placed yet.
export function CalibrationLadder({ rows, state, photos, categories, landmarks, boundaries, activeId, onPick, onLink, history, onCompare, onLineup }: CalibrationLadderProps) {
  const openPhoto = useOpenPhoto();
  const nameOf = (id: string | null) => categories.find((c) => c.id === id)?.name ?? null;
  const catOf = (id: string | null) => categories.find((c) => c.id === id) ?? null;
  const landmarkOf = (boundaryId: string | null) => {
    const label = boundaries.find((b) => b.id === boundaryId)?.label;
    return label ? landmarks.find((l) => l.label === label) ?? null : null;
  };
  if (!rows.placed.length && !rows.again.length && !rows.open.length) {
    return <p className="text-muted-foreground text-sm" data-testid="calibration-ladder-empty">No photos yet.</p>;
  }

  const thumbs = (row: LadderRow, greyed = false) => (
    <div className="flex flex-wrap gap-1.5">
      {row.unit.members.map((id) => {
        const t = photos.get(id);
        const p = state.photos.get(id);
        const off = history && p?.own != null && p.value != null && Math.abs(p.own - p.value) > 1;
        const title = [p?.value != null ? `value ${f1(p.value)}` : "not placed", history && p?.own != null && !p.isReference ? `own ${f1(p.own)}` : null, t?.details != null ? DETAILS[t.details] : null, t?.short || null].filter(Boolean).join(" · ");
        return (
          <button key={id} type="button" onClick={() => onPick(id)} onDoubleClick={() => openPhoto(id, { ids: row.unit.members, label: nameOf(row.unit.categoryId) ?? undefined })} title={title} aria-label={`Open the photo — ${title}`}
            data-testid="calibration-ladder-photo" data-reference={p?.isReference ? "true" : undefined} data-off={off ? "true" : undefined}
            className={cn("relative h-14 w-14 shrink-0 overflow-hidden rounded-md border border-white/15 bg-white/5 transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none motion-reduce:transition-none",
              off && "ring-2 ring-amber-400", id === activeId && "ring-2 ring-rose-400", greyed && "opacity-50")}>
            {t?.thumb
              // eslint-disable-next-line @next/next/no-img-element -- local media thumbnails
              ? <img src={t.thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
              : <span className="text-muted-foreground block p-1 text-left text-[10px] leading-tight">{t?.label ?? "?"}</span>}
            {p?.isReference && <span aria-hidden="true" className="absolute top-0.5 right-0.5 rounded bg-black/70 px-0.5 text-[10px] leading-none text-amber-300">★</span>}
          </button>
        );
      })}
    </div>
  );

  const detailLine = (row: LadderRow) => {
    const bits = [
      history && row.evidence ? `own placements ${f1(row.evidence.min)}–${f1(row.evidence.max)}` : null,
      row.differ.length ? `differ: ${row.differ.join(" ")}` : row.unit.members.length > 1 ? "same levels" : null,
      row.detailsSpread ? `Details ${row.detailsSpread}` : null,
    ].filter(Boolean);
    return bits.length ? <p className="text-muted-foreground mt-1 text-xs" data-testid="calibration-ladder-detail">{bits.join(" · ")}</p> : null;
  };

  const linkSelect = (row: LadderRow) => {
    const c = catOf(row.unit.categoryId);
    if (!c) return null;
    const own = landmarkOf(c.boundaryId);
    const off = own && row.unit.value != null ? row.unit.value - own.value : null;
    return (
      <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
        {off != null && <span className={cn("tabular-nums", Math.abs(off) > 1 && "text-amber-300")}>{off >= 0 ? "+" : ""}{f1(off)} vs</span>}
        <select value={c.boundaryId ?? ""} onChange={(e) => onLink(c.id, e.target.value || null)} aria-label={`Boundary ${c.name} exemplifies`}
          className="bg-card max-w-[9rem] rounded-md border border-white/20 px-1 py-0.5 text-xs focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
          <option value="">no boundary</option>
          {boundaries.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
        </select>
      </span>
    );
  };

  // Compare is the workbench (2026-12-24): open for every category and single photo, one photo too
  const compareBtn = (row: LadderRow) => (
    <button type="button" onClick={() => onCompare(row.unit.key)} data-testid="calibration-ladder-compare"
      className="text-muted-foreground hover:text-foreground rounded-md border border-white/15 px-1.5 py-0.5 text-xs transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">Compare</button>
  );
  const title = (row: LadderRow) => {
    const name = nameOf(row.unit.categoryId);
    return name
      ? <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{name} <span className="text-muted-foreground text-xs font-normal">· {row.unit.members.length} photo{row.unit.members.length === 1 ? "" : "s"}</span></span>
          {compareBtn(row)}
        </span>
      : <span className="flex flex-wrap items-center gap-2"><span className="text-muted-foreground italic">single photo</span>{compareBtn(row)}</span>;
  };

  // the boundaries between the rows, each before the first row above its value
  const marks = [...landmarks].sort((a, b) => a.value - b.value);
  let mi = 0;
  let prev: number | null = null;

  return (
    <div className="space-y-4" data-testid="calibration-ladder">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">Low to high · ★ reference photo (the category was placed by it){history && <> · amber ring: the photo&apos;s own placement lies more than 1 away</>} · click a photo to open it.</p>
        {rows.placed.length > 1 && (
          <button type="button" onClick={onLineup} data-testid="calibration-ladder-lineup"
            className="text-muted-foreground hover:text-foreground shrink-0 rounded-md border border-white/15 px-2 py-0.5 text-xs transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">Line-up · compare categories</button>
        )}
      </div>
      <ol className="space-y-1.5">
        {rows.placed.map((row) => {
          const v = row.unit.value!;
          const before: { label: string; value: number }[] = [];
          while (mi < marks.length && marks[mi]!.value <= v) before.push(marks[mi++]!);
          const gap = prev == null ? null : v - prev;
          prev = v;
          return (
            <Fragment key={row.unit.key}>
              {before.map((m) => <Divider key={m.label} label={m.label} value={m.value} />)}
              <li className={cn("bg-card/50 grid grid-cols-[3rem_minmax(0,1fr)] gap-2 rounded-xl border border-white/15 p-2", row.unit.members.includes(activeId ?? "") && "border-rose-400/50 bg-rose-500/5")} data-testid="calibration-ladder-row" data-unit={row.unit.key}>
                <div className="text-right">
                  <div className="text-base font-medium tabular-nums">{f1(v)}</div>
                  {gap != null && <div className="text-muted-foreground text-[11px] tabular-nums">+{f1(gap)}</div>}
                </div>
                <div className="min-w-0">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">{title(row)}{linkSelect(row)}</div>
                  {thumbs(row)}
                  {detailLine(row)}
                </div>
              </li>
            </Fragment>
          );
        })}
        {marks.slice(mi).map((m) => <Divider key={m.label} label={m.label} value={m.value} />)}
      </ol>

      {rows.again.length > 0 && (
        <section className="space-y-1.5" aria-label="To place again">
          <h4 className="text-sm font-medium text-amber-300">Place again <span className="text-muted-foreground text-xs font-normal">— the photo the category was placed by has left it</span></h4>
          <ul className="space-y-1.5">
            {rows.again.map((row) => (
              <li key={row.unit.key} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-2 rounded-xl border border-amber-400/30 p-2" data-testid="calibration-ladder-again" data-unit={row.unit.key}>
                <div className="text-muted-foreground text-right text-sm tabular-nums line-through">{f1(row.unit.stale!.value)}</div>
                <div className="min-w-0">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">{title(row)}{linkSelect(row)}</div>
                  {thumbs(row)}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {rows.open.length > 0 && (
        <section className="space-y-1.5" aria-label="Not placed yet">
          <h4 className="text-sm font-medium">Not placed yet</h4>
          <ul className="space-y-1.5">
            {rows.open.filter((r) => r.unit.categoryId).map((row) => (
              <li key={row.unit.key} className="bg-card/30 rounded-xl border border-white/10 p-2" data-testid="calibration-ladder-open" data-unit={row.unit.key}>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">{title(row)}{linkSelect(row)}</div>
                {thumbs(row)}
                {detailLine(row)}
              </li>
            ))}
            {rows.open.some((r) => !r.unit.categoryId) && (
              <li className="bg-card/30 rounded-xl border border-white/10 p-2" data-testid="calibration-ladder-open-singles">
                <div className="text-muted-foreground mb-1.5 text-sm italic">single photos</div>
                {thumbs({ unit: { ...rows.open.find((r) => !r.unit.categoryId)!.unit, members: rows.open.filter((r) => !r.unit.categoryId).flatMap((r) => r.unit.members) }, evidence: null, differ: [], detailsSpread: null })}
              </li>
            )}
          </ul>
        </section>
      )}
    </div>
  );
}

function Divider({ label, value }: { label: string; value: number }) {
  return (
    <li role="separator" aria-label={`Boundary ${label} at ${value.toFixed(1)}`} className="flex items-center gap-2 py-0.5 text-xs text-sky-300" data-testid="calibration-ladder-boundary">
      <span className="tabular-nums w-12 text-right">{value.toFixed(1)}</span>
      <span className="h-px flex-1 bg-sky-400/30" aria-hidden="true" />
      <span className="shrink-0">{label}</span>
      <span className="h-px w-6 bg-sky-400/30" aria-hidden="true" />
    </li>
  );
}
