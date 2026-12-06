export type RatingCardLineProps = {
  name: string;
  children: React.ReactNode;
};

/** One fixed line of the rating card: its name on the left, the choices wrapping on the right */
export function RatingCardLine({ name, children }: RatingCardLineProps) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] items-start gap-2">
      <span className="pt-1 text-[11px] text-white/50">{name}</span>
      <div className="flex flex-wrap gap-1">{children}</div>
    </div>
  );
}
