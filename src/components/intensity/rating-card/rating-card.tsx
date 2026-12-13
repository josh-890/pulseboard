"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GalleryItem } from "@/lib/types";
import type { PhotoIntensity } from "@/components/intensity/use-photo-intensity";
import { intensityColor } from "@/lib/intensity";
import type { PhotoActRoleName } from "@/lib/intensity-spheres";
import type { SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import type { PhotoActRow } from "@/lib/services/photo-act-service";
import type { RatingContext } from "@/lib/services/photo-act-value-service";
import { deletePhotoActAction, deletePhotoActsAction, getPhotoFramingAction, getRatingCardDataAction, savePhotoActAction, savePhotoActsAction, setPhotoFramingAction, updatePhotoActsAction } from "@/lib/actions/photo-act-actions";
import type { FramingTag } from "@/lib/framing";
import { createPresetAction, updatePresetAction } from "@/lib/actions/intensity-spheres-editor-actions";
import {
  describeAct, fromRow, normalise, presetOf, presetOnto, previewValues, sessionSlots, stateKey, strandById, suggestLimits, toInput, toPresetPayload, toStrand,
  type CardContact, type CardState, type Slot,
} from "./rating-card-model";
import { RatingCardBody } from "./rating-card-body";
import { RatingCardLine as Line } from "./rating-card-line";
import { RatingCardRated } from "./rating-card-rated";
import { RatingCardSummary } from "./rating-card-summary";
import { RatingCardQuickBar } from "./rating-card-quick-bar";
import { carryChanges, changedRows, commonParts, pickParts, summaryRows, type SummaryZone } from "./rating-card-summary-model";

export type RatingCardProps = {
  /** One photo (the viewer) or several (the panel beside the gallery: the same act on each) */
  items: GalleryItem[];
  intensity: PhotoIntensity;
  /** After "Set" on one photo: the next one (the viewer) */
  onNext?: () => void;
  /** The previous photo (the viewer's ← in the panel) */
  onPrev?: () => void;
  /** After any save, delete or undo — the panel reloads its list */
  onSaved?: () => void;
  /** Filled by the card: anything that leaves the photo asks it first — unsaved changes are kept, saved or discarded */
  navGuard?: { current: ((go: () => void) => void) | null };
  /** Several photos: these acts (the same act on each) are changed together instead of new ones set (2026-12-10) */
  editActIds?: string[];
  /** Saves leave the page behind alone (the viewer's panel reads it again when it closes) — fast saves */
  quiet?: boolean;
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
export function RatingCard({ items, intensity, onNext, onPrev, onSaved, navGuard, editActIds, quiet = false }: RatingCardProps) {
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
  // the photo's framing tag (2026-12-13): suggests the Details size, or — missing — is suggested from it; one photo only
  const [framing, setFraming] = useState<{ itemId: string; tags: FramingTag[]; current: FramingTag | null } | null>(null);
  useEffect(() => {
    if (multi) return;
    let live = true;
    void getPhotoFramingAction(item.id).then((r) => { if (live) setFraming({ itemId: item.id, ...r }); });
    return () => { live = false; };
  }, [item.id, multi]);
  const setPhotoFraming = (t: FramingTag) => {
    setFraming((f) => (f && f.itemId === item.id ? { ...f, current: t } : f));
    void setPhotoFramingAction(item.id, t.id).then((r) => { if (!r.success) { toast.error(r.error ?? "Could not set the framing tag"); void getPhotoFramingAction(item.id).then((x) => setFraming({ itemId: item.id, ...x })); } });
  };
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
  /** The whole derivation of the value, line by line (2026-12-10) — remembered in this browser */
  const [derivation, setDerivation] = useState(() => { try { return localStorage.getItem("rating-card-derivation") === "1"; } catch { return false; } });
  /** Leaving with unsaved changes: what to do once they are saved or discarded */
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const dirtyRef = useRef(false);
  const [pending, startTransition] = useTransition();

  // A new photo: already rated → its list, the card closed and empty (never the previous photo's act over what is
  // saved); else the previous photo's state as a suggestion (as far as its women are on this photo), else empty
  useEffect(() => {
    if (!catalog) return;
    const onPhoto = new Set(leads.map((l) => l.contributionId));
    const first = !multi ? (data?.acts ?? []).find((a) => a.mediaItemId === item.id) : null;
    const group = multi && editActIds?.length ? (data?.acts ?? []).find((a) => a.id === editActIds[0]) : null;
    setCardOpen(true);
    setPendingLeave(null);
    if (first || group) {
      // a rated photo opens on its rating: the first act loaded, every setting shown (2026-12-10)
      setCard(normalise(catalog, fromRow((first ?? group)!)));
      setIsSuggestion(false);
      setEditingId(first ? first.id : null);
      setQpOpen(false);
      return;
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
  }, [itemsKey, catalog, editActIds?.join(",")]);

  const photoActs = useMemo(() => (multi ? [] : (data?.acts ?? []).filter((a) => a.mediaItemId === item.id)), [data, item.id, multi]);
  /** Several photos, one act on each: the acts changed together */
  const groupActs = useMemo(() => (multi && editActIds?.length ? (data?.acts ?? []).filter((a) => editActIds.includes(a.id)) : []), [data, multi, editActIds]);
  const editedAct = editingId ? (photoActs.find((a) => a.id === editingId) ?? null) : (groupActs[0] ?? null);
  /** The act as saved — what "Discard" goes back to, and what the changes are measured against */
  const saved = useMemo(() => (catalog && editedAct ? normalise(catalog, fromRow(editedAct)) : null), [catalog, editedAct]);
  const dirty = !!(card && saved && stateKey(card) !== stateKey(saved));
  useEffect(() => { dirtyRef.current = dirty; }, [dirty]);
  // anything that leaves the photo asks first while there are unsaved changes
  useEffect(() => {
    if (!navGuard) return;
    navGuard.current = (go) => (dirtyRef.current ? setPendingLeave(() => go) : go());
    return () => { navGuard.current = null; };
  }, [navGuard]);
  // what is saved shows at once on the photo's pill in the viewer and on its tile — not only once the page reloads
  const setSphereActs = intensity.setSphereActs;
  useEffect(() => {
    if (!data || !catalog || !setSphereActs) return;
    for (const it of items) {
      const acts = data.acts.filter((a) => a.mediaItemId === it.id);
      setSphereActs(it.id, acts.flatMap((a) => a.participants.flatMap((p) => (p.value == null ? [] : [{ contributionId: p.contributionId, value: p.value, act: describeAct(catalog, fromRow(a)) }]))));
    }
  }, [data, catalog, items, setSphereActs]);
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
  // the preset the act comes from, and what differs from it (2026-12-10)
  const presetInfo = !empty ? presetOf(cat, st) : null;
  const presetDiff = presetInfo ? changedRows(summaryRows(cat, st, labelOf), summaryRows(cat, presetOnto(cat, st, presetInfo.preset), labelOf)) : null;
  const presetChanged = presetDiff ? [...new Set([...summaryRows(cat, st, labelOf), ...summaryRows(cat, presetOnto(cat, st, presetInfo!.preset), labelOf)].filter((r) => presetDiff.has(r.key)).map((r) => r.label || "Sentences"))] : [];
  const offPreset = !!presetInfo && !!presetDiff && presetDiff.size > 0;
  // a strand that reads sentences, an act without one: who does what where is missing (2026-12-10)
  const curStrand = strandById(cat, st.strandId);
  const missingSentence = !empty && curStrand?.usesContacts && !(st.contacts ?? []).length ? { suggest: suggestSentence() } : null;
  function suggestSentence(): { label: string; apply: () => void } | null {
    if (!curStrand || curStrand.sphere !== "DISPLAY" || !st.women.length) return null;
    const show = cat.contacts.actions.find((a) => a.name === "show");
    const region = curStrand.modifiers.find((m) => m.name === "Region");
    const chosen = region?.options.filter((o) => st.options.includes(o.id)).map((o) => o.name) ?? [];
    const names = chosen.flatMap((n) => (n === "Delta" ? ["Pussy", "Anus"] : [n]));
    const sites = names.flatMap((n) => { const x = cat.contacts.sites.find((y) => y.name === n); return x ? [x] : []; });
    if (!show || !sites.length) return null;
    const w = st.women[0]!;
    const add: CardContact[] = sites.map((x) => ({ actor: { contributionId: w }, target: { contributionId: w }, siteId: x.id, actionId: show.id, objectId: null, instrument: null, extraOptionIds: [] }));
    return { label: `${labelOf(w)} · show · ${sites.map((x) => x.name).join(" + ")}`, apply: () => update({ ...st, contacts: [...(st.contacts ?? []), ...add] }) };
  }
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

  /** The preset link saved with the act: kept (or found, an older act) while it still matches; dropped once it does not */
  const linkPreset = (s: CardState): CardState => {
    const info = presetOf(cat, s);
    if (!info) return { ...s, presetId: null };
    return { ...s, presetId: stateKey(presetOnto(cat, s, info.preset)) === stateKey(s) ? info.preset.id : null };
  };
  const updatePreset = () => {
    const info = presetOf(cat, st);
    if (!info) return;
    if (!confirm(`Write these settings into the preset “${info.preset.name}”? Acts already rated stay as they are — a preset is only a template.`)) return;
    const pp = toPresetPayload(cat, st);
    startTransition(async () => {
      const r = await updatePresetAction(info.preset.id, pp);
      if (!r.success) { toast.error(r.error ?? "Could not update the preset"); return; }
      setData((d) => (d ? { ...d, catalog: { ...d.catalog, presets: d.catalog.presets.map((p) => (p.id === info.preset.id ? { ...p, ...pp } : p)) } } : d));
      setCard({ ...st, presetId: info.preset.id });
      toast.success(`Preset “${info.preset.name}” updated — save the act to keep it linked`);
    });
  };
  const saveAsPreset = () => {
    const info = presetOf(cat, st);
    const name = prompt("Name of the new preset", info ? `${info.preset.name} · variant` : describeAct(cat, st).split(" · ").at(-1) ?? "");
    if (!name?.trim()) return;
    const pp = toPresetPayload(cat, st);
    const limits = suggestLimits(st);
    startTransition(async () => {
      const r = await createPresetAction({ name: name.trim(), aliases: [], description: null, ...pp, limits });
      if (!r.success || !r.id) { toast.error(r.error ?? "Could not save the preset"); return; }
      const created = { id: r.id, name: name.trim(), aliases: [], description: null, ...pp, limits };
      setData((d) => (d ? { ...d, catalog: { ...d.catalog, presets: [...d.catalog.presets, created] } } : d));
      const next = { ...st, presetId: r.id };
      setCard(next);
      toast.success(`Preset “${name.trim()}” saved`);
      if (editedAct || !multi) save(true, undefined, next);
    });
  };
  const save = (stay: boolean, after?: () => void, over?: CardState) => {
    // a state handed over (a preset just saved) is taken as it is; else the link follows whether it still matches
    const cur = over ?? linkPreset(st);
    if (empty) { toast.error("Choose who takes part first"); return; }
    if (multi && groupActs.length) {
      // the same act on several photos, changed together: only what changed is carried onto each (its own rest stays)
      const base = saved!;
      const befores = groupActs.map((a) => ({ id: a.id, mediaItemId: a.mediaItemId, state: fromRow(a) }));
      const inputs = befores.map((b) => ({ id: b.id, input: toInput(cat, normalise(cat, carryChanges(b.state, base, st)), sessionId, b.mediaItemId) }));
      startTransition(async () => {
        const r = await updatePhotoActsAction(inputs);
        if (!r.success) { toast.error(r.error); return; }
        setData((d) => (d ? { ...d, acts: [...d.acts.filter((a) => !r.acts.some((x) => x.id === a.id)), ...r.acts] } : d));
        onSaved?.();
        toast.success(`Changed on ${inputs.length} photos: ${describeAct(cat, st)}`, {
          action: { label: "Undo", onClick: () => startTransition(async () => {
            const u = await updatePhotoActsAction(befores.map((b) => ({ id: b.id, input: toInput(cat, b.state, sessionId, b.mediaItemId) })));
            if (u.success) setData((d) => (d ? { ...d, acts: [...d.acts.filter((a) => !u.acts.some((x) => x.id === a.id)), ...u.acts] } : d));
            onSaved?.();
          }) },
        });
        after?.();
      });
      return;
    }
    if (multi) {
      // never the same act twice on a photo: a photo that has it already is left out (2026-12-10)
      const key = stateKey(st);
      const has = new Set((data?.acts ?? []).filter((a) => a.mediaItemId && stateKey(normalise(cat, fromRow(a))) === key).map((a) => a.mediaItemId!));
      const targets = items.filter((x) => !has.has(x.id));
      if (!targets.length) { toast.info(`All ${items.length} photos have this act already`); return; }
      const inputs = targets.map((x) => toInput(cat, st, sessionId, x.id));
      startTransition(async () => {
        const r = await savePhotoActsAction(inputs);
        if (!r.success) { toast.error(r.error); return; }
        setData((d) => (d ? { ...d, acts: [...d.acts, ...r.acts] } : d));
        remember(st);
        onSaved?.();
        const made = r.acts.map((a) => a.id);
        toast.success(`Set on ${targets.length} photos: ${st.women.map(labelOf).join(" + ")} · ${describeAct(cat, st)}${has.size ? ` — ${has.size} had it already` : ""}`, {
          action: { label: "Undo", onClick: () => startTransition(async () => { await deletePhotoActsAction(made); setData((d) => (d ? { ...d, acts: d.acts.filter((a) => !made.includes(a.id)) } : d)); onSaved?.(); }) },
        });
        setIsSuggestion(true); // the same act stays ready for the next selection
      });
      return;
    }
    const input = toInput(cat, cur, sessionId, item.id);
    const before = editingId ? photoActs.find((a) => a.id === editingId) : null;
    startTransition(async () => {
      const r = await savePhotoActAction(editingId, input, { quiet });
      if (!r.success) { toast.error(r.error); return; }
      replaceAct(r.act);
      remember(cur);
      onSaved?.();
      const label = `${cur.women.map(labelOf).join(" + ")} · ${describeAct(cat, cur)}`;
      toast.success(`Set: ${label}`, {
        action: {
          label: "Undo",
          onClick: () => startTransition(async () => {
            if (before) { const u = await savePhotoActAction(before.id, toInput(cat, fromRow(before), sessionId, item.id), { quiet }); if (u.success) replaceAct(u.act); }
            else { await deletePhotoActAction(r.act.id, { quiet }); dropAct(r.act.id); }
            onSaved?.();
          }),
        },
      });
      if (before) {
        // a change to a saved act: it stays loaded (Save) or the next photo follows (Save & next)
        setEditingId(r.act.id);
        setCard(normalise(cat, fromRow(r.act)));
        refocus();
        if (after) after();
        else if (!stay && onNext) onNext();
        return;
      }
      setEditingId(null);
      if (after) { after(); return; }
      if (stay) { setCard({ ...fresh(cat), women: [] }); setIsSuggestion(false); setQpOpen(true); }
      else { setSuggestion(st); if (onNext) onNext(); else { setCard({ ...st }); setIsSuggestion(true); setCardOpen(false); } }
    });
  };
  /** The keys stay with the card after a button that disappears (the guard, a save) */
  const refocus = () => requestAnimationFrame(() => { if (!rootRef.current?.contains(document.activeElement)) rootRef.current?.focus({ preventScroll: true }); });
  const discard = () => { if (saved) setCard(saved); setPendingLeave(null); refocus(); };
  /** Leaving the act or the photo: at once, or after "Save / Discard" when there are unsaved changes */
  const leave = (go: () => void) => (dirty ? setPendingLeave(() => go) : go());
  const openAct = (a: (typeof photoActs)[number]) => leave(() => { setEditingId(a.id); setCard(normalise(cat, fromRow(a))); setIsSuggestion(false); setCardOpen(true); });
  const jump = (zone: SummaryZone | "signs") => rootRef.current?.querySelector(`[data-zone="${zone}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const removeGroup = () => {
    const befores = groupActs.map((a) => ({ mediaItemId: a.mediaItemId, state: fromRow(a) }));
    startTransition(async () => {
      const r = await deletePhotoActsAction(groupActs.map((a) => a.id));
      if (!r.success) { toast.error(r.error ?? "Could not delete"); return; }
      setData((d) => (d ? { ...d, acts: d.acts.filter((a) => !groupActs.some((g) => g.id === a.id)) } : d));
      onSaved?.();
      toast.success(`Deleted on ${befores.length} photos`, {
        action: { label: "Undo", onClick: () => startTransition(async () => {
          const u = await savePhotoActsAction(befores.map((b) => toInput(cat, b.state, sessionId, b.mediaItemId)));
          if (u.success) setData((d) => (d ? { ...d, acts: [...d.acts, ...u.acts] } : d));
          onSaved?.();
        }) },
      });
    });
  };
  const onKey = (e: React.KeyboardEvent) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault(); e.stopPropagation();
      if (editedAct && !dirty) { if (e.shiftKey && onNext) onNext(); return; }
      save(!e.shiftKey);
      return;
    }
    if (typing) return;
    if (e.key === "Escape" && (dirty || pendingLeave)) { e.preventDefault(); e.stopPropagation(); discard(); return; }
    if (e.key === "ArrowRight" && onNext) { e.preventDefault(); e.stopPropagation(); leave(onNext); return; }
    if (e.key === "ArrowLeft" && onPrev) { e.preventDefault(); e.stopPropagation(); leave(onPrev); return; }
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && photoActs.length > 1) {
      e.preventDefault(); e.stopPropagation();
      const i = photoActs.findIndex((a) => a.id === editingId);
      const next = photoActs[(i + (e.key === "ArrowDown" ? 1 : -1) + photoActs.length) % photoActs.length]!;
      openAct(next);
    }
  };
  const remove = () => {
    const act = photoActs.find((a) => a.id === editingId);
    if (!act) return;
    startTransition(async () => {
      const r = await deletePhotoActAction(act.id, { quiet });
      if (!r.success) { toast.error(r.error ?? "Could not delete"); return; }
      dropAct(act.id);
      onSaved?.();
      const rest = photoActs.filter((a) => a.id !== act.id);
      if (rest.length) { setEditingId(rest[0]!.id); setCard(normalise(cat, fromRow(rest[0]!))); }
      else { setEditingId(null); setCard({ ...fresh(cat), women: leads.length === 1 ? [leads[0]!.contributionId] : [] }); }
      toast.success("Act deleted", {
        action: { label: "Undo", onClick: () => startTransition(async () => { const u = await savePhotoActAction(null, toInput(cat, fromRow(act), sessionId, item.id), { quiet }); if (u.success) replaceAct(u.act); onSaved?.(); }) },
      });
    });
  };

  // ── pieces ──
  const toggleWoman = (c: string) => update({ ...st, women: st.women.includes(c) ? st.women.filter((x) => x !== c) : [...st.women, c] });
  const toggleMan = (n: number) => update({ ...st, men: st.men.includes(n) ? st.men.filter((x) => x !== n) : [...st.men, n].sort((a, b) => a - b) });
  const chosenFirst = [...st.women.map((c) => leads.find((l) => l.contributionId === c)).filter((l) => l !== undefined), ...leads.filter((l) => !st.women.includes(l.contributionId))];
  const signs = intensity.catalog.signs ?? [];

  return (
    <div ref={rootRef} tabIndex={-1} data-picker-focus onKeyDown={onKey} className="flex min-h-0 flex-col text-white outline-none" data-testid="rating-card">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* acts already on this photo — first, and the card below stays closed until one is chosen */}
        {rated && (
          <RatingCardRated cat={cat} acts={photoActs} max={ctx.max} labelOf={labelOf} editingId={cardOpen ? editingId : null} adding={cardOpen && !editingId}
            onEdit={(a) => { if (editingId !== a.id || !cardOpen) openAct(a); }}
            onAdd={() => leave(() => { setEditingId(null); setCard({ ...fresh(cat), women: leads.length === 1 ? [leads[0]!.contributionId] : [] }); setIsSuggestion(false); setQpOpen(true); setCardOpen(true); })}
            onNext={onNext ? () => leave(onNext) : undefined} />
        )}
        {multi && groupActs.length > 0 && (
          <p className="border-b border-white/10 bg-sky-400/10 px-3 py-2 text-[12px] text-sky-100" data-testid="group-edit">
            Changing the same act on <b>{groupActs.length} photos</b> — what you change here is carried onto each; the rest of each act stays.
          </p>
        )}

        {showCard && !empty && (
          <RatingCardQuickBar cat={cat} st={st} update={update} labelOf={labelOf} max={ctx.max}
            framing={framing && framing.itemId === item.id && framing.tags.length ? { tags: framing.tags, current: framing.current, onSet: setPhotoFraming } : null}
            values={preview.map((v) => ({ contributionId: v.contributionId, value: v.value, saved: editedAct?.participants.find((p) => p.contributionId === v.contributionId)?.value ?? null }))} />
        )}
        {showCard && !empty && (
          <RatingCardSummary rows={summaryRows(cat, st, labelOf)} changed={changedRows(summaryRows(cat, st, labelOf), saved ? summaryRows(cat, saved, labelOf) : null)}
            preset={presetInfo ? { name: presetInfo.preset.name, description: presetInfo.preset.description, changed: presetChanged } : null}
            missingSentence={missingSentence}
            signs={multi ? [] : st.women.flatMap((c) => { const xs = intensity.signsOn(item, c); return xs.length ? [{ label: labelOf(c), text: xs.map((x) => `${x.name} ${sgn(x.points)}`).join(" · ") }] : []; })}
            onJump={jump} />
        )}

        {showCard && <>
        {/* ① who takes part */}
        <div className={zone} data-zone="who">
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
              {qpOpen && (() => {
                // told apart (2026-12-10): what all picks share once, above; each pick its own parts and value
                const { common, own } = commonParts(slots.map((q) => pickParts(cat, q.state, labelOf)));
                return (
                  <>
                    {common.length > 0 && <p className="px-1 text-[10px] text-white/40">{common.join(" · ")}</p>}
                    {slots.map((q, i) => {
                      const vals = previewValues(cat, q.state, { cap: ctx.cap, extrasOf: () => 0, signsOf: () => 0, relationOf: () => 0 });
                      const parts = own[i] ?? [];
                      return (
                        <button key={q.key} type="button" onClick={() => { setCard(normalise(cat, q.state)); setIsSuggestion(false); setEditingId(null); setSlots((p) => p.map((x, j) => (j === i ? { ...x, used: Date.now() } : x))); }}
                          title={`Sets: ${pickParts(cat, q.state, labelOf).join(" · ")}`} data-testid="quick-pick"
                          className="flex w-full items-center gap-2 rounded-md border border-white/10 px-2 py-1 text-left text-[12px] hover:bg-white/5">
                          <span className="font-mono text-[10px] text-white/40">{i + 1}</span>
                          <span className="min-w-0 flex-1 truncate">{parts.length ? parts.join(" · ") : <span className="text-white/50">the same as above</span>}</span>
                          {vals.map((v) => <span key={v.contributionId} className="rounded px-1 font-mono text-[11px] text-black" style={{ background: intensityColor(v.value, ctx.max) }}>{fmt(v.value)}</span>)}
                        </button>
                      );
                    })}
                  </>
                );
              })()}
            </div>
          )}
          {empty && <p className="text-[11px] text-white/50">Choose who takes part — or take a quick pick. The rest of the card appears once someone is chosen.</p>}
        </div>

        {!empty && (
          <>
            <RatingCardBody cat={cat} st={st} update={update} labelOf={labelOf} max={ctx.max} cap={ctx.cap} isSuggestion={isSuggestion} />

            {/* signs (per woman on the photo) */}
            {signs.length > 0 && (
              <div className={zone} data-zone="signs">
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
            {preview.map((v) => {
              const was = editedAct?.participants.find((p) => p.contributionId === v.contributionId)?.value ?? null;
              const moved = was != null && Math.abs(was - v.value) > 0.01;
              return (
                <div key={v.contributionId} className="space-y-0.5">
                  <div className="grid grid-cols-[auto_auto_3rem_1fr] items-center gap-2" title={`${labelOf(v.contributionId)} ${ROLE_LABEL[v.role]} · ${v.parts.join(" · ")} = ${fmt(v.value)}`}>
                    <span className="text-[12px] font-semibold">{labelOf(v.contributionId)}</span>
                    {moved
                      ? <span className="font-mono text-[11px] text-white/55" data-testid="saved-value">saved <span className="line-through">{fmt(was)}</span> →</span>
                      : <span />}
                    <span className="rounded text-center font-mono text-[15px] text-black" style={{ background: intensityColor(v.value, ctx.max) }}>{fmt(v.value)}</span>
                    {!derivation && <span className="truncate font-mono text-[10px] text-white/50">{v.parts.slice(0, 3).join(" · ")}{v.parts.length > 3 ? ` · +${v.parts.length - 3} more` : ""}</span>}
                  </div>
                  {derivation && (
                    <ol className="ml-1 space-y-px border-l border-white/15 pl-2 font-mono text-[11px] text-white/75" aria-label={`How ${labelOf(v.contributionId)}'s value comes about`}>
                      {v.parts.map((p, i) => <li key={i}>{p}</li>)}
                      <li className="text-white">= {fmt(v.value)}{v.value >= ctx.cap ? " (capped)" : ""}</li>
                    </ol>
                  )}
                </div>
              );
            })}
            <button type="button" onClick={() => { const n = !derivation; setDerivation(n); try { localStorage.setItem("rating-card-derivation", n ? "1" : "0"); } catch { /* private window */ } }}
              aria-expanded={derivation} className="flex items-center gap-1 text-[10px] text-white/50 hover:text-white">
              <ChevronRight size={11} className={cn("transition-transform", derivation && "rotate-90")} aria-hidden="true" /> How the value comes about
            </button>
          </div>
          {pendingLeave && (
            <div role="alertdialog" aria-label="Unsaved changes" className="flex flex-wrap items-center gap-1.5 rounded-md border border-amber-400/60 bg-amber-400/10 px-2 py-1.5 text-[12px]" data-testid="unsaved-guard">
              <span className="min-w-0 flex-1 text-amber-100">Unsaved changes to this act</span>
              <button type="button" onClick={() => { const go = pendingLeave; setPendingLeave(null); save(true, go); }} disabled={pending} className="rounded-md bg-amber-300 px-2 py-1 font-semibold text-black hover:bg-amber-200">Save</button>
              <button type="button" onClick={() => { const go = pendingLeave; discard(); go(); }} className="rounded-md border border-white/25 px-2 py-1 hover:bg-white/10">Discard</button>
              <button type="button" onClick={() => { setPendingLeave(null); refocus(); }} className="rounded-md px-2 py-1 text-white/70 hover:bg-white/10">Stay</button>
            </div>
          )}
          {offPreset && !multi && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-violet-400/50 bg-violet-500/10 px-2 py-1.5 text-[12px]" data-testid="preset-differs">
              <span className="min-w-0 flex-1 text-violet-100">Differs from preset <b>{presetInfo!.preset.name}</b>{presetChanged.length ? ` — ${presetChanged.join(", ")}` : ""}. <span className="text-violet-200/70">Save alone unlinks it.</span></span>
              <button type="button" onClick={updatePreset} disabled={pending} title="Write these settings into the preset — acts already rated stay as they are" className="rounded-md border border-violet-300/60 px-2 py-1 hover:bg-violet-400/20">Update preset</button>
              <button type="button" onClick={saveAsPreset} disabled={pending} title="A new preset with these settings — this act is linked to it and saved" className="rounded-md border border-violet-300/60 px-2 py-1 hover:bg-violet-400/20">Save as new preset…</button>
            </div>
          )}
          {editedAct ? (
            <div className="flex flex-wrap items-center gap-1.5" data-testid="edit-actions">
              <span className="min-w-0 flex-1 truncate text-[11px] text-white/50">{dirty ? <span className="text-amber-200">changed — not saved yet</span> : multi ? `on ${groupActs.length} photos` : "saved"}</span>
              <button type="button" onClick={discard} disabled={pending || !dirty} title="Back to the saved act (Esc)" className="rounded-md px-2 py-1 text-[12px] text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-40">Discard</button>
              <button type="button" onClick={multi ? removeGroup : remove} disabled={pending} className="rounded-md border border-red-400/60 px-2 py-1 text-[12px] text-red-300 hover:bg-red-500/10">{multi ? `Delete on ${groupActs.length}` : "Delete"}</button>
              {multi ? (
                <button type="button" onClick={() => save(true)} disabled={pending || !dirty} className="rounded-md bg-sky-400 px-3 py-1 text-[12px] font-semibold text-black hover:bg-sky-300 disabled:opacity-40">
                  {pending ? <Loader2 size={13} className="animate-spin" /> : `Save on ${groupActs.length}`}
                </button>
              ) : <>
                <button type="button" onClick={() => save(true)} disabled={pending || !dirty} title="Saves and stays on the photo (Ctrl+Enter)" className="rounded-md border border-white/20 px-2 py-1 text-[12px] hover:bg-white/10 disabled:opacity-40">Save</button>
                <button type="button" onClick={() => (dirty ? save(false) : onNext?.())} disabled={pending || (!dirty && !onNext)} title={dirty ? "Saves and goes to the next photo (Ctrl+Shift+Enter)" : "The next photo (→)"} className="rounded-md bg-sky-400 px-3 py-1 text-[12px] font-semibold text-black hover:bg-sky-300 disabled:opacity-40 [@media(pointer:coarse)]:py-2">
                  {pending ? <Loader2 size={13} className="animate-spin" /> : dirty ? "Save & next" : "Next"}
                </button>
              </>}
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <span className="min-w-0 flex-1 truncate text-[11px] text-white/50">{isSuggestion ? "The previous photo's act — Set takes it" : describeAct(cat, st)}</span>
              {rated && <button type="button" onClick={() => { const first = photoActs[0]; if (first) openAct(first); else closeCard(); }} disabled={pending} title="Back to the saved acts — nothing is set" className="rounded-md px-2 py-1 text-[12px] text-white/60 hover:bg-white/10 hover:text-white">Cancel</button>}
              {!multi && <button type="button" onClick={() => save(true)} disabled={pending} title="Sets this act and stays on the photo for another act" className="rounded-md border border-white/20 px-2 py-1 text-[12px] hover:bg-white/10">Set &amp; stay</button>}
              <button type="button" onClick={() => save(false)} disabled={pending} title={multi ? `Sets this act on each of the ${items.length} photos — one act per photo` : "Sets the act and goes to the next photo"} className="rounded-md bg-sky-400 px-3 py-1 text-[12px] font-semibold text-black hover:bg-sky-300 [@media(pointer:coarse)]:py-2">
                {pending ? <Loader2 size={13} className="animate-spin" /> : multi ? `Set on ${items.length}` : "Set"}
              </button>
            </div>
          )}
          <p className="text-[10px] text-white/35">← → photo · ↑ ↓ act · Ctrl+Enter save · Ctrl+Shift+Enter save &amp; next · Esc discard</p>
        </div>
      )}
    </div>
  );
}

