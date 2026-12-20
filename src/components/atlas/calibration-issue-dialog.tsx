"use client";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ANSWERS, type ScaleJudgmentView } from "@/lib/scale-calibration";
import type { ScaleIssue } from "@/lib/scale-issues";
import { cn } from "@/lib/utils";

export type CalibrationIssueDialogProps = {
  issue: ScaleIssue | null;
  /** the judgments as they are now */
  judgments: Map<string, ScaleJudgmentView>;
  labelOf: (profileId: string) => string;
  /** the issue is gone with the present answers */
  resolved: boolean;
  accepted: boolean;
  busy: boolean;
  onRevise: (judgmentId: string, answerIndex: number) => void;
  onAccept: (accepted: boolean) => void;
  onClose: () => void;
};

const TITLE: Record<ScaleIssue["kind"], string> = {
  CYCLE: "Contradiction — a circle",
  REPEAT: "Contradiction — the repeat points the other way",
  STRENGTH: "The distances do not fit",
};
const answerIndex = (j: ScaleJudgmentView) => ANSWERS.findIndex((a) => a.choice === j.choice && a.strength === j.strength);
const heavierOf = (j: ScaleJudgmentView) => (j.choice < 0 ? j.leftProfileId : j.choice > 0 ? j.rightProfileId : null);

// Resolving a contradiction (2026-12-20): the judgments involved, each on its own seven-step bar as it was shown —
// change one and the dialog says at once whether the contradiction is gone; or keep it as intended. A changed answer
// is kept as a revision (the earlier answer stays in the history).
export function CalibrationIssueDialog({ issue, judgments, labelOf, resolved, accepted, busy, onRevise, onAccept, onClose }: CalibrationIssueDialogProps) {
  const rows = issue ? issue.judgmentIds.map((id) => judgments.get(id)).filter((j): j is ScaleJudgmentView => !!j) : [];
  const describe = () => {
    if (!issue) return "";
    const n = issue.profileIds.map(labelOf);
    if (issue.kind === "CYCLE") return `${[...n, n[0]].join(" > ")} — each was judged heavier than the next. Change the answer that does not hold, or keep the circle as intended.`;
    if (issue.kind === "REPEAT") return `You judged ${n[0]} and ${n[1]} twice, the second time the other way round. Change the one that does not hold, or keep both as they are (the repeat measures how stable the judgments are).`;
    return `${n[0]} outweighs ${n[1]}, ${n[1]} outweighs ${n[2]} — so ${n[0]} should outweigh ${n[2]} about ${ANSWERS.find((a) => a.choice === -1 && (a.strength ?? 0) + 1 === issue.expected)?.label ?? "much"}. Change one answer, or keep them as intended.`;
  };
  return (
    <Dialog open={!!issue} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-2xl" data-testid="calibration-issue-dialog">
        <DialogHeader>
          <DialogTitle>{issue ? TITLE[issue.kind] : ""}</DialogTitle>
          <DialogDescription>{describe()}</DialogDescription>
        </DialogHeader>
        <ol className="space-y-3">
          {rows.map((j, i) => {
            const current = answerIndex(j);
            const heavier = heavierOf(j);
            return (
              <li key={j.id} className="space-y-1.5" data-testid={`calibration-issue-row-${i}`}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span>
                    <span className={cn(heavier === j.leftProfileId && "font-semibold")}>{labelOf(j.leftProfileId)}</span>
                    <span className="text-muted-foreground"> vs </span>
                    <span className={cn(heavier === j.rightProfileId && "font-semibold")}>{labelOf(j.rightProfileId)}</span>
                  </span>
                  <span className="text-muted-foreground text-xs">{j.repeatOfId ? "repeat" : `round ${j.round}`}</span>
                </div>
                <div role="group" aria-label={`Answer for ${labelOf(j.leftProfileId)} vs ${labelOf(j.rightProfileId)}`} className="grid grid-cols-7 gap-1">
                  {ANSWERS.map((a, k) => (
                    <button
                      key={a.key}
                      type="button"
                      disabled={busy}
                      aria-pressed={k === current}
                      onClick={() => onRevise(j.id, k)}
                      className={cn(
                        "rounded-md border px-1 py-1.5 text-[11px] transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none disabled:opacity-50",
                        k === current ? "border-rose-400/70 bg-rose-500/20 font-semibold" : "bg-card/70 border-white/20 hover:bg-rose-500/10",
                      )}
                    >
                      {a.choice === 0 ? "=" : `${a.choice < 0 ? "←" : ""}${a.label}${a.choice > 0 ? "→" : ""}`}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
        <p
          role="status"
          className={cn("rounded-lg px-3 py-2 text-sm", resolved ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : accepted ? "bg-white/10" : "bg-amber-500/15 text-amber-800 dark:text-amber-200")}
          data-testid="calibration-issue-status"
        >
          {resolved ? "✓ Resolved — the answers agree now." : accepted ? "Kept as intended." : "Still open."}
        </p>
        <DialogFooter className="gap-2">
          {!resolved && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onAccept(!accepted)}
              className="rounded-lg border border-white/20 px-3 py-1.5 text-sm transition-colors hover:bg-white/10 disabled:opacity-50"
            >
              {accepted ? "Open again" : "Keep as intended"}
            </button>
          )}
          <button type="button" onClick={onClose} data-testid="calibration-issue-close" className="rounded-lg bg-rose-500/80 px-3 py-1.5 text-sm text-white transition-colors hover:bg-rose-500">
            Close
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
