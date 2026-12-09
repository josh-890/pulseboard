"use client";

import { CheckCircle2, ChevronRight, Pencil, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { intensityColor } from "@/lib/intensity";
import type { SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import type { PhotoActRow } from "@/lib/services/photo-act-service";
import { describeAct, describeContact, fromRow } from "./rating-card-model";

export type RatingCardRatedProps = {
  cat: SpheresCatalog;
  acts: PhotoActRow[];
  max: number;
  labelOf: (contributionId: string) => string;
  /** The act open in the card below, if any */
  editingId: string | null;
  /** The card is open for a new act */
  adding: boolean;
  onEdit: (act: PhotoActRow) => void;
  onAdd: () => void;
  onNext?: () => void;
};

const fmt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };

// What is already rated on this photo (2026-12-09): first thing in the panel, one row per act — who, the act, its
// sentences and her value. A row opens the act in the card to change or delete it; "+ Another act" starts a new one.
export function RatingCardRated({ cat, acts, max, labelOf, editingId, adding, onEdit, onAdd, onNext }: RatingCardRatedProps) {
  return (
    <section aria-label="Rated on this photo" className="space-y-2 border-b border-white/10 px-3 py-2.5" data-testid="rated-acts">
      <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
        <CheckCircle2 size={13} aria-hidden="true" /> Rated · {acts.length} {acts.length === 1 ? "act" : "acts"}
      </h3>
      <ul className="space-y-1.5">
        {acts.map((a) => {
          const s = fromRow(a);
          const on = editingId === a.id;
          const men = s.men.length ? ` + ${s.men.map((m) => `M${m}`).join(" ")}` : "";
          return (
            <li key={a.id}>
              <button type="button" onClick={() => onEdit(a)} aria-pressed={on} data-testid="rated-act"
                title={on ? "Open in the card below" : "Change or delete this act"}
                className={cn("group flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
                  on ? "border-sky-400 bg-sky-400/10" : "border-white/15 bg-white/[0.06] hover:border-white/40 hover:bg-white/10")}>
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="block text-[13px] font-semibold leading-tight">{s.women.map(labelOf).join(" + ")}{men}</span>
                  <span className="block text-[12px] leading-tight text-white/80">{describeAct(cat, s)}</span>
                  {(s.contacts ?? []).map((c, i) => (
                    <span key={i} className="block truncate text-[11px] leading-tight text-white/55">{describeContact(cat, c, labelOf)}</span>
                  ))}
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {a.participants.map((p) => (
                    <span key={p.contributionId} className="flex items-center gap-1" title={`${labelOf(p.contributionId)}: ${p.value == null ? "not computed yet" : fmt(p.value)}`}>
                      {a.participants.length > 1 && <span className="text-[10px] text-white/50">{labelOf(p.contributionId)}</span>}
                      <span className="min-w-[2.5rem] rounded px-1.5 text-center font-mono text-[14px] font-semibold text-black"
                        style={{ background: p.value == null ? "rgb(160,160,160)" : intensityColor(p.value, max) }}>
                        {p.value == null ? "–" : fmt(p.value)}
                      </span>
                    </span>
                  ))}
                  <span className="flex items-center gap-0.5 text-[10px] text-white/45 group-hover:text-white/80">
                    {on ? <>editing <ChevronRight size={11} className="rotate-90" aria-hidden="true" /></> : <><Pencil size={10} aria-hidden="true" /> change</>}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center gap-1.5">
        <button type="button" onClick={onAdd} aria-pressed={adding} data-testid="rated-add"
          className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[12px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 [@media(pointer:coarse)]:py-2",
            adding ? "border-sky-400 bg-sky-400/10" : "border-white/20 hover:bg-white/10")}>
          <Plus size={13} aria-hidden="true" /> Another act
        </button>
        {onNext && (
          <button type="button" onClick={onNext} title="The next photo" className="ml-auto inline-flex items-center gap-0.5 rounded-md px-2 py-1 text-[12px] text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 [@media(pointer:coarse)]:py-2">
            Next <ChevronRight size={13} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
