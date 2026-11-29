import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { TrailScope } from "@/components/shared/trail-scope";
import { formatPartialDate } from "@/lib/utils";

export type SignsToPlaceListProps = {
  rows: {
    contributionId: string;
    person: string;
    personId: string;
    sessionId: string;
    sessionName: string;
    date: Date | null;
    datePrecision: string;
    extra: string;
    sign: string;
  }[];
};

// The work list of retired extras still set on sessions (2026-11-30): one row
// per person and session — open the session to mark the sign on its photos.
export function SignsToPlaceList({ rows }: SignsToPlaceListProps) {
  if (rows.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-white/20 p-8 text-center text-sm text-muted-foreground">
        Nothing to place — every retired extra is told photo by photo now.
      </p>
    );
  }
  return (
    <TrailScope title="Atlas · Signs to place">
      <ul className="divide-y divide-white/10 rounded-2xl border border-white/20 bg-card/70 backdrop-blur-md" data-testid="signs-to-place">
        {rows.map((r) => (
          <li key={`${r.contributionId}:${r.extra}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
            <Link href={`/people/${r.personId}`} className="font-medium hover:underline">
              {r.person}
            </Link>
            <span className="min-w-0 flex-1 truncate text-muted-foreground">
              {r.sessionName}
              {r.date && ` · ${formatPartialDate(r.date, r.datePrecision)}`}
            </span>
            <span className="text-xs">
              <span className="text-muted-foreground">{r.extra}</span> → <span className="font-medium text-amber-600 dark:text-amber-400">{r.sign}</span>
            </span>
            <Link
              href={`/sessions/${r.sessionId}`}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-xs transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              Place on photos <ArrowRight size={12} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </TrailScope>
  );
}
