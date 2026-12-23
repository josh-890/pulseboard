"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Undo2 } from "lucide-react";
import { CalibrationAnswerBar } from "@/components/atlas/calibration-answer-bar";
import { CalibrationCard } from "@/components/atlas/calibration-card";
import { CalibrationIssueDialog } from "@/components/atlas/calibration-issue-dialog";
import { CalibrationIssueList } from "@/components/atlas/calibration-issue-list";
import { CalibrationPhotoViewer, type ViewerPhoto } from "@/components/atlas/calibration-photo-viewer";
import { CalibrationPlacement } from "@/components/atlas/calibration-placement";
import type { ExampleValue } from "@/components/atlas/calibration-category-strip";
import { placementState, round4State } from "@/lib/scale-categories";
import { CalibrationRecommendation } from "@/components/atlas/calibration-recommendation";
import { deleteJudgmentAction, recordJudgmentAction, reviseJudgmentAction, setIssueAcceptedAction } from "@/lib/actions/scale-calibration-actions";
import { useStoredValue } from "@/lib/hooks/use-stored-value";
import {
  ANSWERS, nextRound1, nextRound2, nextRound3, recommend, round1Plan, round3Plan, round4Plan, sideOf, tradeItemsOf, tradeRelations,
  type ScaleJudgmentView, type ScalePair, type ScaleRatingView,
} from "@/lib/scale-calibration";
import { findIssues, issueSummary, newIssues, openIssues, type ScaleIssue } from "@/lib/scale-issues";
import type { CalibrationData } from "@/lib/services/scale-calibration-service";
import { cn } from "@/lib/utils";

export type CalibrationStageProps = { data: CalibrationData };

type Round = "1" | "2" | "3" | "4";
const ROUNDS: { id: Round; label: string; hint: string }[] = [
  { id: "1", label: "Round 1 · Boundaries", hint: "Two boundaries: which step weighs heavier for a model?" },
  { id: "2", label: "Round 2 · Trade-offs", hint: "Two consequences, all else equal: which weighs heavier?" },
  { id: "3", label: "Round 3 · Anchor and repeats", hint: "The zero anchor, then earlier pairs again with the sides swapped" },
  { id: "4", label: "Round 4 · Photos", hint: "" },
];

// The scale calibration stage (2026-12-20): one pair at a time, answered on the seven-step bar (keys 1–7, Backspace
// takes the last answer of this visit back). The next pair follows from the judgments so far; leaving the page pauses —
// every answer is saved at once. An answer that makes a contradiction (a circle, a repeat the other way, distances that
// do not fit) shows a notice at once; the counter opens the list, the dialog resolves one (2026-12-20).
export function CalibrationStage({ data }: CalibrationStageProps) {
  const [round, setRound] = useStoredValue<Round>("atlas.calibration.round", "1");
  const [judgments, setJudgments] = useState<ScaleJudgmentView[]>(data.judgments);
  const [ratings, setRatings] = useState<ScaleRatingView[]>(data.ratings);
  // the placed photos as examples (category, note, Details) — here, since round 4's count follows the categories
  const [examples, setExamples] = useState<Record<string, ExampleValue>>(() => Object.fromEntries(data.profiles.filter((p) => p.kind === "PLACED").map((p) => [p.id, { categoryId: p.categoryId, note: p.note, details: p.details }])));
  const [mine, setMine] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shownAt = useRef<number>(0);
  const [accepted, setAccepted] = useState<Set<string>>(() => new Set(data.accepted));
  const [notice, setNotice] = useState<ScaleIssue | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [resolving, setResolving] = useState<ScaleIssue | null>(null);
  const salt = data.version?.id ?? "";
  const byId = useMemo(() => new Map(data.profiles.map((p) => [p.id, p])), [data.profiles]);
  const photoOf = useCallback((id: string): ViewerPhoto | null => {
    const p = byId.get(id);
    const ph = p?.photos[0];
    return p && ph ? { viewUrl: ph.viewUrl, zoomUrl: ph.zoomUrl, label: p.vignette ?? p.women.find((w) => w.id === p.contributionId)?.label ?? p.referenceName ?? p.label } : null;
  }, [byId]);
  const profileOfItem = useMemo(() => new Map(Object.entries(data.itemOf).map(([p, k]) => [k, p])), [data.itemOf]);
  const itemOf = useMemo(() => new Map(Object.entries(data.itemOf)), [data.itemOf]);
  const items = useMemo(() => tradeItemsOf(data.profiles).items, [data.profiles]);
  const plan1 = useMemo(() => round1Plan(data.profiles, salt), [data.profiles, salt]);
  const plan3 = useMemo(() => round3Plan(data.profiles, judgments, salt), [data.profiles, judgments, salt]);

  const nominal = useMemo(() => new Set(data.attributes.filter((a) => a.nominal).map((a) => a.key)), [data.attributes]);
  const r2 = useMemo(() => nextRound2(items, tradeRelations(judgments, itemOf), salt, nominal), [items, judgments, itemOf, salt, nominal]);
  const pair: ScalePair | null = useMemo(() => {
    if (round === "1") return nextRound1(plan1, judgments);
    if (round === "3") return nextRound3(plan3, judgments);
    if (round === "4") return null;
    if (!r2.next) return null;
    const a = profileOfItem.get(r2.next.a.key), b = profileOfItem.get(r2.next.b.key);
    if (!a || !b) return null;
    const [leftId, rightId] = sideOf(a, b, salt);
    return { round: 2, leftId, rightId };
  }, [round, plan1, plan3, judgments, r2, profileOfItem, salt]);

  const direct = useCallback((id: string) => byId.get(id)?.kind !== "SYNTHETIC", [byId]);
  const issues = useMemo(() => findIssues(judgments, direct), [judgments, direct]);
  const open = useMemo(() => openIssues(issues, accepted), [issues, accepted]);
  const labelOf = useCallback((id: string) => byId.get(id)?.label ?? "?", [byId]);
  const judgmentById = useMemo(() => new Map(judgments.map((j) => [j.id, j])), [judgments]);
  const stillThere = (i: ScaleIssue | null) => !!i && issues.some((x) => x.kind === i.kind && x.key === i.key);

  const r4 = useMemo(() => round4State(placementState(data.profiles.filter((p) => p.kind === "PLACED").map((p) => ({ profileId: p.id, categoryId: examples[p.id]?.categoryId ?? null, details: examples[p.id]?.details ?? null })), ratings), ratings), [data.profiles, examples, ratings]);
  const counts = {
    "1": `${judgments.filter((j) => j.round === 1).length} / ${plan1.length}`,
    "2": `${judgments.filter((j) => j.round === 2).length} answered · ${r2.open} open`,
    "3": `${judgments.filter((j) => j.round === 3).length} / ${plan3.length}`,
    "4": `${r4.placed.size + ratings.filter((r) => r.repeatOfId).length} / ${round4Plan(data.profiles, ratings, salt, r4).length}`,
  };

  useEffect(() => { shownAt.current = Date.now(); }, [pair?.leftId, pair?.rightId, round]);

  const recommended = useMemo(() => (pair ? recommend(byId.get(pair.leftId)?.priorValue, byId.get(pair.rightId)?.priorValue) : null), [pair, byId]);

  const answer = useCallback(async (index: number) => {
    if (!pair || busy) return;
    const a = ANSWERS[index]!;
    const rec = recommended != null ? ANSWERS[recommended]! : null;
    setBusy(true);
    setError(null);
    const input = { round: pair.round, leftProfileId: pair.leftId, rightProfileId: pair.rightId, choice: a.choice, strength: a.strength, ms: Date.now() - shownAt.current, repeatOfId: pair.repeatOfId ?? null,
      recommendedChoice: rec?.choice ?? null, recommendedStrength: rec ? rec.strength : null };
    const r = await recordJudgmentAction(input);
    setBusy(false);
    if (!r.success) { setError(r.error); return; }
    const next = [...judgments, { id: r.id, round: input.round, leftProfileId: input.leftProfileId, rightProfileId: input.rightProfileId, choice: input.choice, strength: input.strength, repeatOfId: input.repeatOfId }];
    const made = newIssues(open, openIssues(findIssues(next, direct), accepted));
    // a circle or a repeat first, then distances
    setNotice(made.find((i) => i.kind !== "STRENGTH") ?? made[0] ?? null);
    setJudgments(next);
    setMine((m) => [...m, r.id]);
  }, [pair, busy, judgments, open, direct, accepted, recommended]);

  const revise = useCallback(async (judgmentId: string, index: number) => {
    const a = ANSWERS[index]!;
    if (!resolving || busy) return;
    setBusy(true);
    setError(null);
    const r = await reviseJudgmentAction(judgmentId, a.choice, a.strength, resolving.kind);
    setBusy(false);
    if (!r.success) { setError(r.error); return; }
    setJudgments((js) => js.map((j) => (j.id === judgmentId ? { ...j, choice: a.choice, strength: a.strength } : j)));
  }, [resolving, busy]);

  const accept = useCallback(async (on: boolean) => {
    if (!resolving || !data.version || busy) return;
    setBusy(true);
    const r = await setIssueAcceptedAction(data.version.id, resolving.kind, resolving.key, on);
    setBusy(false);
    if (!r.success) { setError(r.error); return; }
    const k = `${resolving.kind}:${resolving.key}`;
    setAccepted((s) => { const n = new Set(s); if (on) n.add(k); else n.delete(k); return n; });
  }, [resolving, data.version, busy]);

  const undo = useCallback(async () => {
    const last = mine[mine.length - 1];
    if (!last || busy) return;
    setBusy(true);
    setError(null);
    const r = await deleteJudgmentAction(last);
    setBusy(false);
    if (!r.success) { setError(r.error); return; }
    setMine((m) => m.slice(0, -1));
    setJudgments((js) => js.filter((j) => j.id !== last));
  }, [mine, busy]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (resolving || listOpen || round === "4") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const i = ANSWERS.findIndex((a) => a.key === e.key);
      if (i >= 0) { e.preventDefault(); void answer(i); }
      else if (e.key === "Backspace") { e.preventDefault(); void undo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [answer, undo, resolving, listOpen, round]);

  if (!data.version) {
    return <p className="text-muted-foreground rounded-xl border border-dashed border-white/15 p-6 text-sm">No calibration version yet — it is set up by the data script.</p>;
  }

  const left = pair ? byId.get(pair.leftId) : undefined;
  const right = pair ? byId.get(pair.rightId) : undefined;
  // a trade-off pair (round 2 or its repeat): the attributes either side sets
  const focusKeys = left && right && left.kind === "SYNTHETIC" && right.kind === "SYNTHETIC"
    ? data.attributes.map((a) => a.key).filter((k) => k in left.levels || k in right.levels)
    : undefined;
  const hint = ROUNDS.find((r) => r.id === round)!.hint;

  return (
    <CalibrationPhotoViewer photoOf={photoOf}>
    <div className="space-y-4">
      <div role="tablist" aria-label="Rounds" className="flex flex-wrap gap-1.5">
        {ROUNDS.map((r) => (
          <button
            key={r.id}
            role="tab"
            type="button"
            aria-selected={round === r.id}
            onClick={() => setRound(r.id)}
            data-testid={`calibration-round-${r.id}`}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-left text-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none",
              round === r.id ? "border-rose-400/50 bg-rose-500/15" : "border-white/15 hover:bg-white/10",
            )}
          >
            <span className="block font-medium">{r.label}</span>
            <span className="text-muted-foreground block text-xs tabular-nums">{counts[r.id]}</span>
          </button>
        ))}
        {issues.length > 0 && (
          <button
            type="button"
            onClick={() => setListOpen(true)}
            data-testid="calibration-issues"
            className={cn(
              "ml-auto inline-flex items-center gap-1.5 self-center rounded-lg border px-3 py-1.5 text-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none",
              open.length ? "border-red-400/50 bg-red-500/10 hover:bg-red-500/20" : "border-white/15 hover:bg-white/10",
            )}
          >
            <AlertTriangle size={14} aria-hidden="true" /> Contradictions <span className="tabular-nums">{open.length}</span>
          </button>
        )}
      </div>

      {round === "4" ? <CalibrationPlacement data={data} ratings={ratings} onRatings={setRatings} examples={examples} onExamples={setExamples} /> : <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm">{hint}</p>
        <button
          type="button"
          onClick={() => void undo()}
          disabled={!mine.length || busy}
          className="text-muted-foreground hover:text-foreground inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
          data-testid="calibration-undo"
        >
          <Undo2 size={13} aria-hidden="true" /> Undo <span className="font-mono opacity-60">⌫</span>
        </button>
      </div>

      {notice && stillThere(notice) && (
        <div
          role="alert"
          data-testid="calibration-notice"
          className={cn("flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2 text-sm", notice.kind === "STRENGTH" ? "border-amber-400/40 bg-amber-500/10" : "border-red-400/40 bg-red-500/10")}
        >
          <AlertTriangle size={16} aria-hidden="true" className="shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="font-medium">{notice.kind === "CYCLE" ? "Contradiction: " : notice.kind === "REPEAT" ? "The repeat points the other way: " : "The distances do not fit: "}</span>
            {issueSummary(notice, labelOf)}
          </span>
          <button type="button" onClick={() => { setResolving(notice); setNotice(null); }} className="rounded-lg bg-rose-500/80 px-2.5 py-1 text-xs text-white hover:bg-rose-500" data-testid="calibration-notice-resolve">Resolve</button>
          <button type="button" onClick={() => setNotice(null)} className="rounded-lg border border-white/20 px-2.5 py-1 text-xs hover:bg-white/10">Later</button>
        </div>
      )}

      {error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}

      {pair && left && right ? (
        <div className="space-y-4" aria-busy={busy}>
          <div className="grid gap-3 sm:grid-cols-2">
            <CalibrationCard profile={left} attributes={data.attributes} focusKeys={focusKeys} side="left" />
            <CalibrationCard profile={right} attributes={data.attributes} focusKeys={focusKeys} side="right" />
          </div>
          <CalibrationAnswerBar disabled={busy} recommended={recommended} onAnswer={(i) => void answer(i)} />
          {recommended != null && <CalibrationRecommendation left={left} right={right} recommended={recommended} />}
          {pair.repeatOfId && <p className="text-muted-foreground text-xs">A repeat — answer it fresh, as if for the first time.</p>}
        </div>
      ) : (
        <p data-testid="calibration-round-done" className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-6 text-center text-sm">
          {round === "2" ? "Round 2 is complete — the order of all consequences follows from your answers." : `Round ${round} is complete.`}
        </p>
      )}
      </>}

      <CalibrationIssueList open={listOpen} issues={issues} accepted={accepted} labelOf={labelOf} onPick={(i) => { setListOpen(false); setResolving(i); }} onClose={() => setListOpen(false)} />
      <CalibrationIssueDialog
        issue={resolving}
        judgments={judgmentById}
        labelOf={labelOf}
        resolved={!!resolving && !stillThere(resolving)}
        accepted={!!resolving && accepted.has(`${resolving.kind}:${resolving.key}`)}
        busy={busy}
        onRevise={(id, k) => void revise(id, k)}
        onAccept={(on) => void accept(on)}
        onClose={() => setResolving(null)}
      />
    </div>
    </CalibrationPhotoViewer>
  );
}
