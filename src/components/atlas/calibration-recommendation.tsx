import { ANSWERS } from "@/lib/scale-calibration";
import type { CalibrationProfile } from "@/lib/services/scale-calibration-service";

export type CalibrationRecommendationProps = {
  left: CalibrationProfile;
  right: CalibrationProfile;
  /** index into ANSWERS */
  recommended: number;
};

// Why the ▼ stands where it stands (2026-12-20): what the literature says about each side, one reason per line, and
// the answer that follows from the two priors. The priors' numbers are not shown.
export function CalibrationRecommendation({ left, right, recommended }: CalibrationRecommendationProps) {
  const a = ANSWERS[recommended]!;
  const verdict = a.choice === 0 ? "about equal" : `${a.choice < 0 ? left.label : right.label} weighs ${a.label} heavier`;
  const side = (p: CalibrationProfile) => (
    <div className="min-w-0">
      <div className="text-xs font-medium">{p.label}</div>
      <ul className="text-muted-foreground mt-0.5 space-y-0.5 text-xs">
        {(p.priorRationale ?? "—").split("\n").map((line) => <li key={line}>{line}</li>)}
      </ul>
    </div>
  );
  return (
    <section aria-label="Recommendation" data-testid="calibration-rationale" className="space-y-2 rounded-xl border border-rose-400/20 bg-rose-500/5 px-3 py-2">
      <p className="text-sm"><span className="text-rose-500" aria-hidden="true">▼ </span><span className="font-medium">Recommendation:</span> {verdict} — from the literature.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {side(left)}
        {side(right)}
      </div>
    </section>
  );
}
