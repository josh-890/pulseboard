"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Info, Undo2 } from "lucide-react";
import { useOpenPhoto } from "@/components/atlas/calibration-photo-viewer";
import { CalibrationSortBeyond, type BeyondPick } from "@/components/atlas/calibration-sort-beyond";
import { CalibrationSortBucket, type SortBucket } from "@/components/atlas/calibration-sort-bucket";
import { CalibrationSortReserve } from "@/components/atlas/calibration-sort-reserve";
import { CalibrationSortStage, type SortPhoto } from "@/components/atlas/calibration-sort-stage";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DETAILS } from "@/lib/scale-coverage";
import { ATTRIBUTE_HELP } from "@/lib/scale-explanations";
import { DEFAULT_TARGET, DETAILS_AXIS, isChosen, missingAxes, SOLO_AXES } from "@/lib/scale-rules";
import { nextAfter, reserveOf, reserveOrder } from "@/lib/scale-sort-reserve";
import { addressToCheck, beyondRange, PORT_STRAIN, STRAIN_PORT, strainAllowed } from "@/lib/scale-strain";
import { useStoredValue } from "@/lib/hooks/use-stored-value";
import type { ScaleAttributeView } from "@/lib/scale-calibration";
import { cn } from "@/lib/utils";

export type { SortPhoto } from "@/components/atlas/calibration-sort-stage";

export type CalibrationAxisSortProps = {
  open: boolean;
  onClose: () => void;
  attributes: ScaleAttributeView[];
  photos: SortPhoto[];
  busy: boolean;
  error: string | null;
  /** sets (ordinal) or takes away (null) one axis of a photo */
  onSet: (id: string, key: string, ordinal: number | null) => Promise<void>;
  /** sets several axes of a photo at once (one undo) */
  onSetMany: (id: string, patch: [string, number][]) => Promise<void>;
  onDetails: (id: string, details: number | null) => Promise<void>;
  onTarget: (levelId: string, target: number | null) => Promise<void>;
  /** opens the photo on the card (closes the workspace) */
  onOpenCard: (id: string) => void;
  /** the last undoable change (Ctrl+Z works page-wide), null = nothing */
  lastEdit: string | null;
  onUndo: () => void;
};

const AXIS_KEY = "pulseboard.calibration.sort-axis";
/** photos parked as n.a. on Z with the reason still open (2027-01-02) — this browser only */
const PARKED_KEY = "pulseboard.calibration.z-parked";
const digitOf = (code: string) => { const m = /^(?:Digit|Numpad)([0-9])$/.exec(code); return m ? Number(m[1]) : null; };

// Sort by axis — the workspace (2026-12-28; rebuilt 2026-12-31 with the user, after Photo Mechanic / Narrative Select
// culling, Lightroom Survey, Prodigy / Label Studio classification, Q-sort tools and the radiology reference atlas):
// full screen, three zones always in view — the reserve left (begun first, then by woman · set, uncropped), the chosen
// photo large in the middle (zoom, its other axes below), the levels right (definition, count / target, examples).
// Hovering a level ~0.3 s or dragging a photo over it splits the middle: the photo against that level's photos at the
// same size; a click pins it (Esc unpins). Keys: 0–9 put the photo into that level and the next one comes; Shift+0–9
// compares; ←/→ choose; ↑/↓ browse the comparison; ⌫ takes the level away; Enter opens the card; Ctrl+Z undoes.
export function CalibrationAxisSort({ open, onClose, attributes, photos, busy, error, onSet, onSetMany, onDetails, onTarget, onOpenCard, lastEdit, onUndo }: CalibrationAxisSortProps) {
  const openPhoto = useOpenPhoto();
  const content = useRef<HTMLDivElement>(null);
  const axes = useMemo(() => [...SOLO_AXES.filter((k) => attributes.some((a) => a.key === k)), DETAILS_AXIS], [attributes]);
  const [storedAxis, setStoredAxis] = useStoredValue<string>(AXIS_KEY, "Z");
  const axis = axes.includes(storedAxis) ? storedAxis : axes[0] ?? "Z";
  const [view, setView] = useState<"sort" | "gaps">("sort");
  const [picked, setPicked] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [includeSorted, setIncludeSorted] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [peek, setPeek] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const [compareAt, setCompareAt] = useState(0);
  // n.a. — strain 2+ (2027-01-02): the photo whose strain is being asked for, Z only
  const [beyondFor, setBeyondFor] = useState<string | null>(null);
  const attribute = attributes.find((a) => a.key === axis);
  const isDetails = axis === DETAILS_AXIS;
  const valueOf = (p: SortPhoto) => (isDetails ? p.details ?? undefined : p.levels[axis]);
  const byId = new Map(photos.map((p) => [p.id, p]));
  const help = ATTRIBUTE_HELP[axis];
  // parked = n.a. on Z without a strain yet; a photo whose strain 2+ is set is beyond Z anyway and drops out
  const [parkedRaw, setParkedRaw] = useStoredValue<string>(PARKED_KEY, "[]");
  const parkedIds = useMemo(() => {
    try { const v: unknown = JSON.parse(parkedRaw); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; }
  }, [parkedRaw]);
  const parked = new Set(parkedIds.filter((id) => { const p = byId.get(id); return !!p && !beyondRange("Z", p.levels); }));
  const zParked = axis === "Z" ? parked.size : 0;
  const writeParked = (ids: string[]) => setParkedRaw(JSON.stringify([...new Set(ids)]));
  const strainBadge = (p: SortPhoto) => ["UP", "UA"].filter((k) => (p.levels[k] ?? 0) >= 2).map((k) => `${k} ${p.levels[k]}`).join(" · ");

  const buckets: SortBucket[] = isDetails
    ? DETAILS.map((d, i) => ({ ordinal: i, name: d, levelId: null, target: DEFAULT_TARGET }))
    : (attribute?.levels ?? []).map((l) => ({ ordinal: l.ordinal, name: l.name, help: help?.levels[l.ordinal], levelId: l.id, target: l.target ?? DEFAULT_TARGET }));
  const nameOf = (o: number) => buckets.find((b) => b.ordinal === o)?.name ?? String(o);
  // photos where this axis is beyond its range (2027-01-01: Z from strain 2) are neither offered nor bucket examples
  const inRange = (p: SortPhoto) => isDetails || (!beyondRange(axis, p.levels) && !(axis === "Z" && parked.has(p.id)));
  const here = photos.filter(inRange);
  const membersOf = (o: number) => here.filter((p) => valueOf(p) === o);
  // the photos put here in this visit first — a new one must show among the examples, not hide behind "+n"
  const [recent, setRecent] = useState<string[]>([]);
  const ownOf = (o: number) => {
    const ids = membersOf(o).filter((p) => isDetails || !p.rule.includes(axis)).map((p) => p.id);
    return [...recent.filter((id) => ids.includes(id)), ...ids.filter((id) => !recent.includes(id))];
  };

  const reserve = reserveOf(here.map((p) => ({ id: p.id, chosen: isChosen(p.levels, p.rule, p.details), value: valueOf(p), woman: p.woman, sessionId: p.sessionId, sessionName: p.sessionName })), includeSorted);
  const order = reserveOrder(reserve, collapsed);
  const selected = picked && byId.has(picked) ? picked : order[0] ?? null;
  const photo = selected ? byId.get(selected) ?? null : null;
  const selectedValue = photo ? valueOf(photo) : undefined;

  const compareOrdinal = pinned ?? peek;
  const compareBucket = compareOrdinal != null ? buckets.find((b) => b.ordinal === compareOrdinal) ?? null : null;
  // own photos first, then those a rule put here; the chosen photo itself is left out
  const compareMembers = compareBucket ? [...ownOf(compareBucket.ordinal), ...membersOf(compareBucket.ordinal).map((p) => p.id).filter((id) => !ownOf(compareBucket.ordinal).includes(id))].filter((id) => id !== selected) : [];

  const choose = (id: string | null) => { setPicked(id); setWarning(null); };
  const setPeekAt = (o: number | null) => { if (o !== peek) setCompareAt(0); setPeek(o); };
  const togglePin = (o: number) => { setCompareAt(0); setPinned((p) => (p === o ? null : o)); };
  const changeAxis = (k: string) => { setBeyondFor(null); setStoredAxis(k); setView("sort"); setWarning(null); setPeek(null); setPinned(null); setCompareAt(0); };

  const put = async (id: string, ordinal: number | null) => {
    const p = byId.get(id);
    if (!p) { setWarning("That is not a calibration photo — drag a photo from the reserve, the large photo or a level."); return; }
    setWarning(null);
    if (ordinal != null && !isDetails && beyondRange(axis, p.levels)) { setWarning(beyondRange(axis, p.levels)); return; }
    // a parked photo: taken back (⌫ / dropped on the reserve) or sorted into a level after all
    if (axis === "Z" && parked.has(id)) {
      writeParked([...parked].filter((x) => x !== id));
      if (ordinal == null) return;
    }
    if (!isDetails && ordinal != null && ordinal > 0 && !strainAllowed(axis, p.levels)) {
      setWarning(`${axis} needs ${STRAIN_PORT[axis]} in view on this photo — set ${STRAIN_PORT[axis]} first.`);
      return;
    }
    // the same level again only makes a rule value the user's own
    if (ordinal != null && valueOf(p) === ordinal && (isDetails || !p.rule.includes(axis))) return;
    if (ordinal == null && valueOf(p) === undefined) return;
    // the next photo of the reserve comes when the chosen one was put away
    if (ordinal != null && id === selected && order.includes(id)) setPicked(nextAfter(order, id));
    if (ordinal != null) setRecent((r) => [id, ...r.filter((x) => x !== id)]);
    if (isDetails) await onDetails(id, ordinal);
    else await onSet(id, axis, ordinal);
  };

  // the reason Z is n.a.: the opening (when still missing) and its strain; the photo then leaves Z's reserve
  const putBeyond = async ({ id, port, strain, portLevel }: BeyondPick) => {
    setWarning(null);
    setBeyondFor(null);
    if (id === selected && order.includes(id)) setPicked(nextAfter(order, id));
    if (parked.has(id)) writeParked([...parked].filter((x) => x !== id));
    await onSetMany(id, [...(portLevel != null ? [[port, portLevel] as [string, number]] : []), [PORT_STRAIN[port], strain]]);
  };
  const parkBeyond = (id: string) => {
    setWarning(null);
    setBeyondFor(null);
    if (id === selected && order.includes(id)) setPicked(nextAfter(order, id));
    writeParked([...parked, id]);
  };
  const beyondTarget = beyondFor ? byId.get(beyondFor) ?? null : null;
  const beyondMembers = axis === "Z"
    ? [...photos.filter((p) => beyondRange("Z", p.levels)).map((p) => ({ id: p.id, thumb: p.thumb, badge: strainBadge(p) || "2+" })),
       ...photos.filter((p) => parked.has(p.id)).map((p) => ({ id: p.id, thumb: p.thumb, badge: "?" }))]
    : [];

  useEffect(() => {
    if (!open || view !== "sort") return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      // only while the workspace has the focus (not under the full-screen viewer)
      if (!content.current || !content.current.contains(document.activeElement)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const d = digitOf(e.code);
      if (d != null) {
        if (!buckets.some((b) => b.ordinal === d)) return;
        e.preventDefault();
        if (e.shiftKey) togglePin(d);
        else if (selected) void put(selected, d);
        return;
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const at = selected ? order.indexOf(selected) : -1;
        const next = order[e.key === "ArrowRight" ? at + 1 : Math.max(at - 1, 0)];
        if (next) choose(next);
      } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && compareMembers.length > 1) {
        e.preventDefault();
        const n = compareMembers.length;
        setCompareAt((i) => (Math.min(i, n - 1) + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
      } else if ((e.key === "Backspace" || e.key === "Delete") && selected) {
        e.preventDefault();
        void put(selected, null);
      } else if ((e.key === "n" || e.key === "N") && axis === "Z" && selected) {
        e.preventDefault();
        setBeyondFor(selected);
      } else if (e.key === "Enter" && selected) {
        e.preventDefault();
        onOpenCard(selected);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const gaps = photos.filter((p) => isChosen(p.levels, p.rule, p.details))
    .map((p) => ({ p, missing: missingAxes(p.levels, p.details, axes.filter((k) => k !== DETAILS_AXIS)) })).filter((g) => g.missing.length);
  const chosenCount = photos.filter((p) => isChosen(p.levels, p.rule, p.details)).length;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent ref={content} data-testid="axis-sort"
        onEscapeKeyDown={(e) => {
          if (beyondFor) { e.preventDefault(); setBeyondFor(null); }
          else if (pinned != null) { e.preventDefault(); setPinned(null); }
        }}
        className="top-0 left-0 flex h-[100dvh] w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-2 overflow-y-auto rounded-none border-0 p-2 sm:max-w-none sm:p-3 md:overflow-hidden data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 motion-reduce:animate-none">
        <div className="flex flex-wrap items-center gap-2 pr-10">
          <DialogTitle className="text-base">Sort by axis</DialogTitle>
          <DialogDescription className="sr-only">Sort the calibration photos into the levels of one axis: reserve left, the chosen photo in the middle, the levels right.</DialogDescription>
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Axis">
            {axes.map((k) => {
              const set = photos.filter((p) => isChosen(p.levels, p.rule, p.details) && (k === DETAILS_AXIS ? p.details != null : p.levels[k] !== undefined)).length;
              return (
                <button key={k} type="button" role="tab" aria-selected={view === "sort" && k === axis} onClick={() => changeAxis(k)} data-testid={`axis-sort-tab-${k}`}
                  className={cn("rounded-lg border px-2 py-0.5 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none",
                    view === "sort" && k === axis ? "border-rose-400/60 bg-rose-500/15" : "border-border hover:bg-muted")}>
                  <span className="font-mono">{k}</span> <span className="text-muted-foreground tabular-nums">{set}/{chosenCount}</span>
                </button>
              );
            })}
            <button type="button" role="tab" aria-selected={view === "gaps"} onClick={() => setView("gaps")} data-testid="axis-sort-tab-gaps"
              className={cn("rounded-lg border px-2 py-0.5 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none",
                view === "gaps" ? "border-amber-400/60 bg-amber-500/15" : "border-border hover:bg-muted")}>
              Gaps <span className="tabular-nums">{gaps.length}</span> · complete <span className="tabular-nums">{chosenCount - gaps.length}/{chosenCount}</span>
            </button>
          </div>
          <div className="ml-auto flex items-center gap-2 text-xs">
            {lastEdit && <span className="text-muted-foreground hidden max-w-64 truncate lg:inline" data-testid="axis-sort-undo-line">last: {lastEdit}</span>}
            <button type="button" onClick={onUndo} disabled={!lastEdit || busy} data-testid="axis-sort-undo" title="Undo (Ctrl+Z)"
              className="hover:bg-muted inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 transition-colors focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none disabled:opacity-40">
              <Undo2 size={12} aria-hidden="true" /> Undo
            </button>
          </div>
        </div>
        {(error || warning) && <p role="alert" className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-700 dark:text-amber-200">{error ?? warning}</p>}

        {view === "gaps" ? (
          <section data-testid="axis-sort-gaps" className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
            <p className="text-muted-foreground text-xs">Chosen photos with axes still missing — a value is comparable only when every axis is set on purpose (rule values count as set). Click an axis to sort it.</p>
            {gaps.length ? gaps.map(({ p, missing }) => (
              <div key={p.id} className="flex items-center gap-2 rounded-lg border border-border p-1.5" data-testid={`axis-sort-gap-${p.id}`}>
                <button type="button" onClick={() => onOpenCard(p.id)} title="Open on the card" className="flex h-14 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-black/20 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none">
                  {p.thumb
                    // eslint-disable-next-line @next/next/no-img-element -- local media, already sized variants
                    ? <img src={p.thumb} alt="" loading="lazy" className="h-full w-full object-contain" />
                    : <span className="bg-muted block h-full w-full" />}
                </button>
                <span className="text-muted-foreground hidden min-w-0 truncate text-xs sm:inline">{p.woman}</span>
                <div className="flex flex-wrap gap-1">
                  {missing.map((k) => (
                    <button key={k} type="button" onClick={() => { changeAxis(k); setIncludeSorted(false); choose(p.id); }}
                      className="rounded-md border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[11px] transition-colors hover:bg-amber-500/20 focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:outline-none">{k}</button>
                  ))}
                </div>
              </div>
            )) : <p className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-3 text-center text-sm">{chosenCount ? "Every chosen photo is complete." : "No photo chosen yet — sort one into a level."}</p>}
          </section>
        ) : (
          <div className="grid min-h-0 flex-1 gap-2 md:grid-cols-[minmax(10rem,15rem)_minmax(0,1fr)_minmax(17rem,24rem)]">
            <div className="flex max-h-72 min-h-0 flex-col md:max-h-none">
              <CalibrationSortReserve reserve={reserve} thumbOf={(id) => byId.get(id)?.thumb ?? null}
                badgeOf={(id) => { const p = byId.get(id); const v = p ? valueOf(p) : undefined; return includeSorted && v !== undefined ? `${axis === DETAILS_AXIS ? DETAILS[v] : v}` : null; }}
                checkOf={(id) => { const p = byId.get(id); return p ? addressToCheck(p.levels) : null; }}
                ruleOf={(id) => !isDetails && !!byId.get(id)?.rule.includes(axis)}
                selected={selected} onSelect={(id) => choose(id)} onView={(id, ids) => openPhoto(id, { ids })}
                collapsed={collapsed} onToggleGroup={(k) => setCollapsed((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })}
                includeSorted={includeSorted} onIncludeSorted={setIncludeSorted} onDropBack={(id) => void put(id, null)} />
            </div>
            <CalibrationSortStage axis={axis} axes={axes} photo={photo}
              current={selectedValue !== undefined ? `${selectedValue} ${nameOf(selectedValue)}` : null}
              compare={compareBucket ? { bucket: compareBucket, members: compareMembers, pinned: pinned != null } : null}
              check={photo ? addressToCheck(photo.levels) : null}
              compareAt={compareAt} onCompareAt={setCompareAt} photoOf={(id) => byId.get(id)}
              onUnpin={() => setPinned(null)} onPutHere={(o) => { if (selected) void put(selected, o); }}
              onSelect={(id) => choose(id)} onOpenCard={onOpenCard} onView={(id, ids) => openPhoto(id, { ids })} busy={busy} />
            <section aria-label="Levels" aria-busy={busy} className="flex min-h-0 flex-col gap-1 md:overflow-y-auto">
              <div className="flex items-start gap-1.5 px-0.5 text-xs">
                <span className="font-mono">{axis}</span>
                <span className="min-w-0 flex-1 font-medium">{isDetails ? "Details — closeness of the lens" : attribute?.name}</span>
                {help && (
                  <span className="text-muted-foreground shrink-0 cursor-help" title={`${help.what}${help.not ? `\n\nNot: ${help.not}` : ""}`} aria-label="What it measures">
                    <Info size={13} aria-hidden="true" />
                  </span>
                )}
              </div>
              {photos.length > here.length && (
                <p className="px-0.5 text-[11px] leading-tight text-muted-foreground" data-testid="axis-sort-beyond-range">
                  {photos.length - here.length - zParked} photo{photos.length - here.length - zParked === 1 ? "" : "s"} beyond {axis}&rsquo;s range (strain 2 or more){zParked > 0 && <> · {zParked} parked (reason open)</>} — in the n.a. basket, not counted.
                </p>
              )}
              {buckets.map((b) => {
                const members = membersOf(b.ordinal);
                const own = ownOf(b.ordinal);
                return (
                  <CalibrationSortBucket key={b.ordinal} axis={axis} bucket={b} own={own} ruled={members.length - own.length}
                    thumbOf={(id) => byId.get(id)?.thumb ?? null} checkOf={(id) => { const p = byId.get(id); return p ? addressToCheck(p.levels) : null; }} holdsSelected={selectedValue === b.ordinal}
                    active={compareOrdinal === b.ordinal} pinned={pinned === b.ordinal}
                    onPeek={(o) => { if (pinned == null) setPeekAt(o); }} onPin={togglePin}
                    onDrop={(id) => void put(id, b.ordinal)} onTarget={(l, v) => void onTarget(l, v)} />
                );
              })}
              {axis === "Z" && (
                <CalibrationSortBeyond attributes={attributes} target={beyondTarget} open={!!beyondTarget} busy={busy}
                  onOpen={(id) => { if (id) { if (id !== selected) choose(id); setBeyondFor(id); } }}
                  onClose={() => setBeyondFor(null)} onPick={(pick) => void putBeyond(pick)} onPark={parkBeyond}
                  members={beyondMembers} selected={selected} onChoose={(id) => { choose(id); setBeyondFor(id); }} onView={(id, ids) => openPhoto(id, { ids })} />
              )}
              <p className="text-muted-foreground hidden px-0.5 text-[11px] leading-snug md:block">
                {axis === "Z" && <><span className="font-mono">N</span> n.a. (strain 2+) · </>}<span className="font-mono">0–9</span> put + next · <span className="font-mono">Shift+0–9</span> compare · ←/→ choose · ↑/↓ browse the level · ⌫ take away · Enter card · Esc unpin / close
              </p>
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
