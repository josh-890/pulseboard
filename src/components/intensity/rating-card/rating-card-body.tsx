"use client";

import { useState } from "react";
import { SearchSyntaxChips, SearchSyntaxHelp } from "@/components/shared/search-syntax-hint";
import { ACT_SEARCH_FIELDS } from "@/lib/search-fields";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { DetailsSizeIcon } from "@/components/intensity/details-size-icon";
import { ExposureEyeIcon } from "@/components/intensity/exposure-eye-icon";
import { intensityColor } from "@/lib/intensity";
import { EXPOSURE_GRADES, DETAILS_SIZES, DETAILS_HINTS } from "@/lib/intensity-presentation";
import type { Opening, PhotoActRoleName, Sphere } from "@/lib/intensity-spheres";
import type { SpheresCatalog, SpheresModifier, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import {
  applyPreset, peopleOf, presetFits, previewValues, rolesFor, searchActs, sideOf, sphereName,
  stateKey, stepFits, strandById, strandFits, strandsOf, toStrand, type CardState,
} from "./rating-card-model";
import { modifierApplies } from "@/lib/modifier-conditions";
import { ContactBuilder } from "./contact-builder";
import { RatingCardLine as Line } from "./rating-card-line";
import { ObjectPicker } from "./object-picker";

export type RatingCardBodyProps = {
  cat: SpheresCatalog;
  st: CardState;
  update: (next: CardState) => void;
  /** A woman's short name by her contribution id (or a sample person's id) */
  labelOf: (contributionId: string) => string;
  max: number;
  cap: number;
  /** The state is a suggestion: the chosen step is dashed */
  isSuggestion?: boolean;
};

const ROLE_LABEL: Record<PhotoActRoleName, string> = { SELF: "herself", RECEIVES: "receives", GIVES: "gives", BOTH: "both" };
const SPHERES: { id: Sphere; hint: string }[] = [
  { id: "DISPLAY", hint: "She shows herself: from dressed to gaping" },
  { id: "USE", hint: "She uses her body or lets it be used: openings, on the body, body function" },
  { id: "SEXUAL", hint: "Lust or sexual interaction is the theme: stimulation, oral, penetration, finish" },
];
const ORAL_COMBOS: { name: string; side: PhotoActRoleName; target: "Genital" | "Anus"; hint: string }[] = [
  { name: "Blowjob", side: "GIVES", target: "Genital", hint: "She gives, on his penis" },
  { name: "Cunnilingus", side: "RECEIVES", target: "Genital", hint: "He gives, she receives" },
  { name: "Rimming · she gives", side: "GIVES", target: "Anus", hint: "She on his anus" },
  { name: "Rimming · she receives", side: "RECEIVES", target: "Anus", hint: "He on her anus" },
  { name: "69", side: "BOTH", target: "Genital", hint: "Both at once; the higher side counts" },
];
/** Modifiers the sentences take over on a strand that reads contacts (2026-12-09) — retired in slice 5 */
const REPLACED_BY_CONTACTS = new Set(["Region", "Means", "Throat", "Depth", "2nd opening", "Several objects", "Condom", "Rough", "In turn", "Expelling", "Target", "Deep", "From"]);
const fmt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const sgn = (v: number) => (v > 0 ? `+${fmt(v)}` : v < 0 ? `−${fmt(-v)}` : "±0");
const readLocal = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const writeLocal = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };

const chip = (on: boolean, extra?: string) =>
  cn(
    "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[12px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-40 [@media(pointer:coarse)]:min-h-9 [@media(pointer:coarse)]:px-3",
    on ? "border-sky-400/80 bg-sky-400/20 text-white" : "border-white/15 bg-white/5 text-white/80 hover:border-white/40",
    extra,
  );
const zone = "space-y-2 border-b border-white/10 px-3 py-2.5";
const label = "text-[10px] font-medium uppercase tracking-wider text-white/45";

// The rating card's editing zones (ADR-0036 round 6, S3; split out in S4c so the preset recorder uses the same card):
// search, sphere and base, Steps | Presets, the modifiers, per woman and the abuse frame. Who takes part, the signs,
// the value and saving stay with the caller.
export function RatingCardBody({ cat, st, update, labelOf, max, cap, isSuggestion = false }: RatingCardBodyProps) {
  const [stepTab, setStepTab] = useState<"steps" | "presets">(() => (readLocal("rating-card-step-tab", "steps") === "presets" ? "presets" : "steps"));
  const [rising, setRising] = useState(() => readLocal("rating-card-order", "rising") !== "falling");
  const [query, setQuery] = useState("");
  const people = peopleOf(st);
  const strand = strandById(cat, st.strandId)!;
  const step = strand.steps.find((x) => x.id === st.stepId) ?? null;
  const sphere = strand.sphere;
  const presets = cat.presets.filter((pr) => pr.strandId === strand.id && presetFits(pr, people) && strandFits(strand, people));
  const hits = searchActs(cat, st, query);
  const applicable = (m: SpheresModifier) =>
    modifierApplies(m, {
      stepId: step?.id ?? null, chosen: new Set(st.options), men: st.men.length,
      filled: strand.usesContacts
        ? new Set((st.contacts ?? []).flatMap((c) => { const x = cat.contacts.sites.find((y) => y.id === c.siteId); return x?.opening && cat.contacts.actions.find((a) => a.id === c.actionId)?.fills ? [x.opening] : []; }))
        : new Set(st.fills.map((f) => f.opening)),
      sites: new Set((st.contacts ?? []).filter((c) => "contributionId" in c.target).map((c) => c.siteId)),
    })
    && (!m.giverOnly || st.women.some((c) => ["GIVES", "BOTH"].includes(sideOf(cat, st, c))));
  const setOption = (m: SpheresModifier, optId: string | null) => {
    const others = st.options.filter((o) => !m.options.some((x) => x.id === o));
    const cur = st.options.filter((o) => m.options.some((x) => x.id === o));
    if (m.kind === "MULTI") update({ ...st, options: optId == null ? others : cur.includes(optId) ? [...others, ...cur.filter((o) => o !== optId)] : [...others, ...cur, optId] });
    else update({ ...st, options: optId == null || (cur.includes(optId) && !m.required) ? others : [...others, optId] });
  };
  const oralCombo = strand.name === "Oral" && people.women === 1 && people.men > 0;
  const showSides = strand.kind === "STEPS" && !oralCombo && people.women + people.men >= 2 && !(step?.needsOthers && !step.valueSelf && strand.name === "Stimulation" && step.code === "St2");
  const perWomanPlace = strand.kind === "PLACES" && people.women >= 2;
  const abuseStrands = cat.strands.filter((s) => s.sphere === "ABUSE");

  return (
    <>
      {/* search + spheres + bases */}
      <div className={zone} data-zone="base">
        <div className="relative">
          <Search size={13} className="absolute left-2 top-2 text-white/40" aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search an act — blowjob, spitroast, gap*…" aria-label="Search an act"
            className="w-full rounded-md border border-white/15 bg-black/40 py-1.5 pl-7 pr-8 text-[12px] placeholder:text-white/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60" />
          <SearchSyntaxHelp fields={ACT_SEARCH_FIELDS} dark className="absolute right-1 top-1" />
          <SearchSyntaxChips query={query} fields={ACT_SEARCH_FIELDS} dark className="mt-1" />
          {hits.length > 0 && (
            <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-md border border-white/20 bg-zinc-900 p-1 shadow-xl">
              {hits.map((h, i) => (
                <button key={i} type="button" disabled={!h.ok} onClick={() => { update(h.apply(st)); setQuery(""); }}
                  className="grid w-full grid-cols-[1fr_auto] gap-x-2 rounded px-2 py-1 text-left text-[12px] hover:bg-white/10 disabled:cursor-not-allowed disabled:text-white/40">
                  <span>{h.label}</span><span className="font-mono text-[10px] text-white/40">{sphereName(h.sphere as Sphere)}</span>
                  <span className="col-span-2 text-[10px] text-white/45">{h.ok ? h.sub : h.why}</span>
                  {h.ok && h.description && <span className="col-span-2 text-[10px] leading-snug text-white/65">{h.description}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-1" role="tablist">
          {SPHERES.map((s) => (
            <button key={s.id} type="button" role="tab" aria-selected={sphere === s.id} title={`${sphereName(s.id)} — ${s.hint}`}
              onClick={() => { if (sphere !== s.id) { const first = strandsOf(cat, s.id).find((x) => strandFits(x, people)); if (first) update(toStrand(cat, st, first.id)); } }}
              className={cn("rounded-md border px-2 py-1 text-[12px] font-semibold [@media(pointer:coarse)]:py-2", sphere === s.id ? "border-white/60 bg-white text-black" : "border-white/15 bg-white/5 text-white/70 hover:border-white/40")}>
              {sphereName(s.id)}
            </button>
          ))}
          <button type="button" aria-pressed={st.abuseOn} onClick={() => update({ ...st, abuseOn: !st.abuseOn, abuseStepId: st.abuseOn ? null : st.abuseStepId, dehumanising: st.abuseOn ? false : st.dehumanising })}
            title="Abuse frame — done to her. On top of the base; the treatment sets the value, the highest counts"
            className={cn("rounded-md border px-2 py-1 text-[12px] font-semibold", st.abuseOn ? "border-violet-400 bg-violet-500/30" : "border-dashed border-violet-400/60 text-violet-300")}>+ Abuse</button>
        </div>
        <div className="flex flex-wrap gap-1">
          {strandsOf(cat, sphere).filter((x) => strandFits(x, people)).map((x) => (
            <button key={x.id} type="button" aria-pressed={x.id === strand.id} title={`${x.name} — ${x.hint ?? ""}`} onClick={() => x.id !== strand.id && update(toStrand(cat, st, x.id))} className={chip(x.id === strand.id)}>{x.name}</button>
          ))}
        </div>
      </div>

      {/* Steps | Presets */}
      <div className={zone} data-zone="steps">
        <div className="flex items-center gap-1">
          {(["steps", "presets"] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={stepTab === t} onClick={() => { setStepTab(t); writeLocal("rating-card-step-tab", t); }}
              className={cn("rounded px-2 py-0.5 text-[12px] font-semibold", stepTab === t ? "bg-white/15 text-white" : "text-white/50 hover:text-white")}>{t === "steps" ? "Steps" : "Presets"}</button>
          ))}
          {stepTab === "steps" && (
            <button type="button" onClick={() => { setRising(!rising); writeLocal("rating-card-order", rising ? "falling" : "rising"); }} title="Rising from top to bottom, or the other way round" className="ml-auto rounded border border-white/15 px-1.5 font-mono text-[10px] text-white/50">{rising ? "↓ rising" : "↑ rising"}</button>
          )}
        </div>
        {stepTab === "steps" ? (
          strand.kind === "OPENINGS" ? <p className="text-[11px] text-white/50">{strand.usesContacts ? "No steps: the sentences below decide." : "No steps: the openings below decide."}</p>
          : perWomanPlace ? <p className="text-[11px] text-white/50">The place is chosen per woman below.</p>
          : (
            <div className="grid gap-0.5">
              {(rising ? strand.steps : [...strand.steps].reverse()).filter((x) => stepFits(strand, x, people)).map((x) => {
                const r = rolesFor(strand, x, people)[0];
                const v = (r === "GIVES" ? x.valueGives : r === "RECEIVES" || r === "BOTH" ? x.valueReceives : x.valueSelf) ?? x.valueSelf ?? 0;
                return (
                  <button key={x.id} type="button" onClick={() => update({ ...st, stepId: x.id })}
                    title={`${x.code} ${x.name} — self ${x.valueSelf ?? "—"} · receives ${x.valueReceives ?? "—"} · gives ${x.valueGives ?? "—"}${x.manBonus ? ` · man +${x.manBonus}` : ""}${x.description ? ` · ${x.description}` : ""}${x.boundary ? ` · boundary ${x.boundary.title}` : ""}`}
                    className={cn("grid grid-cols-[2.4rem_1fr_auto] items-center gap-2 rounded-md border px-2 py-1 text-left [@media(pointer:coarse)]:py-2",
                      x.id === st.stepId ? cn("border-sky-400 bg-white/10", isSuggestion && "border-dashed") : "border-transparent text-white/60 hover:bg-white/5")}>
                    <span className="rounded text-center font-mono text-[11px] text-black" style={{ background: intensityColor(v, max) }}>{fmt(v)}</span>
                    <span className="min-w-0 text-[12px]"><span className="font-semibold">{x.name}</span>{x.description && <span className="block truncate text-[10px] text-white/45">{x.description}</span>}</span>
                    {x.boundary ? <span className="font-mono text-[9px] text-red-300">{x.boundary.title}</span> : <span />}
                  </button>
                );
              })}
            </div>
          )
        ) : (
          <div className="flex flex-wrap gap-1">
            {presets.length ? presets.map((pr) => {
              const t = applyPreset(cat, st, pr);
              const v = previewValues(cat, t, { cap: cap, extrasOf: () => 0, signsOf: () => 0, relationOf: () => 0 })[0]?.value ?? 0;
              // what the preset leaves to the card counts as matching
                    const active = stateKey(t) === stateKey({
                      ...st,
                      ...(pr.payload.exposure === undefined && { exposure: t.exposure }),
                      ...(pr.payload.details === undefined && { details: t.details }),
                      ...(pr.payload.abuse === undefined && { abuseOn: t.abuseOn, abuseStepId: t.abuseStepId, dehumanising: t.dehumanising }),
                      ...(pr.payload.object === undefined && { objectId: t.objectId }),
                    });
              return (
                <button key={pr.id} type="button" aria-pressed={active} onClick={() => update(t)} title={`${pr.name}${pr.description ? ` — ${pr.description}` : ""}\n(sets the combination; adjust it below)`} className={chip(active)}>
                  {pr.name}<span className="rounded px-1 font-mono text-[10px] text-black" style={{ background: intensityColor(v, max) }}>{fmt(v)}</span>
                </button>
              );
            }) : <p className="text-[11px] text-white/50">No presets for {strand.name} with the people chosen — the search finds the others.</p>}
          </div>
        )}
      </div>

      {/* modifiers */}
      <div className={zone} data-zone="modifiers">
        <span className={label}>Modifiers</span>
        {strand.usesContacts && <ContactBuilder cat={cat} st={st} update={update} labelOf={labelOf} strandName={strand.name} />}
        {oralCombo && !strand.usesContacts && (
          <Line name="Act">
            {ORAL_COMBOS.map((cb) => {
              const tgt = strand.modifiers.find((m) => m.name === "Target")!;
              const tgtOpt = tgt.options.find((o) => o.name === cb.target)!;
              const activeC = sideOf(cat, st, st.women[0]!) === cb.side && st.options.includes(tgtOpt.id);
              return <button key={cb.name} type="button" aria-pressed={activeC} title={cb.hint} className={chip(activeC)}
                onClick={() => update({ ...st, sides: { [st.women[0]!]: cb.side }, options: [...st.options.filter((o) => !tgt.options.some((x) => x.id === o)), tgtOpt.id] })}>{cb.name}</button>;
            })}
          </Line>
        )}
        {strand.kind === "OPENINGS" && !strand.usesContacts && (["PUSSY", "ANUS", "MOUTH"] as Opening[]).map((o) => {
          const fills = st.fills.filter((f) => f.opening === o);
          return (
            <Line key={o} name={o === "PUSSY" ? "Pussy" : o === "ANUS" ? "Anus" : "Mouth"}>
              {st.men.map((n) => {
                const inIt = fills.some((f) => f.manPosition === n);
                return <button key={n} type="button" aria-pressed={inIt} className={chip(inIt)} title={`M${n} in her ${o.toLowerCase()} · two men in one opening = same opening (+2, sphere Use)`}
                  onClick={() => update({ ...st, fills: inIt ? st.fills.filter((f) => !(f.opening === o && f.manPosition === n)) : [...st.fills.filter((f) => f.manPosition !== n), { opening: o, manPosition: n, fillingId: null }] })}>M{n}</button>;
              })}
              {o !== "MOUTH" && st.women.length >= 2 && st.women.map((c) => {
                // a woman of the act with a strap-on (2026-12-08): she gives; one woman always receives
                const mine = fills.find((f) => f.contributionId === c);
                const receivers = st.women.filter((w) => !st.fills.some((f) => f.contributionId === w));
                const lastReceiver = !mine && receivers.length === 1 && receivers[0] === c;
                const strapOn = cat.objects.find((x) => x.name === "Strap-on dildo") ?? cat.objects.find((x) => x.openings.includes(o));
                return (
                  <span key={c} className="inline-flex items-center gap-1">
                    <button type="button" aria-pressed={!!mine} disabled={lastReceiver || (!mine && !strapOn)} className={chip(!!mine)}
                      title={lastReceiver ? "One woman receives" : `${labelOf(c)} with a strap-on in her ${o.toLowerCase()} — she gives`}
                      onClick={() => update({ ...st, fills: mine
                        ? st.fills.filter((f) => f !== mine)
                        : [...st.fills.filter((f) => f.contributionId !== c), { opening: o, manPosition: null, fillingId: null, objectId: strapOn!.id, contributionId: c }] })}>
                      {labelOf(c)} · strap-on
                    </button>
                    {mine && (
                      <ObjectPicker objects={cat.objects} groups={cat.objectGroups} scale={cat.objectScale} opening={o} label={`Strap-on of ${labelOf(c)}`}
                        value={mine.objectId ?? null}
                        onChange={(id) => id && update({ ...st, fills: st.fills.map((f) => (f === mine ? { ...f, objectId: id } : f)) })} />
                    )}
                  </span>
                );
              })}
              {o === "MOUTH"
                ? <button type="button" aria-pressed={st.mouthDeep} className={chip(st.mouthDeep)} title="Into the throat, inside a multi-penetration +0.5" onClick={() => update({ ...st, mouthDeep: !st.mouthDeep })}>Deep +0.5</button>
                : cat.objects.length
                ? <ObjectPicker key={o} objects={cat.objects} groups={cat.objectGroups} scale={cat.objectScale} opening={o} label={`Object in her ${o.toLowerCase()}`}
                    value={fills.find((x) => x.objectId && !x.contributionId)?.objectId ?? null}
                    onChange={(id) => update({ ...st, fills: [...st.fills.filter((x) => !(x.opening === o && !x.contributionId && (x.fillingId || x.objectId))), ...(id ? [{ opening: o, manPosition: null, fillingId: null, objectId: id }] : [])] })} />
                : cat.fillings.map((f) => {
                  const inIt = fills.some((x) => x.fillingId === f.id);
                  return <button key={f.id} type="button" aria-pressed={inIt} className={chip(inIt)} title={`${f.name} in her ${o.toLowerCase()} — load ${sgn(f.loadPoints)}`}
                    onClick={() => update({ ...st, fills: [...st.fills.filter((x) => !(x.opening === o && x.fillingId)), ...(inIt ? [] : [{ opening: o, manPosition: null, fillingId: f.id }])] })}>{f.name} <span className="text-white/40">{sgn(f.loadPoints)}</span></button>;
                })}
            </Line>
          );
        })}
        {strand.objectPicker && !strand.usesContacts && (
          <Line name="Object">
            <ObjectPicker objects={cat.objects} groups={cat.objectGroups} scale={cat.objectScale} label="Object"
              regionNames={strand.modifiers.find((m) => m.name === "Region")?.options.filter((o) => st.options.includes(o.id)).map((o) => o.name) ?? []}
              value={st.objectId ?? null} onChange={(id) => update({ ...st, objectId: id })} />
          </Line>
        )}
        {strand.modifiers.filter((m) => !m.perPerson && applicable(m) && !(oralCombo && m.name === "Target") && !(strand.objectPicker && m.name === "Means")
          && !(strand.usesContacts && REPLACED_BY_CONTACTS.has(m.name))).map((m) => (
          <Line key={m.id} name={m.name}>
            {m.kind !== "TOGGLE" && !m.required && <button type="button" className={chip(!st.options.some((o) => m.options.some((x) => x.id === o)), "text-white/50")} onClick={() => setOption(m, null)} title="Nothing said">—</button>}
            {m.options.filter((o) => !o.needsMen || people.men > 0).map((o) => {
              const onO = st.options.includes(o.id);
              return <button key={o.id} type="button" aria-pressed={onO} className={chip(onO)} onClick={() => setOption(m, o.id)}
                title={`${m.hint ? m.hint + " · " : ""}${o.name} ${sgn(o.points)}${o.pointsGiver != null && o.pointsGiver !== o.points ? ` · giver ${sgn(o.pointsGiver)}` : ""}${m.load ? " · a load on her body: not for the giver" : ""}${m.isTbd ? " · value still open" : ""}`}>
                {m.kind === "TOGGLE" ? m.name : o.name} <span className="text-white/40">{sgn(o.points)}{m.isTbd ? " ?" : ""}</span>
              </button>;
            })}
          </Line>
        ))}
        {strand.matrix && (
          <>
            <Line name="Exposure">
              {EXPOSURE_GRADES.map((g, i) => (
                <button key={g} type="button" aria-label={g} aria-pressed={(st.exposure ?? strand.matrixDefault.exposure) === i} onClick={() => update({ ...st, exposure: i })}
                  title={`Exposure ${g}${i === strand.matrixDefault.exposure ? " (default)" : ""} — ${strand.sphere === "SEXUAL" ? "how explicit" : "how exposed, how wide spread"} · not for the giver`}
                  className={cn("rounded-md border p-0.5", (st.exposure ?? strand.matrixDefault.exposure) === i ? "border-sky-400 bg-sky-400/20" : "border-white/15")}><ExposureEyeIcon grade={i} className="h-6 w-6 [@media(pointer:coarse)]:h-8 [@media(pointer:coarse)]:w-8" /></button>
              ))}
            </Line>
            <Line name="Details">
              {DETAILS_SIZES.map((d, i) => (
                <button key={d} type="button" aria-label={d} aria-pressed={(st.details ?? strand.matrixDefault.details) === i} onClick={() => update({ ...st, details: i })}
                  title={`Details ${d}${i === strand.matrixDefault.details ? " (default)" : ""} — ${DETAILS_HINTS[i]}`}
                  className={cn("rounded-md border p-0.5", (st.details ?? strand.matrixDefault.details) === i ? "border-sky-400 bg-sky-400/20" : "border-white/15")}><DetailsSizeIcon size={i} className="h-6 w-6 [@media(pointer:coarse)]:h-8 [@media(pointer:coarse)]:w-8" /></button>
              ))}
            </Line>
          </>
        )}
        {sphere === "USE" && strand.kind === "STEPS" && strand.name !== "Body function" && (
          <Line name="Lust">
            <button type="button" className={chip(false)} title="Lust at play: switches to Sexual · Stimulation · Pleasuring; the means and the value stay"
              onClick={() => {
                const stim = cat.strands.find((x) => x.name === "Stimulation")!;
                const meansName = strand.modifiers.find((m) => m.name === "Means")?.options.find((o) => st.options.includes(o.id))?.name;
                let next = toStrand(cat, st, stim.id, stim.steps.find((x) => x.code === "St4")?.id);
                const means = stim.modifiers.find((m) => m.name === "Means")?.options.find((o) => o.name === meansName);
                if (means) next = { ...next, options: [...next.options, means.id] };
                update(next);
              }}>Lust at play → Sexual</button>
          </Line>
        )}
      </div>

      {/* direction per woman, places, her own modifiers */}
      {(showSides || perWomanPlace || strand.modifiers.some((m) => m.perPerson && applicable(m))) && (
        <div className={zone} data-zone="woman">
          <span className={label}>Per woman</span>
          {st.women.map((c) => (
            <div key={c} className="space-y-1">
              {showSides && (
                <Line name={labelOf(c)}>
                  {rolesFor(strand, step, people).map((r) => (
                    <button key={r} type="button" aria-pressed={sideOf(cat, st, c) === r} className={chip(sideOf(cat, st, c) === r)} onClick={() => update({ ...st, sides: { ...st.sides, [c]: r } })}>{ROLE_LABEL[r]}</button>
                  ))}
                </Line>
              )}
              {perWomanPlace && (
                <Line name={`${labelOf(c)} · place`}>
                  {strand.steps.map((x) => (
                    <button key={x.id} type="button" aria-pressed={(st.places[c] ?? st.stepId) === x.id} className={chip((st.places[c] ?? st.stepId) === x.id)} onClick={() => update({ ...st, places: { ...st.places, [c]: x.id } })}>{x.name}</button>
                  ))}
                </Line>
              )}
              {strand.modifiers.filter((m) => m.perPerson && applicable(m)).map((m) => (
                <Line key={m.id} name={`${labelOf(c)} · ${m.name}`}>
                  {m.options.map((o) => {
                    const mine = st.personOptions[c] ?? [];
                    const onO = mine.includes(o.id);
                    return <button key={o.id} type="button" aria-pressed={onO} className={chip(onO)} title={m.hint ?? undefined}
                      onClick={() => update({ ...st, personOptions: { ...st.personOptions, [c]: onO ? mine.filter((x) => x !== o.id) : [...mine.filter((x) => !m.options.some((y) => y.id === x)), o.id] } })}>{o.name} <span className="text-white/40">{sgn(o.points)}</span></button>;
                  })}
                </Line>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* abuse frame */}
      {st.abuseOn && (
        <div className={zone} data-zone="frame">
          <span className={label}>Abuse frame</span>
          {abuseStrands.map((ab: SpheresStrand) => (
            <Line key={ab.id} name={ab.name}>
              {ab.steps.map((x) => (
                <button key={x.id} type="button" aria-pressed={st.abuseStepId === x.id} className={chip(st.abuseStepId === x.id)} title={`${x.description ?? ""} · sets at least ${fmt(x.valueReceives ?? x.valueSelf ?? 0)}`}
                  onClick={() => update({ ...st, abuseStepId: st.abuseStepId === x.id ? null : x.id })}>{x.name} <span className="text-white/40">{fmt(x.valueReceives ?? x.valueSelf ?? 0)}</span></button>
              ))}
              {ab.name === "Psychological" && <button type="button" aria-pressed={st.dehumanising} className={chip(st.dehumanising)} title="Treated as an object, no longer as a person: +0.5 on humiliation" onClick={() => update({ ...st, dehumanising: !st.dehumanising })}>dehumanising +0.5</button>}
            </Line>
          ))}
        </div>
      )}
    </>
  );
}
