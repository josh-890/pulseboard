import { cn } from "@/lib/utils";

export type DetailsSizeIconProps = {
  /** 0–6: XXS … XXL */
  size: number;
  className?: string;
};

// The Details sizes (2026-12-04, round 4) after the user's sketch: the subject's
// size relative to the whole frame. XXS–S a figure growing in the frame (the
// subject a dot on it), M–XXL the subject itself growing until it runs over the
// edge. Drawn in currentColor, the subject in the accent.
const FIGURE = [
  { x: 15, y: 13, s: 0.32 }, // XXS: small, off to a side, in a scene
  { x: 12, y: 12, s: 0.62 }, // XS: the whole body
  { x: 12, y: 15, s: 0.95 }, // S: three-quarter, cut below
];
const STAR = [3.2, 5.2, 7.4, 11]; // M, L, XL, XXL (beyond the frame)

function starPath(r: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${(12 + rr * Math.cos(a)).toFixed(2)},${(12.5 + rr * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

export function DetailsSizeIcon({ size, className }: DetailsSizeIconProps) {
  const id = `ds-clip-${size}`;
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("h-4 w-4 shrink-0", className)}>
      <defs>
        <clipPath id={id}>
          <rect x="2" y="2" width="20" height="20" rx="4" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        {size <= 2 ? (
          (() => {
            const f = FIGURE[size]!;
            return (
              <g transform={`translate(${f.x} ${f.y}) scale(${f.s})`} fill="none" stroke="currentColor" strokeWidth={1.6 / f.s}>
                <circle cx="0" cy="-8" r="2.6" />
                <path d="M-4 -4.5 H4 L3 4 H1.2 V11 H-1.2 V4 H-3 Z" />
                <path d="M-4 -4.5 L-6 4 M4 -4.5 L6 4" />
                <circle cx="0" cy="2" r="1.5" fill="var(--color-amber-400, #fbbf24)" stroke="none" />
              </g>
            );
          })()
        ) : (
          <>
            {size <= 4 && <path d="M5 22 L7 10 M19 22 L17 10" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.6" />}
            <path d={starPath(STAR[size - 3]!)} fill="var(--color-amber-400, #fbbf24)" />
            {/* XXL: a red circle in the star's centre (the user, 2026-12-16) */}
            {size === 6 && <circle cx="12" cy="12.5" r="2.6" fill="var(--color-red-500, #ef4444)" />}
          </>
        )}
      </g>
      <rect x="2" y="2" width="20" height="20" rx="4" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}
