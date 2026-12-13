"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { intensityColor } from "@/lib/intensity";
import { DETAILS_SIZES, EXPOSURE_GRADES } from "@/lib/intensity-presentation";
import type { SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { peopleOf, stepFits, strandById, type CardState } from "./rating-card-model";
import { displaySites, setWhere, toggleSite } from "./rating-card-summary-model";
import { FOCUS_LABEL, framingSubject, suggestDetails, suggestFraming, type FramingTag } from "@/lib/framing";

export type RatingCardQuickBarProps = {
  cat: SpheresCatalog;
  st: CardState;
  update: (next: CardState) => void;
  labelOf: (contributionId: string) => string;
  /** Each woman's value now and, for a saved act, as saved */
  values: { contributionId: string; value: number; saved: number | null }[];
  max: number;
  /** The photo's framing tag and the Framing vocabulary (one photo); null = no hints */
  framing?: { tags: FramingTag[]; current: FramingTag | null; onSet: (t: FramingTag) => void } | null;
};

const fmt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const chip = (on: boolean, extra?: string) =>
  cn("inline-flex min-w-7 items-center justify-center rounded border px-1.5 py-0.5 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-30 [@media(pointer:coarse)]:min-h-8",
    on ? "border-sky-400/80 bg-sky-400/25 font-semibold text-white" : "border-white/15 bg-white/5 text-white/75 hover:border-white/40", extra);
const SHORT_EXPOSURE = ["Restr", "Clear", "Emph", "Max"];
/** Where she shows herself on Display — toggles, several at once (2026-12-11); Delta is the triangle around the
 * perineum (anus to pelvic rim) and excludes the sites it covers */
const WHERE = ["Breasts", "Pussy", "Anus", "Delta"];

// The settings changed most, in one place on top of the card (2026-12-10): step, presentation, where she shows
// herself (her display sentences) and the abuse frame. Every click goes through the card's update — the summary
// marks it, Save keeps it.
export function RatingCardQuickBar({ cat, st, update, labelOf, values, max, framing = null }: RatingCardQuickBarProps) {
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
  // what her sentences show decides the shot's focus and the size step (breasts +1, anus −1)
  const siteName = (id: string) => cat.contacts.sites.find((x) => x.id === id)?.name ?? "";
  const subject = framingSubject((st.contacts ?? []).filter((c) => "contributionId" in c.target).map((c) => siteName(c.siteId)));
  const hint = framing ? suggestDetails(framing.current, subject) : null;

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
              <button key={d} type="button" aria-pressed={details === k} title={`Details ${d}${k === strand.matrixDefault.details ? " (default)" : ""}`} onClick={() => update({ ...st, details: k })}
                className={chip(details === k, hint?.kind === "size" && hint.details === k && details !== k ? "border-dashed border-amber-300/70" : undefined)}>{d}</button>
            ))}
          </Row>
          {framing && <FramingHint framing={framing} hint={hint} details={details} subject={subject} onDetails={(k) => update({ ...st, details: k })} />}
        </>
      )}

      {showWhere && st.women.map((w) => {
        const have = displaySites(cat, st, w);
        const haveNames = have.map((id) => cat.contacts.sites.find((x) => x.id === id)?.name ?? "?");
        const known = new Set(WHERE);
        const others = haveNames.filter((n) => !known.has(n));
        return (
          <Row key={w} name={st.women.length > 1 ? `Where · ${labelOf(w)}` : "Where"}>
            {WHERE.map((n) => {
              const id = siteId(n);
              if (!id) return null;
              const on = have.includes(id);
              return <button key={n} type="button" aria-pressed={on} title={`${labelOf(w)} shows her ${n.toLowerCase()} — toggles; one sentence each${n === "Delta" ? " (Delta covers pussy, anus and perineum)" : ""}`}
                onClick={() => update(setWhere(cat, st, w, toggleSite(cat, have, id)))} className={chip(on)}>{n}</button>;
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

const SUBJECT_NOTE = { breasts: "breasts +1", anus: "anus −1", pelvis: "" } as const;

/** Under Details: the photo's shot and the size it suggests — or, with no framing tag, the shots that fit (2026-12-13) */
function FramingHint({ framing, hint, details, subject, onDetails }: {
  framing: NonNullable<RatingCardQuickBarProps["framing"]>;
  hint: ReturnType<typeof suggestDetails> | null;
  details: number;
  subject: ReturnType<typeof framingSubject>;
  onDetails: (k: number) => void;
}) {
  const cur = framing.current;
  if (cur && hint?.kind === "size") {
    const note = subject ? SUBJECT_NOTE[subject] : "";
    return (
      <Row name="">
        <button type="button" disabled={hint.details === details} onClick={() => onDetails(hint.details)} data-testid="framing-suggests"
          title={`The photo is tagged ${cur.name} — a subject in its focus is ${DETAILS_SIZES[hint.base]}${note ? `; ${note}` : ""}`}
          className="inline-flex items-center gap-1 rounded border border-amber-300/40 bg-amber-400/10 px-1.5 py-0.5 text-[11px] text-amber-100 transition-colors duration-150 hover:bg-amber-400/20 disabled:border-white/10 disabled:bg-transparent disabled:text-white/45">
          {cur.name} → {DETAILS_SIZES[hint.details]}{note ? ` (${note})` : ""}{hint.details === details ? " ✓" : ""}
        </button>
      </Row>
    );
  }
  if (cur && hint?.kind === "outside") {
    return <Row name=""><span className="text-[11px] text-white/45" data-testid="framing-outside">{cur.name}: the {FOCUS_LABEL[hint.focus]} in focus — her sentences&apos; place is not</span></Row>;
  }
  if (cur) return <Row name=""><span className="text-[11px] text-white/45">{cur.name} — no Details size set for this shot</span></Row>;
  const fits = suggestFraming(framing.tags, details, subject);
  return (
    <Row name="">
      <span className="text-[11px] text-white/45">no framing tag{fits.length ? " — set:" : ""}</span>
      {fits.map((t) => (
        <button key={t.id} type="button" onClick={() => framing.onSet(t)} title={t.description ?? t.name} data-testid="framing-set"
          className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[11px] text-white/75 transition-colors duration-150 hover:border-white/40">{t.name}</button>
      ))}
    </Row>
  );
}
