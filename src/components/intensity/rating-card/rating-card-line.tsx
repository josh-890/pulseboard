export type RatingCardLineProps = {
  name: string;
  /** What the line means — on hover of its name (an extra's hint, 2026-12-10) */
  hint?: string | null;
  children: React.ReactNode;
};

/** One fixed line of the rating card: its name on the left, the choices wrapping on the right */
export function RatingCardLine({ name, hint, children }: RatingCardLineProps) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] items-start gap-2">
      <span className={hint ? "cursor-help pt-1 text-[11px] text-white/50 underline decoration-dotted underline-offset-2" : "pt-1 text-[11px] text-white/50"} title={hint ?? undefined}>{name}</span>
      <div className="flex flex-wrap gap-1">{children}</div>
    </div>
  );
}
