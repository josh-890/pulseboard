import { cn } from "@/lib/utils";

export type TemplateTextCoverProps = {
  strand: string | null;
  lines: string[];
  /** big: the comparison's stand-in for a photo */
  big?: boolean;
  className?: string;
};

// A template without a photo (2026-12-16, Notion's text preview): its strand and its definition as lines, so the cards
// of the many templates without a photo still tell themselves apart.
export function TemplateTextCover({ strand, lines, big, className }: TemplateTextCoverProps) {
  const shown = lines.filter((l) => l.includes("→")).length ? lines.filter((l) => l.includes("→")) : lines;
  return (
    <div className={cn("flex h-full w-full flex-col gap-1 overflow-hidden bg-gradient-to-br from-primary/10 via-muted/60 to-muted/30 p-3", className)} data-testid="template-text-cover">
      <span className={cn("font-semibold uppercase tracking-wide text-muted-foreground", big ? "text-xs" : "text-[10px]")}>{strand ?? "—"}</span>
      {shown.length ? (
        <ul className={cn("flex flex-1 flex-col justify-center space-y-1.5 font-mono leading-snug text-foreground", big ? "text-sm" : "text-xs")}>
          {shown.slice(0, big ? 12 : 4).map((l, i) => <li key={i} className={cn(!big && "line-clamp-2")}>{l}</li>)}
          {!big && shown.length > 4 && <li className="text-muted-foreground">+{shown.length - 4}</li>}
        </ul>
      ) : (
        <span className="text-xs italic text-muted-foreground">empty</span>
      )}
    </div>
  );
}
