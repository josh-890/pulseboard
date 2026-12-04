"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, EyeOff, Layers, Link2, Shuffle } from "lucide-react";
import { toast } from "sonner";
import { CompareAddPicker } from "@/components/atlas/compare-add-picker";
import { LevelCompareColumn } from "@/components/atlas/level-compare-column";
import { LevelOrderToggle } from "@/components/atlas/level-order-toggle";
import { ZOOM_FIT, type ZoomView } from "@/components/media/zoomable-image";
import { TrailScope } from "@/components/shared/trail-scope";
import { setEvidenceAnchorAction } from "@/lib/actions/intensity-actions";
import { useStoredValue } from "@/lib/hooks/use-stored-value";
import type { LevelOrder } from "@/lib/intensity-atlas";
import { compareHref } from "@/lib/intensity-level-wall";
import { blindIssues, blindLetters, blindVerdict, moveInOrder, placeAfter, placeBefore, shuffleOrder, toggleTie, type BlindOrder } from "@/lib/intensity-blind";
import { cn } from "@/lib/utils";
import type { CompareCandidate, CompareColumn, IntensityCompare } from "@/lib/services/intensity-atlas-service";

export type LevelCompareStageProps = {
  data: IntensityCompare;
  /** Every entry rated — what "+ Add" offers */
  candidates: CompareCandidate[];
};

type Cols = "2" | "3" | "4";

const SEGMENT = "px-2.5 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring";
const ON = "bg-rose-500/15 text-rose-600 dark:text-rose-400";
const OFF = "text-muted-foreground hover:bg-white/10 hover:text-foreground";
/** A column's width for 2 / 3 / 4 shown (gap 0.75rem); a phone shows two */
const WIDTH: Record<Cols, string> = {
  "2": "sm:w-[calc((100%-0.75rem)/2)]",
  "3": "sm:w-[calc((100%-1.5rem)/3)]",
  "4": "sm:w-[calc((100%-2.25rem)/4)]",
};

// The compare stage (2026-11-29): two to four bands large, side by side —
// Lightroom's Compare/Survey and a grading atlas's standard photographs in
// one. Columns by level; a pinned one stays first and holds still while
// Shift+←/→ pages the others; Link zoom couples the views.
export function LevelCompareStage({ data, candidates }: LevelCompareStageProps) {
  const router = useRouter();
  const [order, setOrder] = useStoredValue<LevelOrder>("atlas.intensity.order", "asc");
  const [cols, setCols] = useStoredValue<Cols>("atlas.compare.cols", "3");
  const [linkMode, setLinkMode] = useStoredValue<"on" | "off">("atlas.compare.linkZoom", "off");
  const [stackMode, setStackMode] = useStoredValue<"on" | "off">("atlas.compare.stacked", "off");
  const linked = linkMode === "on";
  const stacked = stackMode === "on";
  const [pinned, setPinned] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(data.columns[0]?.key ?? null);
  // The photo shown per column, by id — it holds when an anchor reorders the strip
  const [shown, setShown] = useState<Record<string, string>>({});
  const [view, setView] = useState<ZoomView>(ZOOM_FIT);
  const [changing, startChange] = useTransition();
  // Blind mode (C2, 2026-12-05): shuffled, lettered, ordered by you, then revealed
  const [blind, setBlind] = useState<{ order: BlindOrder; letters: Record<string, string>; revealed: boolean } | null>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);

  // Adding and removing rewrites the link — Back, a bookmark and a reload keep it
  const keys = data.columns.map((c) => c.key);
  const setKeys = (next: string[]) => startChange(() => router.replace(compareHref(next), { scroll: false }));
  const add = (key: string) => {
    setFocusKey(key);
    setKeys([...keys, key]);
  };
  const remove = (key: string) => {
    if (pinned === key) setPinned(null);
    setKeys(keys.filter((k) => k !== key));
  };

  const startBlind = () => {
    const order = shuffleOrder(data.columns.map((c) => c.key));
    setBlind({ order, letters: blindLetters(order), revealed: false });
    setPinned(null);
    setFocusKey(order[0]?.[0] ?? null);
  };
  const reorder = (f: (o: BlindOrder) => BlindOrder) => setBlind((b) => (b && !b.revealed ? { ...b, order: f(b.order) } : b));
  // Columns that left the stage drop out of the order (an anchor's refresh keeps them all)
  const blindOrder = useMemo(() => {
    if (!blind) return null;
    const known = new Set(data.columns.map((c) => c.key));
    return blind.order.map((g) => g.filter((k) => known.has(k))).filter((g) => g.length > 0);
  }, [blind, data.columns]);
  const levelOf = useMemo(() => new Map(data.columns.map((c) => [c.key, c.level] as const)), [data.columns]);
  const mismatches = useMemo(() => (blind?.revealed && blindOrder ? blindVerdict(blindOrder, (k) => levelOf.get(k) ?? 0) : []), [blind, blindOrder, levelOf]);
  const issues = useMemo(() => (blind ? blindIssues(mismatches, blind.letters) : {}), [blind, mismatches]);
  const tiedTo = (key: string) => {
    const g = blindOrder?.find((x) => x.includes(key));
    const i = g ? g.indexOf(key) : -1;
    return g && i > 0 ? (blind?.letters[g[i - 1]!] ?? null) : null;
  };

  const columns = useMemo(() => {
    if (blindOrder) {
      const byKey = new Map(data.columns.map((c) => [c.key, c]));
      return blindOrder.flat().flatMap((k) => byKey.get(k) ?? []);
    }
    const sorted = [...data.columns].sort((x, y) => (order === "asc" ? x.level - y.level : y.level - x.level) || x.name.localeCompare(y.name));
    const pin = sorted.find((c) => c.key === pinned);
    return pin ? [pin, ...sorted.filter((c) => c !== pin)] : sorted;
  }, [data.columns, order, pinned, blindOrder]);

  const indexOf = (c: CompareColumn) => Math.max(0, c.photos.findIndex((p) => p.mediaItemId === shown[c.key]));
  const page = (c: CompareColumn, to: number) => {
    const i = Math.max(0, Math.min(c.photos.length - 1, to));
    const id = c.photos[i]?.mediaItemId;
    if (id) setShown((s) => ({ ...s, [c.key]: id }));
    setView(ZOOM_FIT);
  };
  const anchor = async (c: CompareColumn, photo: CompareColumn["photos"][number]) => {
    const r = await setEvidenceAnchorAction(photo.links, !photo.isAnchor);
    if (!r.success) toast.error(r.error ?? "Could not save");
    else {
      // While blind the toast must not name the act
      const name = blind && !blind.revealed ? `column ${blind.letters[c.key] ?? "?"}` : c.name;
      toast.success(photo.isAnchor ? `No longer an anchor of ${name}` : `Anchor of ${name}`);
    }
    router.refresh();
  };

  // The keyboard: 1–4 a column, ←/→ its photos (Shift: every unpinned column), A anchor, Z link zoom, S stacked
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const focused = columns.find((c) => c.key === focusKey) ?? columns[0];
      if (/^[1-4]$/.test(e.key)) {
        const c = columns[Number(e.key) - 1];
        if (c) {
          setFocusKey(c.key);
          document.querySelector(`[data-key="${CSS.escape(c.key)}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        const d = e.key === "ArrowLeft" ? -1 : 1;
        if (e.shiftKey) {
          for (const c of columns) if (c.key !== pinned) page(c, indexOf(c) + d);
        }
        else if (focused) page(focused, indexOf(focused) + d);
      } else if (e.key === "a" || e.key === "A") {
        const p = focused?.photos[indexOf(focused)];
        if (focused && p && !stacked) void anchor(focused, p);
      } else if (e.key === "z" || e.key === "Z") {
        setLinkMode(linked ? "off" : "on");
        setView(ZOOM_FIT);
      } else if (e.key === "s" || e.key === "S") {
        setStackMode(stacked ? "off" : "on");
      } else if (e.key === "b" || e.key === "B") {
        if (blind) setBlind(null);
        else if (data.columns.length >= 2) startBlind();
      } else if (blind && !blind.revealed && focused && (e.key === "[" || e.key === "]")) {
        reorder((o) => moveInOrder(o, focused.key, e.key === "[" ? -1 : 1));
      } else if (blind && !blind.revealed && focused && e.key === "=") {
        reorder((o) => toggleTie(o, focused.key));
      } else if (blind && !blind.revealed && e.key === "Enter") {
        setBlind({ ...blind, revealed: true });
      } else if (blind?.revealed && (e.key === "n" || e.key === "N")) {
        startBlind();
      } else if (e.key === "Escape") {
        if (blind) setBlind(null);
        else router.back();
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <TrailScope title="Atlas · Compare">
      <div className="flex h-[calc(100dvh-5.5rem)] flex-col gap-3 pt-3 md:h-[calc(100dvh-6rem)]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <ChevronLeft size={15} aria-hidden="true" /> Back
          </button>
          <h1 className="mr-2 text-lg font-semibold">Compare</h1>
          {!blind && <LevelOrderToggle order={order} onChange={setOrder} />}
          <div className="hidden items-center overflow-hidden rounded-lg border border-white/15 bg-background/60 text-xs sm:flex" role="group" aria-label="Columns shown">
            {(["2", "3", "4"] as const).map((n, i) => (
              <button key={n} type="button" aria-pressed={cols === n} onClick={() => setCols(n)} className={cn(SEGMENT, i > 0 && "border-l border-white/10", cols === n ? ON : OFF)}>
                {n}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-pressed={linked}
            onClick={() => {
              setLinkMode(linked ? "off" : "on");
              setView(ZOOM_FIT);
            }}
            title="Zoom and pan every column together (Z)"
            className={cn("flex items-center gap-1.5 rounded-lg border border-white/15 bg-background/60 text-xs", SEGMENT, linked ? ON : OFF)}
          >
            <Link2 size={13} aria-hidden="true" /> Link zoom
          </button>
          <button
            type="button"
            aria-pressed={stacked}
            onClick={() => setStackMode(stacked ? "off" : "on")}
            title="Each column's anchors one under another (S)"
            className={cn("flex items-center gap-1.5 rounded-lg border border-white/15 bg-background/60 text-xs", SEGMENT, stacked ? ON : OFF)}
          >
            <Layers size={13} aria-hidden="true" /> Anchors stacked
          </button>
          <button
            type="button"
            aria-pressed={!!blind}
            onClick={() => (blind ? setBlind(null) : startBlind())}
            disabled={!blind && data.columns.length < 2}
            title={blind ? "Leave blind mode — the columns sort by level again (B)" : "Order the columns without names or levels, then reveal (B)"}
            className={cn("flex items-center gap-1.5 rounded-lg border border-white/15 bg-background/60 text-xs disabled:opacity-40", SEGMENT, blind ? ON : OFF)}
            data-testid="blind-toggle"
          >
            <EyeOff size={13} aria-hidden="true" /> {blind?.revealed ? "Sort by level" : "Blind"}
          </button>
          {blind && !blind.revealed && (
            <button
              type="button"
              onClick={() => setBlind({ ...blind, revealed: true })}
              className="rounded-lg bg-rose-500 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Reveal ⏎
            </button>
          )}
          {blind?.revealed && (
            <>
              <span className={cn("text-xs", mismatches.length ? "text-amber-700 dark:text-amber-300" : "text-emerald-600 dark:text-emerald-400")} data-testid="blind-result" role="status">
                {mismatches.length ? `${mismatches.length} pair${mismatches.length === 1 ? "" : "s"} differ from the ladder` : "Your order matches the ladder"}
              </span>
              <button type="button" onClick={startBlind} title="Shuffle again (N)" className={cn("flex items-center gap-1.5 rounded-lg border border-white/15 bg-background/60 text-xs", SEGMENT, OFF)}>
                <Shuffle size={13} aria-hidden="true" /> New round
              </button>
            </>
          )}
          {!blind && <CompareAddPicker candidates={candidates} chosen={keys} max={data.max} onAdd={add} disabled={changing} />}
          <span className="ml-auto hidden text-[11px] text-muted-foreground lg:inline">
            {blind && !blind.revealed
              ? "low → high · 1–4 column · [ ] move · = tie · drag a header · ⏎ reveal · Esc leave"
              : "1–4 column · ←/→ photo · Shift+←/→ all but the pinned · A anchor · B blind · double-click zoom"}
          </span>
        </div>

        {columns.length === 0 ? (
          <div className="rounded-2xl border border-white/20 bg-card/70 p-12 text-center text-sm text-muted-foreground">
            Nothing to compare yet — pick entries with <span className="font-medium text-foreground">+ Add</span>, or on the{" "}
            <Link href="/atlas/intensity/levels" className="underline underline-offset-2 hover:text-foreground">
              Level wall
            </Link>
            .
          </div>
        ) : (
          <div className={cn("flex min-h-0 flex-1 snap-x gap-3 overflow-x-auto transition-opacity", changing && "opacity-60")} data-testid="compare-stage" aria-busy={changing}>
            {columns.map((c, i) => (
              <div key={c.key} className={cn("flex min-h-0 w-[calc((100%-0.75rem)/2)] shrink-0 flex-col", WIDTH[cols])}>
                <LevelCompareColumn
                  column={c}
                  data={data}
                  index={indexOf(c)}
                  onIndex={(to) => page(c, to)}
                  focused={focusKey === c.key}
                  onFocus={() => setFocusKey(c.key)}
                  pinned={pinned === c.key}
                  onPin={() => setPinned(pinned === c.key ? null : c.key)}
                  onRemove={changing ? undefined : () => remove(c.key)}
                  stacked={stacked}
                  onAnchor={(p) => void anchor(c, p)}
                  view={linked ? view : undefined}
                  onViewChange={linked ? setView : undefined}
                  hotkey={i < 4 ? i + 1 : null}
                  blind={
                    blind
                      ? {
                          letter: blind.letters[c.key] ?? "?",
                          tiedTo: tiedTo(c.key),
                          revealed: blind.revealed,
                          issues: issues[c.key] ?? [],
                          onDragStart: () => setDragKey(c.key),
                          onDrop: (after) => {
                            if (dragKey) reorder((o) => (after ? placeAfter : placeBefore)(o, dragKey, c.key));
                            setDragKey(null);
                          },
                        }
                      : undefined
                  }
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </TrailScope>
  );
}
