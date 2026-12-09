"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { ChevronDown, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GalleryItem } from "@/lib/types";
import type { PhotoIntensity } from "@/components/intensity/use-photo-intensity";
import { intensityColor } from "@/lib/intensity";
import type { PhotoActRoleName } from "@/lib/intensity-spheres";
import type { SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import type { PhotoActRow } from "@/lib/services/photo-act-service";
import type { RatingContext } from "@/lib/services/photo-act-value-service";
import { deletePhotoActAction, deletePhotoActsAction, getRatingCardDataAction, savePhotoActAction, savePhotoActsAction } from "@/lib/actions/photo-act-actions";
import {
  describeAct, fromRow, normalise, previewValues, sessionSlots, stateKey, toInput, toStrand, type CardState, type Slot,
} from "./rating-card-model";
import { RatingCardBody } from "./rating-card-body";
import { RatingCardLine as Line } from "./rating-card-line";
import { RatingCardRated } from "./rating-card-rated";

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
const fmt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const sgn = (v: number) => (v > 0 ? `+${fmt(v)}` : v < 0 ? `−${fmt(-v)}` : "±0");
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
      if (r.success) { setData({ sessionId, catalog: r.catalog, acts: r.acts, context: r.context }); setSlots(sessionSlots(r.acts)); setLoadError(null); }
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
  const [slots, setSlots] = useState<Slot[]>([]);
  const [qpOpen, setQpOpen] = useState(true);
  /** A photo already rated opens on its list; the card below opens for one of its acts or for another one */
  const [cardOpen, setCardOpen] = useState(true);
  const [showAnchors, setShowAnchors] = useState(false);
  const [pending, startTransition] = useTransition();

  // A new photo: already rated → its list, the card closed and empty (never the previous photo's act over what is
  // saved); else the previous photo's state as a suggestion (as far as its women are on this photo), else empty
  useEffect(() => {
    if (!catalog) return;
    const onPhoto = new Set(leads.map((l) => l.contributionId));
    const rated = !multi && (data?.acts ?? []).some((a) => a.mediaItemId === item.id);
    setCardOpen(!rated);
    if (rated) {
      setCard({ ...fresh(catalog), women: leads.length === 1 ? [leads[0]!.contributionId] : [] });
      setIsSuggestion(false);
    } else if (suggestion) {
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
  const empty = st.women.length === 0;
  const update = (next: CardState) => { setCard(normalise(cat, next)); setIsSuggestion(false); };

  const ctx = data!.context;
  const rated = photoActs.length > 0;
  const showCard = !rated || cardOpen;
  const closeCard = () => { setCardOpen(false); setEditingId(null); setIsSuggestion(false); };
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
      else { setSuggestion(st); if (onNext) onNext(); else { setCard({ ...st }); setIsSuggestion(true); setCardOpen(false); } }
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
      setCardOpen(false);
      toast.success("Act deleted", {
        action: { label: "Undo", onClick: () => startTransition(async () => { const u = await savePhotoActAction(null, toInput(cat, fromRow(act), sessionId, item.id)); if (u.success) replaceAct(u.act); onSaved?.(); }) },
      });
    });
  };

  // ── pieces ──
  const toggleWoman = (c: string) => update({ ...st, women: st.women.includes(c) ? st.women.filter((x) => x !== c) : [...st.women, c] });
  const toggleMan = (n: number) => update({ ...st, men: st.men.includes(n) ? st.men.filter((x) => x !== n) : [...st.men, n].sort((a, b) => a - b) });
  const chosenFirst = [...st.women.map((c) => leads.find((l) => l.contributionId === c)).filter((l) => l !== undefined), ...leads.filter((l) => !st.women.includes(l.contributionId))];
  const signs = intensity.catalog.signs ?? [];

  return (
    <div className="flex min-h-0 flex-col text-white" data-testid="rating-card">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* acts already on this photo — first, and the card below stays closed until one is chosen */}
        {rated && (
          <RatingCardRated cat={cat} acts={photoActs} max={ctx.max} labelOf={labelOf} editingId={cardOpen ? editingId : null} adding={cardOpen && !editingId}
            onEdit={(a) => {
              if (cardOpen && editingId === a.id) { closeCard(); return; }
              setEditingId(a.id); setCard(normalise(cat, fromRow(a))); setIsSuggestion(false); setCardOpen(true);
            }}
            onAdd={() => {
              if (cardOpen && !editingId) { closeCard(); return; }
              setEditingId(null); setCard({ ...fresh(cat), women: leads.length === 1 ? [leads[0]!.contributionId] : [] }); setIsSuggestion(false); setQpOpen(true); setCardOpen(true);
            }}
            onNext={onNext} />
        )}

        {showCard && <>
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
            <RatingCardBody cat={cat} st={st} update={update} labelOf={labelOf} max={ctx.max} cap={ctx.cap} isSuggestion={isSuggestion} />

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
        </>}
      </div>

      {/* the value per woman, and setting */}
      {showCard && !empty && (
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
            {rated && <button type="button" onClick={closeCard} disabled={pending} title="Close the card — nothing is saved" className="rounded-md px-2 py-1 text-[12px] text-white/60 hover:bg-white/10 hover:text-white">Cancel</button>}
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

