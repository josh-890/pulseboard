"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Minus, Plus } from "lucide-react";
import { CalibrationAxisDiff } from "@/components/atlas/calibration-axis-diff";
import type { CompareEdit } from "@/components/atlas/calibration-compare";
import { CalibrationNameEdit } from "@/components/atlas/calibration-name-edit";
import { CalibrationValueField } from "@/components/atlas/calibration-value-field";
import { CalibrationComparePhoto, type ComparePhoto } from "@/components/atlas/calibration-compare-photo";
import { CalibrationLineup } from "@/components/atlas/calibration-lineup";
import { axisRanges, lineup, membersByReference, nudgePlacement, swapPlacements, valuePlacement, type PlacementState, type PlacementUnit } from "@/lib/scale-categories";
import type { ScaleAttributeView } from "@/lib/scale-calibration";

export type CalibrationCompareBetweenProps = {
  /** the unit to start with on the left (else the lowest) */
  start: string | null;
  state: PlacementState;
  photos: Map<string, ComparePhoto>;
  attributes: ScaleAttributeView[];
  categories: { id: string; name: string }[];
  history: boolean;
  busy: boolean;
  onPlace: (inputs: { profileId: string; value: number }[]) => Promise<boolean>;
  edit: CompareEdit;
};

const KEYS = "A/D left · ←/→ right · Tab next pair · X swap · Esc closes";

// Category against category (2026-12-22): the line-up of every placed category on top (one photo each), the pair below
// as two stacks — each cycled on its own (A/D left, ←/→ right). The axis strip compares the two photos shown, the range
// of each category greyed behind, so a difference that holds for every photo stands out. ⇄ swaps the two values, −/+
// moves one by 0.1 (Shift 0.5) — each a new placement through the category's reference photo. The workbench (2026-12-23):
// the names (✎, a single photo "+ name it"), the values (typed) and both photos' levels and Details (in the strip) are
// edited in place.
export function CalibrationCompareBetween({ start, state, photos, attributes, categories, history, busy, onPlace, edit }: CalibrationCompareBetweenProps) {
  const [onlyCategories, setOnlyCategories] = useState(false);
  const units = useMemo(() => lineup(state).filter((u) => !onlyCategories || u.categoryId), [state, onlyCategories]);
  const [pair, setPair] = useState<{ left: string | null; right: string | null; older: "left" | "right" }>(() => {
    const all = lineup(state);
    const i = Math.max(0, all.findIndex((u) => u.key === start));
    const j = i + 1 < all.length ? i + 1 : i - 1;
    return { left: all[Math.min(i, j)]?.key ?? null, right: j >= 0 && j !== i ? all[Math.max(i, j)]?.key ?? null : null, older: "left" };
  });
  const [idx, setIdx] = useState<{ left: number; right: number }>({ left: 0, right: 0 });
  const A = pair.left ? state.units.get(pair.left) : undefined;
  const B = pair.right ? state.units.get(pair.right) : undefined;
  const ma = A ? membersByReference(A) : [];
  const mb = B ? membersByReference(B) : [];
  const ia = ma.length ? ((idx.left % ma.length) + ma.length) % ma.length : 0;
  const ib = mb.length ? ((idx.right % mb.length) + mb.length) % mb.length : 0;

  const nameOf = (u: PlacementUnit) => (u.categoryId ? categories.find((c) => c.id === u.categoryId)?.name ?? "?" : "single photo");
  const thumbOf = (id: string) => photos.get(id)?.thumb ?? null;

  const pick = (key: string) => {
    if (key === pair.left || key === pair.right) return;
    // the new tile replaces the one chosen longer ago; the lower value stays on the left
    const keep = pair.older === "left" ? pair.right : pair.left;
    const both = [keep, key].filter((k): k is string => !!k).map((k) => state.units.get(k)!).sort((x, y) => x.value! - y.value!);
    setPair({ left: both[0]?.key ?? null, right: both[1]?.key ?? null, older: both[0]?.key === key ? "right" : "left" });
    setIdx({ left: 0, right: 0 });
  };
  const nextPair = (dir: 1 | -1) => {
    const i = units.findIndex((u) => u.key === pair.left);
    const n = i + dir;
    if (n < 0 || n + 1 >= units.length) return;
    setPair({ left: units[n]!.key, right: units[n + 1]!.key, older: "left" });
    setIdx({ left: 0, right: 0 });
  };
  const swap = () => { if (A && B) void onPlace(swapPlacements(A, B)); };
  const nudge = (u: PlacementUnit | undefined, by: number) => { const p = u && nudgePlacement(u, by); if (p) void onPlace([p]); };
  const setTo = (u: PlacementUnit | undefined, v: number) => { const p = u && valuePlacement(u, v); if (p) void onPlace([p]); };
  // naming a single photo founds a category: the pair follows it to its new key
  const rename = async (u: PlacementUnit, name: string) => {
    if (u.categoryId) { edit.onRename(u.categoryId, name); return; }
    const id = u.members[0] ? await edit.onName(u.members[0], name) : null;
    if (id) setPair((x) => ({ ...x, left: x.left === u.key ? id : x.left, right: x.right === u.key ? id : x.right }));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "a") setIdx((x) => ({ ...x, left: x.left - 1 }));
      else if (k === "d") setIdx((x) => ({ ...x, left: x.left + 1 }));
      else if (e.key === "ArrowLeft") { e.preventDefault(); setIdx((x) => ({ ...x, right: x.right - 1 })); }
      else if (e.key === "ArrowRight") { e.preventDefault(); setIdx((x) => ({ ...x, right: x.right + 1 })); }
      else if (e.key === "Tab") { e.preventDefault(); nextPair(e.shiftKey ? -1 : 1); }
      else if (k === "x" && !busy) swap();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (units.length < 2 && !(A && B)) {
    return <p className="text-muted-foreground rounded-xl border border-dashed border-border p-6 text-center text-sm" data-testid="calibration-compare-between">At least two placed categories or photos are needed for a line-up.</p>;
  }
  const keys = attributes.map((a) => a.key);
  const la = ma[ia];
  const lb = mb[ib];
  const PA = la ? photos.get(la) : undefined;
  const PB = lb ? photos.get(lb) : undefined;
  const levelsOf = (id: string) => photos.get(id)?.levels ?? {};
  const rel = A?.value != null && B?.value != null ? (A.value < B.value ? "<" : A.value > B.value ? ">" : "=") : "?";
  const side = (u: PlacementUnit | undefined, members: string[], i: number, label: string) => {
    const id = members[i];
    const p = id ? state.photos.get(id) : undefined;
    return u ? (
      <CalibrationComparePhoto photo={id ? photos.get(id) : undefined} row={{ ids: members, label: u.categoryId ? nameOf(u) : undefined }} testId={`calibration-compare-${label}`} reference={u.referenceId === id}
        caption={<><CalibrationNameEdit name={u.categoryId ? nameOf(u) : null} onRename={(n) => void rename(u, n)} disabled={busy} testId={`calibration-compare-${label}-name`} /> <span className="text-muted-foreground text-xs">{i + 1}/{members.length}</span></>}
        value={p?.value ?? null} own={history && !p?.isReference ? p?.own : null} />
    ) : <div className="text-muted-foreground flex items-center justify-center rounded-xl border border-dashed border-border p-6 text-sm">Pick a category in the line-up</div>;
  };
  const nudgeButtons = (u: PlacementUnit | undefined, label: string) => (
    <span className="inline-flex items-center gap-1">
      <button type="button" aria-label={`${label} 0.1 lower (Shift: 0.5)`} disabled={busy || !u} onClick={(e) => nudge(u, e.shiftKey ? -0.5 : -0.1)} data-testid={`calibration-compare-${label}-down`}
        className="rounded-md border border-border p-1 transition-colors hover:bg-muted disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none"><Minus size={13} aria-hidden="true" /></button>
      <CalibrationValueField value={u?.value ?? null} onCommit={(v) => setTo(u, v)} disabled={busy || !u} label={`Value of the ${label} category`} testId={`calibration-compare-${label}-value`} />
      <button type="button" aria-label={`${label} 0.1 higher (Shift: 0.5)`} disabled={busy || !u} onClick={(e) => nudge(u, e.shiftKey ? 0.5 : 0.1)} data-testid={`calibration-compare-${label}-up`}
        className="rounded-md border border-border p-1 transition-colors hover:bg-muted disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none"><Plus size={13} aria-hidden="true" /></button>
    </span>
  );

  return (
    <div className="flex min-h-0 flex-none flex-col gap-3 md:flex-1" data-testid="calibration-compare-between">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">Click two tiles to compare them · {KEYS}</span>
          <label className="text-muted-foreground flex items-center gap-1.5">
            <input type="checkbox" checked={onlyCategories} onChange={(e) => setOnlyCategories(e.target.checked)} className="accent-rose-500" data-testid="calibration-lineup-only" />
            only categories
          </label>
        </div>
        <CalibrationLineup units={units} thumbOf={thumbOf} nameOf={nameOf} left={pair.left} right={pair.right} onPick={pick} />
      </div>

      <div className="grid min-h-0 flex-none gap-3 md:flex-1 md:grid-cols-[minmax(0,1fr)_15rem_minmax(0,1fr)]">
        {side(A, ma, ia, "left")}
        <div className="order-last md:order-none md:overflow-y-auto">
          <CalibrationAxisDiff left={PA?.levels ?? {}} right={PB?.levels ?? {}} attributes={attributes} details={{ from: PA?.details ?? null, to: PB?.details ?? null }}
            ranges={A && B ? { left: { label: "L", of: axisRanges(ma, levelsOf, keys) }, right: { label: "R", of: axisRanges(mb, levelsOf, keys) } } : undefined}
            edit={la && lb ? {
              disabled: busy,
              onLevel: (s, k, o) => edit.onLevel(s === "left" ? la : lb, k, o),
              onDetails: (s, d) => edit.onDetails(s === "left" ? la : lb, d),
            } : undefined} />
        </div>
        {side(B, mb, ib, "right")}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 border-t border-border pt-2 text-sm" data-testid="calibration-compare-values">
        {nudgeButtons(A, "left")}
        <span className="text-muted-foreground w-4 text-center" data-testid="calibration-compare-relation">{rel}</span>
        <button type="button" onClick={swap} disabled={busy || !A || !B} data-testid="calibration-compare-swap" title="Swap the two values (X)"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 transition-colors hover:bg-muted disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
          <ArrowLeftRight size={14} aria-hidden="true" /> Swap
        </button>
        {nudgeButtons(B, "right")}
      </div>
    </div>
  );
}
