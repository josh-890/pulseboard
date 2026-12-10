"use client";

import { cn } from "@/lib/utils";
import type { SummaryRow, SummaryZone } from "./rating-card-summary-model";

export type RatingCardSummaryProps = {
  rows: SummaryRow[];
  /** Keys of the rows that differ from the saved act */
  changed: Set<string>;
  /** Signs on the photo per woman, already as text */
  signs: { label: string; text: string }[];
  /** The preset the act comes from, and the lines that differ from it (2026-12-10) */
  preset?: { name: string; description: string | null; changed: string[] } | null;
  /** A strand that reads sentences, the act has none — with a sentence to add when one follows from its options */
  missingSentence?: { suggest: { label: string; apply: () => void } | null } | null;
  onJump: (zone: SummaryZone | "signs") => void;
};

// The whole rating at a glance (2026-12-10): every setting that is chosen, one line each; a line jumps to the zone of
// the card where it is changed. Lines changed since the act was saved carry an amber mark.
export function RatingCardSummary({ rows, changed, signs, preset, missingSentence, onJump }: RatingCardSummaryProps) {
  return (
    <section aria-label="This rating — every setting" className="space-y-0.5 border-b border-white/10 bg-white/[0.03] px-3 py-2" data-testid="rating-summary">
      <h3 className="text-[10px] font-medium uppercase tracking-wider text-white/45">This rating</h3>
      <dl className="grid grid-cols-[5.5rem_1fr] gap-x-2 text-[12px]">
        {preset && (
          <>
            <dt className="truncate pt-0.5 text-[11px] text-white/50">Preset</dt>
            <dd className="min-w-0 px-1 py-0.5 leading-snug" title={preset.description ?? undefined} data-testid="summary-preset">
              <span className="font-semibold">{preset.name}</span>
              {preset.changed.length
                ? <span className="text-violet-200"> — changed: {preset.changed.join(", ")}</span>
                : <span className="text-white/50"> — as the preset</span>}
            </dd>
          </>
        )}
        {rows.map((r) => (
          <SummaryLine key={r.key} label={r.label} text={r.text} changed={changed.has(r.key)} onClick={() => onJump(r.zone)} />
        ))}
        {missingSentence && (
          <>
            <dt className="truncate pt-0.5 text-[11px] text-amber-300">Sentence</dt>
            <dd className="min-w-0 space-y-1 px-1 py-0.5 text-[12px] leading-snug text-amber-100" data-testid="summary-no-sentence">
              <span className="block">None — who does what where is missing.</span>
              {missingSentence.suggest
                ? <button type="button" onClick={missingSentence.suggest.apply} className="rounded-md border border-amber-300/60 px-2 py-0.5 hover:bg-amber-400/20">Add: {missingSentence.suggest.label}</button>
                : <button type="button" onClick={() => onJump("modifiers")} className="rounded-md border border-amber-300/60 px-2 py-0.5 hover:bg-amber-400/20">Add a sentence</button>}
            </dd>
          </>
        )}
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
