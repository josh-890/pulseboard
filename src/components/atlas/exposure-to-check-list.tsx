"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { toast } from "sonner";
import { TrailScope } from "@/components/shared/trail-scope";
import { DetailsSizeIcon } from "@/components/intensity/details-size-icon";
import { confirmExposureAction } from "@/lib/actions/intensity-actions";
import { DETAILS_SIZES, EXPOSURE_GRADES } from "@/lib/intensity-presentation";
import type { ExposureToCheck } from "@/lib/services/intensity-service";
import { cn, focalStyle, formatPartialDate } from "@/lib/utils";

export type ExposureToCheckListProps = {
  rows: ExposureToCheck;
};

const keyOf = (r: { contributionActId: string; mediaItemId: string }) => `${r.contributionActId}:${r.mediaItemId}`;

// The work list of carried-over Exposure grades (2026-12-04, round 4): each
// photo act whose grade came from a Pose actlet. Open the photo and set it in
// the card — that checks it — or confirm it here as it is.
export function ExposureToCheckList({ rows }: ExposureToCheckListProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState<Set<string>>(new Set());
  const left = rows.filter((r) => !done.has(keyOf(r)));

  function confirm(links: ExposureToCheck) {
    const keys = links.map(keyOf);
    setDone((prev) => new Set([...prev, ...keys]));
    startTransition(async () => {
      const r = await confirmExposureAction(links.map(({ contributionActId, mediaItemId }) => ({ contributionActId, mediaItemId })));
      if (!r.success) {
        toast.error(r.error ?? "Could not confirm");
        setDone((prev) => new Set([...prev].filter((k) => !keys.includes(k))));
        return;
      }
      router.refresh();
    });
  }

  if (left.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-white/20 p-8 text-center text-sm text-muted-foreground" data-testid="exposure-to-check-empty">
        Nothing to check — every Exposure has been looked at.
      </p>
    );
  }
  return (
    <TrailScope title="Atlas · Exposure to check">
      <ul className="divide-y divide-white/10 rounded-2xl border border-white/20 bg-card/70 backdrop-blur-md" data-testid="exposure-to-check">
        {left.map((r) => (
          <li key={keyOf(r)} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm" data-testid="exposure-row">
            <Link
              href={`/sessions/${r.sessionId}?photo=${r.mediaItemId}`}
              className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted/40 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
              aria-label={`Open the photo — ${r.person}, ${r.act}`}
            >
              {r.thumbUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.thumbUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" style={focalStyle(r.focalX, r.focalY)} />
              )}
            </Link>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <Link href={`/people/${r.personId}`} className="font-medium hover:underline">
                  {r.person}
                </Link>
                <span className="truncate text-xs text-muted-foreground">
                  {r.sessionName}
                  {r.date && ` · ${formatPartialDate(r.date, r.datePrecision)}`}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 text-xs">
                <span>{r.act}</span>
                <span className={cn("rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 text-amber-700 dark:text-amber-300")}>
                  {r.exposure !== null ? EXPOSURE_GRADES[r.exposure] : "Clear"} · carried over
                </span>
                {r.details !== null && (
                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                    <DetailsSizeIcon size={r.details} /> {DETAILS_SIZES[r.details]}
                  </span>
                )}
                {r.anchor && <span className="italic text-muted-foreground">{r.anchor}</span>}
              </div>
            </div>
            <button
              type="button"
              disabled={pending}
              onClick={() => confirm([r])}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-xs transition-colors hover:bg-white/10 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
              title="The grade is right as it is"
            >
              <Check size={12} aria-hidden="true" /> Right as is
            </button>
            <Link
              href={`/sessions/${r.sessionId}?photo=${r.mediaItemId}`}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-xs transition-colors hover:bg-white/10 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
              title="Open the photo — set Exposure in the act's card (A)"
            >
              Open photo <ArrowRight size={12} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </TrailScope>
  );
}
