"use client";

import { cn } from "@/lib/utils";
import type { SummaryRow, SummaryZone } from "./rating-card-summary-model";

export type RatingCardSummaryProps = {
  rows: SummaryRow[];
  /** Keys of the rows that differ from the saved act */
  changed: Set<string>;
  /** Signs on the photo per woman, already as text */
  signs: { label: string; text: string }[];
  onJump: (zone: SummaryZone | "signs") => void;
};

// The whole rating at a glance (2026-12-10): every setting that is chosen, one line each; a line jumps to the zone of
// the card where it is changed. Lines changed since the act was saved carry an amber mark.
export function RatingCardSummary({ rows, changed, signs, onJump }: RatingCardSummaryProps) {
  return (
    <section aria-label="This rating — every setting" className="space-y-0.5 border-b border-white/10 bg-white/[0.03] px-3 py-2" data-testid="rating-summary">
      <h3 className="text-[10px] font-medium uppercase tracking-wider text-white/45">This rating</h3>
      <dl className="grid grid-cols-[5.5rem_1fr] gap-x-2 text-[12px]">
        {rows.map((r) => (
          <SummaryLine key={r.key} label={r.label} text={r.text} changed={changed.has(r.key)} onClick={() => onJump(r.zone)} />
        ))}
        {signs.map((s) => (
          <SummaryLine key={`sign-${s.label}`} label={`Signs · ${s.label}`} text={s.text} changed={false} onClick={() => onJump("signs")} />
        ))}
      </dl>
    </section>
  );
}

function SummaryLine({ label, text, changed, onClick }: { label: string; text: string; changed: boolean; onClick: () => void }) {
  return (
    <>
      <dt className="truncate pt-0.5 text-[11px] text-white/50">{label}</dt>
      <dd className="min-w-0">
        <button type="button" onClick={onClick} title="Change it in the card"
          className={cn("w-full rounded px-1 py-0.5 text-left leading-snug transition-colors duration-150 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
            changed ? "bg-amber-400/15 text-amber-100" : "text-white/90")}>
          {changed && <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-amber-400 align-middle" aria-label="changed" />}
          {text}
        </button>
      </dd>
    </>
  );
}
