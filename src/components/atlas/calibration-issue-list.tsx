"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { issueSummary, type ScaleIssue } from "@/lib/scale-issues";
import { cn } from "@/lib/utils";

export type CalibrationIssueListProps = {
  open: boolean;
  issues: ScaleIssue[];
  accepted: Set<string>;
  labelOf: (profileId: string) => string;
  onPick: (issue: ScaleIssue) => void;
  onClose: () => void;
};

const KIND: Record<ScaleIssue["kind"], string> = { CYCLE: "Circle", REPEAT: "Repeat", STRENGTH: "Distances" };
// Every contradiction in the judgments (2026-12-20): the open ones first, then those kept as intended; a click opens
// the resolve dialog.
export function CalibrationIssueList({ open, issues, accepted, labelOf, onPick, onClose }: CalibrationIssueListProps) {
  const isAccepted = (i: ScaleIssue) => accepted.has(`${i.kind}:${i.key}`);
  const sorted = [...issues].sort((a, b) => Number(isAccepted(a)) - Number(isAccepted(b)));
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-2xl" data-testid="calibration-issue-list">
        <DialogHeader>
          <DialogTitle>Contradictions</DialogTitle>
          <DialogDescription>Answers that do not agree with each other. Open one to change an answer or keep it as intended.</DialogDescription>
        </DialogHeader>
        {sorted.length === 0 ? (
          <p className="text-muted-foreground py-4 text-center text-sm">No contradictions — your answers agree.</p>
        ) : (
          <ul className="max-h-[60vh] space-y-1.5 overflow-y-auto">
            {sorted.map((i) => (
              <li key={`${i.kind}:${i.key}`}>
                <button
                  type="button"
                  onClick={() => onPick(i)}
                  className={cn("flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors hover:bg-white/10", isAccepted(i) ? "border-white/10 opacity-60" : "border-white/20")}
                >
                  <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", i.kind === "STRENGTH" ? "bg-amber-500/20" : "bg-red-500/20")}>{KIND[i.kind]}</span>
                  <span className="min-w-0 flex-1 truncate">{issueSummary(i, labelOf)}</span>
                  {isAccepted(i) && <span className="text-muted-foreground text-xs">intended</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
