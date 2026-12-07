"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { ChevronDown, Loader2, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GalleryItem } from "@/lib/types";
import type { PhotoIntensity } from "@/components/intensity/use-photo-intensity";
import { DetailsSizeIcon } from "@/components/intensity/details-size-icon";
import { ExposureEyeIcon } from "@/components/intensity/exposure-eye-icon";
import { intensityColor } from "@/lib/intensity";
import { EXPOSURE_GRADES, DETAILS_SIZES, DETAILS_HINTS } from "@/lib/intensity-presentation";
import type { Opening, PhotoActRoleName, Sphere } from "@/lib/intensity-spheres";
import type { SpheresCatalog, SpheresModifier, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import type { PhotoActRow } from "@/lib/services/photo-act-service";
import type { RatingContext } from "@/lib/services/photo-act-value-service";
import { deletePhotoActAction, deletePhotoActsAction, getRatingCardDataAction, savePhotoActAction, savePhotoActsAction } from "@/lib/actions/photo-act-actions";
import {
  applyPreset, describeAct, fromRow, normalise, peopleOf, presetFits, previewValues, rolesFor, searchActs, sideOf, sphereName,
  stateKey, stepFits, strandById, strandFits, strandsOf, toInput, toStrand, type CardState,
} from "./rating-card-model";
import { RatingCardLine as Line } from "./rating-card-line";

export type RatingCardProps = {
  /** One photo (the viewer) or several (the panel beside the gallery: the same act on each) */
  items: GalleryItem[];
  intensity: PhotoIntensity;
  /** After "Set" on one photo: the next one (the viewer) */
  onNext?: () => void;
  /** After any save, delete or undo — the panel reloads its list */
  onSaved?: () => void;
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
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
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

// The rating card (ADR-0036 round 6, S3): one pass = one act. ① who takes part (the women marked on the photo, the
// session's men) → sphere → base → Steps | Presets → modifiers, direction per woman, the abuse frame and the signs →
// the value per woman. "Set" saves the act and goes on; "Set & stay" saves and starts another act on the same photo.
export function RatingCard({ items, intensity, onNext, onSaved }: RatingCardProps) {
  const item = items[0]!;
  const multi = items.length > 1;
  const itemsKey = items.map((x) => x.id).join(",");
  const on = intensity.peopleOn(item);
  const sessionId = on.sessionId;
  const mixedSessions = multi && items.some((x) => intensity.peopleOn(x).sessionId !== sessionId);
  // Several photos: only the women marked on every one of them
  const leads = multi ? on.leads.filter((l) => items.every((x) => intensity.peopleOn(x).leads.some((m) => m.contributionId === l.contributionId))) : on.leads;
  const menCount = intensity.menOn(sessionId).men;
  const menNotes = useMemo(() => Object.fromEntries(intensity.menInfoOf(sessionId).map((m) => [m.position, m.note])), [intensity, sessionId]);

  const [data, setData] = useState<{ sessionId: string; catalog: SpheresCatalog; acts: PhotoActRow[]; context: RatingContext } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    if (!sessionId || data?.sessionId === sessionId) return;
    let live = true;
    void getRatingCardDataAction(sessionId).then((r) => {
      if (!live) return;
      if (r.success) { setData({ sessionId, catalog: r.catalog, acts: r.acts, context: r.context }); setLoadError(null); }
      else setLoadError(r.error);
    });
    return () => { live = false; };
  }, [sessionId, data?.sessionId]);

  const catalog = data?.catalog ?? null;
  const fresh = useCallback((cat: SpheresCatalog): CardState => {
    const display = cat.strands.find((s) => s.sphere === "DISPLAY")!;
    const base: CardState = { women: [], men: [], sides: {}, strandId: display.id, stepId: null, options: [], personOptions: {}, places: {}, fills: [], exposure: null, details: null, abuseOn: false, abuseStepId: null, dehumanising: false, mouthDeep: false };
    return toStrand(cat, base, display.id, display.steps.find((s) => s.code === "D4")?.id);
  }, []);

  const [card, setCard] = useState<CardState | null>(null);
  const [suggestion, setSuggestion] = useState<CardState | null>(null);
  const [isSuggestion, setIsSuggestion] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slots, setSlots] = useState<{ key: string; state: CardState; used: number }[]>([]);
  const [qpOpen, setQpOpen] = useState(true);
  const [stepTab, setStepTab] = useState<"steps" | "presets">(() => (readLocal("rating-card-step-tab", "steps") === "presets" ? "presets" : "steps"));
  const [rising, setRising] = useState(() => readLocal("rating-card-order", "rising") !== "falling");
  const [query, setQuery] = useState("");
  const [showAnchors, setShowAnchors] = useState(false);
  const [pending, startTransition] = useTransition();

  // A new photo: the previous photo's state as a suggestion (as far as its women are on this photo), else empty
  useEffect(() => {
    if (!catalog) return;
    const onPhoto = new Set(leads.map((l) => l.contributionId));
    if (suggestion) {
      const women = suggestion.women.filter((c) => onPhoto.has(c));
      setCard(women.length ? normalise(catalog, { ...suggestion, women, men: suggestion.men.filter((n) => n <= menCount) }) : { ...fresh(catalog), women: leads.length === 1 ? [leads[0]!.contributionId] : [] });
      setIsSuggestion(women.length > 0);
    } else {
      setCard({ ...fresh(catalog), women: leads.length === 1 ? [leads[0]!.contributionId] : [] });
      setIsSuggestion(false);
    }
    setEditingId(null);
    setQpOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per photo (selection) and catalogue
  }, [itemsKey, catalog]);

  const photoActs = useMemo(() => (multi ? [] : (data?.acts ?? []).filter((a) => a.mediaItemId === item.id)), [data, item.id, multi]);
  const labelOf = useCallback((contributionId: string) => intensity.leadOf(contributionId)?.label.replace(/ \(.*\)$/, "") ?? "?", [intensity]);

  if (!sessionId) return <p className="p-3 text-xs text-white/60">This photo has no session — rating needs one.</p>;
  if (mixedSessions) return <p className="p-3 text-xs text-white/60">These photos come from different sessions — rate one session at a time.</p>;
  if (loadError) return <p className="p-3 text-xs text-red-300">Could not load the rating card: {loadError}</p>;
  if (!catalog || !card) return <p className="flex items-center gap-2 p-3 text-xs text-white/60"><Loader2 size={14} className="animate-spin" /> Loading the rating card…</p>;

  const cat = catalog;
  const st = card;
  const people = peopleOf(st);
  const strand = strandById(cat, st.strandId)!;
  const step = strand.steps.find((x) => x.id === st.stepId) ?? null;
  const sphere = strand.sphere;
  const empty = st.women.length === 0;
  const update = (next: CardState) => { setCard(normalise(cat, next)); setIsSuggestion(false); };

  const ctx = data!.context;
  const preview = previewValues(cat, st, {
    cap: ctx.cap,
    extrasOf: (c, sp) => ctx.extras[c]?.bySphere[sp] ?? 0,
    signsOf: (c) => (multi ? 0 : intensity.signsOn(item, c).reduce((s, x) => s + x.points, 0)),
    relationOf: (men) => (men.length ? Math.max(...men.map((m) => ctx.menRelation[m] ?? 0)) : 0),
  });

  // ── saving ──
  const remember = (s: CardState) => {
    const key = stateKey(s), now = Date.now();
    setSlots((prev) => {
      const i = prev.findIndex((x) => x.key === key);
      if (i >= 0) return prev.map((x, j) => (j === i ? { ...x, used: now } : x));
      if (prev.length < 9) return [...prev, { key, state: s, used: now }];
      const lru = prev.reduce((a, x, j) => (x.used < prev[a]!.used ? j : a), 0);
      return prev.map((x, j) => (j === lru ? { key, state: s, used: now } : x)); // stable places
    });
  };
  const replaceAct = (act: PhotoActRow) => setData((d) => (d ? { ...d, acts: [...d.acts.filter((a) => a.id !== act.id), act] } : d));
  const dropAct = (id: string) => setData((d) => (d ? { ...d, acts: d.acts.filter((a) => a.id !== id) } : d));

  const save = (stay: boolean) => {
    if (empty) { toast.error("Choose who takes part first"); return; }
    if (multi) {
      const inputs = items.map((x) => toInput(cat, st, sessionId, x.id));
      startTransition(async () => {
        const r = await savePhotoActsAction(inputs);
        if (!r.success) { toast.error(r.error); return; }
        setData((d) => (d ? { ...d, acts: [...d.acts, ...r.acts] } : d));
        remember(st);
        onSaved?.();
        const made = r.acts.map((a) => a.id);
        toast.success(`Set on ${items.length} photos: ${st.women.map(labelOf).join(" + ")} · ${describeAct(cat, st)}`, {
          action: { label: "Undo", onClick: () => startTransition(async () => { await deletePhotoActsAction(made); setData((d) => (d ? { ...d, acts: d.acts.filter((a) => !made.includes(a.id)) } : d)); onSaved?.(); }) },
        });
        setIsSuggestion(true); // the same act stays ready for the next selection
      });
      return;
    }
    const input = toInput(cat, st, sessionId, item.id);
    const before = editingId ? photoActs.find((a) => a.id === editingId) : null;
    startTransition(async () => {
      const r = await savePhotoActAction(editingId, input);
      if (!r.success) { toast.error(r.error); return; }
      replaceAct(r.act);
      remember(st);
      onSaved?.();
      const label = `${st.women.map(labelOf).join(" + ")} · ${describeAct(cat, st)}`;
      toast.success(`Set: ${label}`, {
        action: {
          label: "Undo",
          onClick: () => startTransition(async () => {
            if (before) { const u = await savePhotoActAction(before.id, toInput(cat, fromRow(before), sessionId, item.id)); if (u.success) replaceAct(u.act); }
            else { await deletePhotoActAction(r.act.id); dropAct(r.act.id); }
            onSaved?.();
          }),
        },
      });
      setEditingId(null);
      if (stay) { setCard({ ...fresh(cat), women: [] }); setIsSuggestion(false); setQpOpen(true); }
      else { setSuggestion(st); if (onNext) onNext(); else { setCard({ ...st }); setIsSuggestion(true); } }
    });
  };
  const remove = () => {
    const act = photoActs.find((a) => a.id === editingId);
    if (!act) return;
    startTransition(async () => {
      const r = await deletePhotoActAction(act.id);
      if (!r.success) { toast.error(r.error ?? "Could not delete"); return; }
      dropAct(act.id);
      onSaved?.();
      setEditingId(null);
      setCard({ ...fresh(cat), women: [] });
      toast.success("Act deleted", {
        action: { label: "Undo", onClick: () => startTransition(async () => { const u = await savePhotoActAction(null, toInput(cat, fromRow(act), sessionId, item.id)); if (u.success) replaceAct(u.act); onSaved?.(); }) },
      });
    });
  };

  // ── pieces ──
  const toggleWoman = (c: string) => update({ ...st, women: st.women.includes(c) ? st.women.filter((x) => x !== c) : [...st.women, c] });
  const toggleMan = (n: number) => update({ ...st, men: st.men.includes(n) ? st.men.filter((x) => x !== n) : [...st.men, n].sort((a, b) => a - b) });
  const chosenFirst = [...st.women.map((c) => leads.find((l) => l.contributionId === c)).filter((l) => l !== undefined), ...leads.filter((l) => !st.women.includes(l.contributionId))];
  const presets = cat.presets.filter((pr) => pr.strandId === strand.id && presetFits(pr, people) && strandFits(strand, people));
  const hits = searchActs(cat, st, query);
  const applicable = (m: SpheresModifier) =>
    (!step || m.fromStep == null || step.sortOrder >= m.fromStep) && (!step || m.toStep == null || step.sortOrder <= m.toStep)
    && (!m.requiresOptionId || st.options.includes(m.requiresOptionId))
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
  const signs = intensity.catalog.signs ?? [];

  return (
    <div className="flex min-h-0 flex-col text-white" data-testid="rating-card">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* acts already on this photo */}
        {photoActs.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 px-3 pt-2.5 text-[11px]">
            <span className="text-white/45">On this photo:</span>
            {photoActs.map((a) => {
              const s = fromRow(a);
              return (
                <button key={a.id} type="button" title="Tap to change or delete this act"
                  onClick={() => { setEditingId(a.id); setCard(normalise(cat, s)); setIsSuggestion(false); }}
                  className={cn("rounded-full border px-2 py-0.5", editingId === a.id ? "border-sky-400" : "border-white/15 bg-white/5 hover:border-white/40")}>
                  {s.women.map(labelOf).join(" + ")} · {describeAct(cat, s)}
                </button>
              );
            })}
          </div>
        )}

        {/* ① who takes part */}
        <div className={zone}>
          <div className="flex items-center justify-between">
            <span className={label} title="Only the women marked on the photo; the men are the session's — counted, not recorded">① Who takes part</span>
            {isSuggestion && <span className="rounded-full border border-dashed border-white/40 px-1.5 text-[10px] text-white/60" title="The previous photo's act — Set takes it, any change makes it yours">suggestion</span>}
          </div>
          <div className="flex gap-1 overflow-x-auto pb-1" role="group" aria-label="Who takes part">
            {chosenFirst.map((l) => (
              <button key={l.contributionId} type="button" aria-pressed={st.women.includes(l.contributionId)} onClick={() => toggleWoman(l.contributionId)}
                title={`${l.label} — tap to add or remove`} className={chip(st.women.includes(l.contributionId), "shrink-0 rounded-full")}>
                {labelOf(l.contributionId)}
              </button>
            ))}
            {Array.from({ length: menCount }, (_, i) => i + 1).map((n) => (
              <button key={`m${n}`} type="button" aria-pressed={st.men.includes(n)} onClick={() => toggleMan(n)}
                title={`M${n}${menNotes[n] ? ` — ${menNotes[n]}` : ""} · a man on camera`} className={chip(st.men.includes(n), "shrink-0 rounded-full")}>
                M{n}
              </button>
            ))}
            <button type="button" onClick={() => intensity.setMen(sessionId, menCount + 1)} title="One more man on camera in this session" className={chip(false, "shrink-0 rounded-full border-dashed text-white/60")}>+ Man</button>
          </div>
          {leads.length === 0 && <p className="text-[11px] text-white/50">Nobody is marked on this photo — mark who is shown in the photo info (I).</p>}
          {/* quick picks */}
          {slots.length > 0 && (
            <div className="space-y-1">
              <button type="button" onClick={() => setQpOpen(!qpOpen)} aria-expanded={qpOpen} className={cn(label, "flex items-center gap-1 hover:text-white")} title="Every act set in this session keeps its place; they open again at every new rating">
                <ChevronDown size={12} className={cn("transition-transform", !qpOpen && "-rotate-90")} /> Quick picks · {slots.length}
              </button>
              {qpOpen && slots.map((q, i) => {
                const vals = previewValues(cat, q.state, { cap: ctx.cap, extrasOf: () => 0, signsOf: () => 0, relationOf: () => 0 });
                return (
                  <button key={q.key} type="button" onClick={() => { setCard(normalise(cat, q.state)); setIsSuggestion(false); setEditingId(null); setSlots((p) => p.map((x, j) => (j === i ? { ...x, used: Date.now() } : x))); }}
                    title={`Sets: ${q.state.women.map(labelOf).join(" + ")} · ${describeAct(cat, q.state)}`}
                    className="flex w-full items-center gap-2 rounded-md border border-white/10 px-2 py-1 text-left text-[12px] hover:bg-white/5">
                    <span className="font-mono text-[10px] text-white/40">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate"><span className="font-medium">{q.state.women.map(labelOf).join(" + ")}{q.state.men.length ? ` · ${q.state.men.map((m) => `M${m}`).join(" ")}` : ""}</span> · {describeAct(cat, q.state)}</span>
                    {vals.map((v) => <span key={v.contributionId} className="rounded px-1 font-mono text-[11px] text-black" style={{ background: intensityColor(v.value, ctx.max) }}>{fmt(v.value)}</span>)}
                  </button>
                );
              })}
            </div>
          )}
          {empty && <p className="text-[11px] text-white/50">Choose who takes part — or take a quick pick. The rest of the card appears once someone is chosen.</p>}
        </div>

        {!empty && (
          <>
            {/* search + spheres + bases */}
            <div className={zone}>
              <div className="relative">
                <Search size={13} className="absolute left-2 top-2 text-white/40" aria-hidden />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search an act — blowjob, spitroast, gaping…" aria-label="Search an act"
                  className="w-full rounded-md border border-white/15 bg-black/40 py-1.5 pl-7 pr-2 text-[12px] placeholder:text-white/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60" />
                {hits.length > 0 && (
                  <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-md border border-white/20 bg-zinc-900 p-1 shadow-xl">
                    {hits.map((h, i) => (
                      <button key={i} type="button" disabled={!h.ok} onClick={() => { update(h.apply(st)); setQuery(""); }}
                        className="grid w-full grid-cols-[1fr_auto] gap-x-2 rounded px-2 py-1 text-left text-[12px] hover:bg-white/10 disabled:cursor-not-allowed disabled:text-white/40">
                        <span>{h.label}</span><span className="font-mono text-[10px] text-white/40">{sphereName(h.sphere as Sphere)}</span>
                        <span className="col-span-2 text-[10px] text-white/45">{h.ok ? h.sub : h.why}</span>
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
            <div className={zone}>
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
                strand.kind === "OPENINGS" ? <p className="text-[11px] text-white/50">No steps: the openings below decide.</p>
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
                          <span className="rounded text-center font-mono text-[11px] text-black" style={{ background: intensityColor(v, ctx.max) }}>{fmt(v)}</span>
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
                    const v = previewValues(cat, t, { cap: ctx.cap, extrasOf: () => 0, signsOf: () => 0, relationOf: () => 0 })[0]?.value ?? 0;
                    const active = stateKey(t) === stateKey({ ...st, exposure: t.exposure, details: t.details });
                    return (
                      <button key={pr.id} type="button" aria-pressed={active} onClick={() => update(t)} title={`${pr.name} — sets the combination; adjust it below`} className={chip(active)}>
                        {pr.name}<span className="rounded px-1 font-mono text-[10px] text-black" style={{ background: intensityColor(v, ctx.max) }}>{fmt(v)}</span>
                      </button>
                    );
                  }) : <p className="text-[11px] text-white/50">No presets for {strand.name} with the people chosen — the search finds the others.</p>}
                </div>
              )}
            </div>

            {/* modifiers */}
            <div className={zone}>
              <span className={label}>Modifiers</span>
              {oralCombo && (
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
              {strand.kind === "OPENINGS" && (["PUSSY", "ANUS", "MOUTH"] as Opening[]).map((o) => {
                const fills = st.fills.filter((f) => f.opening === o);
                return (
                  <Line key={o} name={o === "PUSSY" ? "Pussy" : o === "ANUS" ? "Anus" : "Mouth"}>
                    {st.men.map((n) => {
                      const inIt = fills.some((f) => f.manPosition === n);
                      return <button key={n} type="button" aria-pressed={inIt} className={chip(inIt)} title={`M${n} in her ${o.toLowerCase()} · two men in one opening = same opening (+2, sphere Use)`}
                        onClick={() => update({ ...st, fills: inIt ? st.fills.filter((f) => !(f.opening === o && f.manPosition === n)) : [...st.fills.filter((f) => f.manPosition !== n), { opening: o, manPosition: n, fillingId: null }] })}>M{n}</button>;
                    })}
                    {o === "MOUTH"
                      ? <button type="button" aria-pressed={st.mouthDeep} className={chip(st.mouthDeep)} title="Into the throat, inside a multi-penetration +0.5" onClick={() => update({ ...st, mouthDeep: !st.mouthDeep })}>Deep +0.5</button>
                      : cat.fillings.map((f) => {
                        const inIt = fills.some((x) => x.fillingId === f.id);
                        return <button key={f.id} type="button" aria-pressed={inIt} className={chip(inIt)} title={`${f.name} in her ${o.toLowerCase()} — load ${sgn(f.loadPoints)}`}
                          onClick={() => update({ ...st, fills: [...st.fills.filter((x) => !(x.opening === o && x.fillingId)), ...(inIt ? [] : [{ opening: o, manPosition: null, fillingId: f.id }])] })}>{f.name} <span className="text-white/40">{sgn(f.loadPoints)}</span></button>;
                      })}
                  </Line>
                );
              })}
              {strand.modifiers.filter((m) => !m.perPerson && applicable(m) && !(oralCombo && m.name === "Target")).map((m) => (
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
                      <button key={g} type="button" aria-label={g} aria-pressed={(st.exposure ?? 1) === i} onClick={() => update({ ...st, exposure: i === 1 ? null : i })}
                        title={`Exposure ${g}${i === 1 ? " (default)" : ""} — ${strand.sphere === "SEXUAL" ? "how explicit" : "how exposed, how wide spread"} · not for the giver`}
                        className={cn("rounded-md border p-0.5", (st.exposure ?? 1) === i ? "border-sky-400 bg-sky-400/20" : "border-white/15")}><ExposureEyeIcon grade={i} className="h-6 w-6 [@media(pointer:coarse)]:h-8 [@media(pointer:coarse)]:w-8" /></button>
                    ))}
                  </Line>
                  <Line name="Details">
                    {DETAILS_SIZES.map((d, i) => (
                      <button key={d} type="button" aria-label={d} aria-pressed={(st.details ?? 3) === i} onClick={() => update({ ...st, details: i === 3 ? null : i })}
                        title={`Details ${d}${i === 3 ? " (default)" : ""} — ${DETAILS_HINTS[i]}`}
                        className={cn("rounded-md border p-0.5", (st.details ?? 3) === i ? "border-sky-400 bg-sky-400/20" : "border-white/15")}><DetailsSizeIcon size={i} className="h-6 w-6 [@media(pointer:coarse)]:h-8 [@media(pointer:coarse)]:w-8" /></button>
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
              <div className={zone}>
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
              <div className={zone}>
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

            {/* signs (per woman on the photo) */}
            {signs.length > 0 && (
              <div className={zone}>
                <span className={label}>Signs on the photo</span>
                {st.women.map((c) => {
                  const lead = intensity.leadOf(c);
                  if (!lead) return null;
                  // Several photos: a sign counts as set when it is on every one of them; a click sets or clears it on all
                  const mine = new Set(intensity.signsOn(item, c).map((x) => x.id).filter((id) => items.every((x) => intensity.signsOn(x, c).some((y) => y.id === id))));
                  return (
                    <Line key={c} name={labelOf(c)}>
                      {signs.map((sg) => (
                        <button key={sg.id} type="button" aria-pressed={mine.has(sg.id)} className={chip(mine.has(sg.id))} title={`${sg.name} ${sgn(sg.points)} — lifts all her acts on this photo`}
                          onClick={() => intensity.setSign(items, [lead.personId], sg.id, !mine.has(sg.id), true)}>{sg.name} <span className="text-white/40">{sgn(sg.points)}</span></button>
                      ))}
                    </Line>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* the value per woman, and setting */}
      {!empty && (
        <div className="relative space-y-2 border-t border-white/10 bg-white/5 px-3 py-2.5">
          {showAnchors && (
            <div className="absolute inset-x-3 bottom-full mb-1.5 rounded-md border border-white/30 bg-zinc-900 p-2 text-[11px] text-white/70 shadow-xl">
              <div className={label}>Anchors · {describeAct(cat, st)}</div>
              <p className="mt-1">No anchors for this step yet — they come with the Atlas on the new model.</p>
            </div>
          )}
          <div className="space-y-1" onPointerEnter={(e) => e.pointerType === "mouse" && setShowAnchors(true)} onPointerLeave={() => setShowAnchors(false)}>
            {preview.map((v) => (
              <div key={v.contributionId} className="grid grid-cols-[auto_3rem_1fr] items-center gap-2" title={`${labelOf(v.contributionId)} ${ROLE_LABEL[v.role]} · ${v.parts.join(" · ")} = ${fmt(v.value)}`}>
                <span className="text-[12px] font-semibold">{labelOf(v.contributionId)}</span>
                <span className="rounded text-center font-mono text-[15px] text-black" style={{ background: intensityColor(v.value, ctx.max) }}>{fmt(v.value)}</span>
                <span className="truncate font-mono text-[10px] text-white/50">{v.parts.slice(0, 3).join(" · ")}{v.parts.length > 3 ? ` · +${v.parts.length - 3} more` : ""}</span>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="min-w-0 flex-1 truncate text-[11px] text-white/50">{isSuggestion ? "The previous photo's act — Set takes it" : describeAct(cat, st)}</span>
            {editingId && <button type="button" onClick={remove} disabled={pending} className="rounded-md border border-red-400/60 px-2 py-1 text-[12px] text-red-300 hover:bg-red-500/10">Delete</button>}
            {!multi && <button type="button" onClick={() => save(true)} disabled={pending} title="Sets this act and stays on the photo for another act" className="rounded-md border border-white/20 px-2 py-1 text-[12px] hover:bg-white/10">Set &amp; stay</button>}
            <button type="button" onClick={() => save(false)} disabled={pending} title={multi ? `Sets this act on each of the ${items.length} photos — one act per photo` : "Sets the act and goes to the next photo"} className="rounded-md bg-sky-400 px-3 py-1 text-[12px] font-semibold text-black hover:bg-sky-300 [@media(pointer:coarse)]:py-2">
              {pending ? <Loader2 size={13} className="animate-spin" /> : multi ? `Set on ${items.length}` : "Set"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

