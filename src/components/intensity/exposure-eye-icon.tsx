import { cn } from "@/lib/utils";

export type ExposureEyeIconProps = {
  /** 0–3: Restrained, Clear (default), Emphasised, Maximal */
  grade: number;
  className?: string;
};

// The Exposure grades as an eye that opens (ADR-0036 round 6, chosen by the user 2026-12-06): Restrained half
// open, Clear normally open, Emphasised wide, Maximal wide with rays. Same frame as the Details icons; the pupil and
// the rays in the accent amber, the rest in currentColor.
const OPEN = [2.6, 4.4, 5.6, 5.6];
const PUPIL = [1.6, 2.4, 3, 3];
const RAYS: [number, number, number, number][] = [[12, 3.6, 12, 5.2], [12, 18.8, 12, 20.4], [6.2, 5.4, 7.2, 6.6], [17.8, 5.4, 16.8, 6.6], [6.2, 18.6, 7.2, 17.4], [17.8, 18.6, 16.8, 17.4]];

export function ExposureEyeIcon({ grade, className }: ExposureEyeIconProps) {
  const g = Math.max(0, Math.min(3, grade));
  const h = OPEN[g]! * 1.25;
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("h-4 w-4 shrink-0", className)}>
      <rect x="2" y="2" width="20" height="20" rx="4" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d={`M5 12Q12 ${12 - h} 19 12Q12 ${12 + h} 5 12Z`} fill="none" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="12" cy="12" r={PUPIL[g]} fill="var(--color-amber-400, #fbbf24)" />
      {g === 3 && RAYS.map(([a, b, c, d], i) => <path key={i} d={`M${a} ${b}L${c} ${d}`} stroke="var(--color-amber-400, #fbbf24)" strokeWidth="1.3" strokeLinecap="round" />)}
    </svg>
  );
}
