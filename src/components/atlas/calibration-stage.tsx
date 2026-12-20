"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Undo2 } from "lucide-react";
import { CalibrationAnswerBar } from "@/components/atlas/calibration-answer-bar";
import { CalibrationCard } from "@/components/atlas/calibration-card";
import { deleteJudgmentAction, recordJudgmentAction } from "@/lib/actions/scale-calibration-actions";
import { useStoredValue } from "@/lib/hooks/use-stored-value";
import {
  ANSWERS, nextRound1, nextRound2, nextRound3, round1Plan, round3Plan, sideOf, tradeItemsOf, tradeRelations,
  type ScaleJudgmentView, type ScalePair,
} from "@/lib/scale-calibration";
import type { CalibrationData } from "@/lib/services/scale-calibration-service";
import { cn } from "@/lib/utils";

export type CalibrationStageProps = { data: CalibrationData };

type Round = "1" | "2" | "3";
const ROUNDS: { id: Round; label: string; hint: string }[] = [
  { id: "1", label: "Round 1 · Boundaries", hint: "Two boundaries: which step weighs heavier for a model?" },
  { id: "2", label: "Round 2 · Trade-offs", hint: "Two consequences, all else equal: which weighs heavier?" },
  { id: "3", label: "Round 3 · Anchor and repeats", hint: "The zero anchor, then earlier pairs again with the sides swapped" },
];

// The scale calibration stage (2026-12-20): one pair at a time, answered on the seven-step bar (keys 1–7, Backspace
// takes the last answer of this visit back). The next pair follows from the judgments so far; leaving the page pauses —
// every answer is saved at once.
export function CalibrationStage({ data }: CalibrationStageProps) {
  const [round, setRound] = useStoredValue<Round>("atlas.calibration.round", "1");
  const [judgments, setJudgments] = useState<ScaleJudgmentView[]>(data.judgments);
  const [mine, setMine] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shownAt = useRef<number>(0);
  const salt = data.version?.id ?? "";
  const byId = useMemo(() => new Map(data.profiles.map((p) => [p.id, p])), [data.profiles]);
  const profileOfItem = useMemo(() => new Map(Object.entries(data.itemOf).map(([p, k]) => [k, p])), [data.itemOf]);
  const itemOf = useMemo(() => new Map(Object.entries(data.itemOf)), [data.itemOf]);
  const items = useMemo(() => tradeItemsOf(data.profiles).items, [data.profiles]);
  const plan1 = useMemo(() => round1Plan(data.profiles, salt), [data.profiles, salt]);
  const plan3 = useMemo(() => round3Plan(data.profiles, judgments, salt), [data.profiles, judgments, salt]);

  const r2 = useMemo(() => nextRound2(items, tradeRelations(judgments, itemOf), salt), [items, judgments, itemOf, salt]);
  const pair: ScalePair | null = useMemo(() => {
    if (round === "1") return nextRound1(plan1, judgments);
    if (round === "3") return nextRound3(plan3, judgments);
    if (!r2.next) return null;
    const a = profileOfItem.get(r2.next.a.key), b = profileOfItem.get(r2.next.b.key);
    if (!a || !b) return null;
    const [leftId, rightId] = sideOf(a, b, salt);
    return { round: 2, leftId, rightId };
  }, [round, plan1, plan3, judgments, r2, profileOfItem, salt]);

  const counts = {
    "1": `${judgments.filter((j) => j.round === 1).length} / ${plan1.length}`,
    "2": `${judgments.filter((j) => j.round === 2).length} answered · ${r2.open} open`,
    "3": `${judgments.filter((j) => j.round === 3).length} / ${plan3.length}`,
  };

  useEffect(() => { shownAt.current = Date.now(); }, [pair?.leftId, pair?.rightId, round]);

  const answer = useCallback(async (index: number) => {
    if (!pair || busy) return;
    const a = ANSWERS[index]!;
    setBusy(true);
    setError(null);
    const input = { round: pair.round, leftProfileId: pair.leftId, rightProfileId: pair.rightId, choice: a.choice, strength: a.strength, ms: Date.now() - shownAt.current, repeatOfId: pair.repeatOfId ?? null };
    const r = await recordJudgmentAction(input);
    setBusy(false);
    if (!r.success) { setError(r.error); return; }
    setJudgments((js) => [...js, { id: r.id, round: input.round, leftProfileId: input.leftProfileId, rightProfileId: input.rightProfileId, choice: input.choice, strength: input.strength, repeatOfId: input.repeatOfId }]);
    setMine((m) => [...m, r.id]);
  }, [pair, busy]);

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
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const i = ANSWERS.findIndex((a) => a.key === e.key);
      if (i >= 0) { e.preventDefault(); void answer(i); }
      else if (e.key === "Backspace") { e.preventDefault(); void undo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [answer, undo]);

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
      </div>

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

      {error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}

      {pair && left && right ? (
        <div className="space-y-4" aria-busy={busy}>
          <div className="grid gap-3 sm:grid-cols-2">
            <CalibrationCard profile={left} attributes={data.attributes} focusKeys={focusKeys} side="left" />
            <CalibrationCard profile={right} attributes={data.attributes} focusKeys={focusKeys} side="right" />
          </div>
          <CalibrationAnswerBar disabled={busy} onAnswer={(i) => void answer(i)} />
          {pair.repeatOfId && <p className="text-muted-foreground text-xs">A repeat — answer it fresh, as if for the first time.</p>}
        </div>
      ) : (
        <p data-testid="calibration-round-done" className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-6 text-center text-sm">
          {round === "2" ? "Round 2 is complete — the order of all consequences follows from your answers." : `Round ${round} is complete.`}
        </p>
      )}
    </div>
  );
}
