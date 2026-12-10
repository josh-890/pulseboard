"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { intensityColor } from "@/lib/intensity";
import { DETAILS_SIZES, EXPOSURE_GRADES } from "@/lib/intensity-presentation";
import type { SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { peopleOf, stepFits, strandById, type CardState } from "./rating-card-model";
import { displaySites, setWhere } from "./rating-card-summary-model";

export type RatingCardQuickBarProps = {
  cat: SpheresCatalog;
  st: CardState;
  update: (next: CardState) => void;
  labelOf: (contributionId: string) => string;
  /** Each woman's value now and, for a saved act, as saved */
  values: { contributionId: string; value: number; saved: number | null }[];
  max: number;
};

const fmt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const chip = (on: boolean, extra?: string) =>
  cn("inline-flex min-w-7 items-center justify-center rounded border px-1.5 py-0.5 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-30 [@media(pointer:coarse)]:min-h-8",
    on ? "border-sky-400/80 bg-sky-400/25 font-semibold text-white" : "border-white/15 bg-white/5 text-white/75 hover:border-white/40", extra);
const SHORT_EXPOSURE = ["Restr", "Clear", "Emph", "Max"];
/** Where she shows herself on Display, by site names; Delta is the triangle around the perineum (anus to pelvic rim) */
const WHERE: { label: string; sites: string[] }[] = [
  { label: "Breasts", sites: ["Breasts"] }, { label: "Pussy", sites: ["Pussy"] }, { label: "Anus", sites: ["Anus"] }, { label: "Pussy+Anus", sites: ["Pussy", "Anus"] }, { label: "Delta", sites: ["Delta"] },
];

// The settings changed most, in one place on top of the card (2026-12-10): step, presentation, where she shows
// herself (her display sentences) and the abuse frame. Every click goes through the card's update — the summary
// marks it, Save keeps it.
export function RatingCardQuickBar({ cat, st, update, labelOf, values, max }: RatingCardQuickBarProps) {
  const strand = strandById(cat, st.strandId);
  if (!strand) return null;
  const people = peopleOf(st);
  const steps = strand.kind === "OPENINGS" ? [] : strand.steps.filter((x) => stepFits(strand, x, people));
  const i = steps.findIndex((x) => x.id === st.stepId);
  const step = steps[i] ?? null;
  // a step within the strand keeps everything else, as the card's own step list does
  const goStep = (id: string) => update({ ...st, stepId: id });
  const exposure = st.exposure ?? strand.matrixDefault.exposure, details = st.details ?? strand.matrixDefault.details;
  const showWhere = strand.sphere === "DISPLAY" && strand.usesContacts;
  const siteId = (name: string) => cat.contacts.sites.find((x) => x.name === name)?.id;
  const abuse = cat.strands.filter((x) => x.sphere === "ABUSE");
  const frame = abuse.flatMap((x) => x.steps.map((t) => ({ strand: x, step: t }))).find((x) => x.step.id === st.abuseStepId) ?? null;

  return (
    <section aria-label="Quick changes" className="space-y-1.5 border-b border-white/10 bg-sky-400/[0.04] px-3 py-2" data-testid="quick-bar">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
        <span className="font-semibold">{[...st.women.map(labelOf), ...st.men.map((m) => `M${m}`)].join(" + ")}</span>
        <span className="text-white/60">{strand.name}{step ? ` · ${step.code} ${step.name}` : ""}</span>
        <span className="ml-auto flex items-center gap-1.5">
          {values.map((v) => (
            <span key={v.contributionId} className="flex items-center gap-1">
              {v.saved != null && Math.abs(v.saved - v.value) > 0.01 && <span className="font-mono text-[10px] text-white/50"><span className="line-through">{fmt(v.saved)}</span> →</span>}
              <span className="rounded px-1.5 font-mono text-[13px] font-semibold text-black" style={{ background: intensityColor(v.value, max) }} title={labelOf(v.contributionId)}>{fmt(v.value)}</span>
            </span>
          ))}
        </span>
      </div>

      {steps.length > 0 && (
        <Row name="Step">
          <button type="button" aria-label="One step down" disabled={i <= 0} onClick={() => goStep(steps[i - 1]!.id)} className={chip(false, "px-1")}><ChevronLeft size={12} /></button>
          {steps.map((x) => (
            <button key={x.id} type="button" aria-pressed={x.id === st.stepId} title={`${x.code} ${x.name}${x.description ? ` — ${x.description}` : ""}`}
              onClick={() => goStep(x.id)} className={chip(x.id === st.stepId)}>{x.code}</button>
          ))}
          <button type="button" aria-label="One step up" disabled={i < 0 || i >= steps.length - 1} onClick={() => goStep(steps[i + 1]!.id)} className={chip(false, "px-1")}><ChevronRight size={12} /></button>
        </Row>
      )}

      {strand.matrix && (
        <>
          <Row name="Shown">
            {EXPOSURE_GRADES.map((g, e) => (
              <button key={g} type="button" aria-pressed={exposure === e} title={`Exposure ${g}${e === strand.matrixDefault.exposure ? " (default)" : ""}`} onClick={() => update({ ...st, exposure: e })} className={chip(exposure === e)}>{SHORT_EXPOSURE[e]}</button>
            ))}
          </Row>
          <Row name="Details">
            {DETAILS_SIZES.map((d, k) => (
              <button key={d} type="button" aria-pressed={details === k} title={`Details ${d}${k === strand.matrixDefault.details ? " (default)" : ""}`} onClick={() => update({ ...st, details: k })} className={chip(details === k)}>{d}</button>
            ))}
          </Row>
        </>
      )}

      {showWhere && st.women.map((w) => {
        const have = displaySites(cat, st, w);
        const haveNames = have.map((id) => cat.contacts.sites.find((x) => x.id === id)?.name ?? "?");
        const known = new Set(WHERE.flatMap((x) => x.sites));
        const others = haveNames.filter((n) => !known.has(n));
        return (
          <Row key={w} name={st.women.length > 1 ? `Where · ${labelOf(w)}` : "Where"}>
            {WHERE.map((x) => {
              const ids = x.sites.map(siteId).filter((id): id is string => !!id);
              if (ids.length !== x.sites.length) return null;
              const on = have.length === ids.length && ids.every((id) => have.includes(id));
              return <button key={x.label} type="button" aria-pressed={on} title={`${labelOf(w)} shows her ${x.label.toLowerCase().replace("+", " and ")} — changes her sentence`} onClick={() => update(setWhere(cat, st, w, ids))} className={chip(on)}>{x.label}</button>;
            })}
            {others.map((n) => <span key={n} className={chip(true, "cursor-default")} title="Set in her sentences">{n}</span>)}
          </Row>
        );
      })}

      <Row name="Frame">
        <button type="button" aria-pressed={!st.abuseOn} onClick={() => update({ ...st, abuseOn: false, abuseStepId: null, dehumanising: false })} className={chip(!st.abuseOn)} title="No abuse frame">—</button>
        {abuse.flatMap((x) => x.steps.map((t) => (
          <button key={t.id} type="button" aria-pressed={st.abuseOn && st.abuseStepId === t.id} title={`${x.name} · ${t.name}${t.description ? ` — ${t.description}` : ""}`}
            onClick={() => update({ ...st, abuseOn: true, abuseStepId: t.id, dehumanising: x.name === "Psychological" ? st.dehumanising : false })} className={chip(st.abuseOn && st.abuseStepId === t.id)}>{t.code}</button>
        )))}
        {frame?.strand.name === "Psychological" && (
          <button type="button" aria-pressed={st.dehumanising} onClick={() => update({ ...st, dehumanising: !st.dehumanising })} className={chip(st.dehumanising)} title="Treated as an object: +0.5">dehum.</button>
        )}
      </Row>
    </section>
  );
}

function Row({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[3.5rem_1fr] items-center gap-1.5">
      <span className="text-[10px] uppercase tracking-wider text-white/45">{name}</span>
      <div className="flex flex-wrap items-center gap-1">{children}</div>
    </div>
  );
}
