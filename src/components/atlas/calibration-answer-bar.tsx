import { ANSWERS } from "@/lib/scale-calibration";
import { cn } from "@/lib/utils";

export type CalibrationAnswerBarProps = {
  disabled: boolean;
  /** the recommendation from the priors (an index into ANSWERS), marked ▼ above its answer */
  recommended?: number | null;
  onAnswer: (index: number) => void;
};

// The seven answers (2026-12-20): how much heavier the left or the right weighs for a model, or equal. Keys 1–7.
// The recommendation from the literature-based priors is a small ▼ above its answer.
export function CalibrationAnswerBar({ disabled, recommended = null, onAnswer }: CalibrationAnswerBarProps) {
  return (
    <div className="space-y-1.5">
      <div className="text-muted-foreground flex justify-between px-1 text-xs">
        <span>← left weighs heavier</span>
        <span>right weighs heavier →</span>
      </div>
      <div className="grid grid-cols-7 gap-1.5" aria-hidden="true">
        {ANSWERS.map((a, i) => (
          <span key={a.key} className="flex h-3 justify-center text-[11px] leading-none text-rose-500" data-testid={i === recommended ? "calibration-recommended" : undefined}>
            {i === recommended ? "▼" : ""}
          </span>
        ))}
      </div>
      <div role="group" aria-label="Which weighs heavier for a model" className="grid grid-cols-7 gap-1.5">
        {ANSWERS.map((a, i) => (
          <button
            key={a.key}
            type="button"
            disabled={disabled}
            onClick={() => onAnswer(i)}
            aria-label={`${a.choice === 0 ? "Equal (key 4)" : `${a.choice < 0 ? "Left" : "Right"} ${a.label} heavier (key ${a.key})`}${i === recommended ? " — recommended" : ""}`}
            data-testid={`calibration-answer-${a.key}`}
            className={cn(
              "flex flex-col items-center gap-0.5 rounded-lg border px-1 py-2 text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
              a.choice === 0 ? "bg-card/70 border-white/30 shadow-sm hover:bg-white/30" : "bg-card/70 border-white/20 shadow-sm hover:border-rose-400/50 hover:bg-rose-500/15 active:bg-rose-500/25",
              a.strength === 2 && "font-semibold",
              i === recommended && "ring-1 ring-rose-400/60",
            )}
          >
            <span className="font-mono text-[10px] opacity-60">{a.key}</span>
            <span>{a.choice === 0 ? "=" : a.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
