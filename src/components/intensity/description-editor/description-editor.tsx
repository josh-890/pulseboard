"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { createPortal } from "react-dom";
import { Check, Link2, Loader2, RotateCcw, Workflow } from "lucide-react";
import { DETAILS_HINTS, DETAILS_SIZES, EXPOSURE_GRADES } from "@/lib/intensity-presentation";
import type { DerivedView, DescriptionDraft, DescriptionSuggestion, EditorData, EditorPerson, SceneSuggestionEntry, TemplateTarget } from "@/lib/services/description-editor-service";
import {
  createTemplateFromPhotoAction, toggleTemplateFavoriteAction, getDescriptionEditorAction, getSceneEditorAction, getTemplateEditorAction, previewDescriptionAction, previewSceneDescriptionAction,
  previewTemplateAction, saveDescriptionAction, saveSceneDescriptionAction, saveTemplateAction, getSceneSuggestionsAction,
} from "@/lib/actions/description-editor-actions";
import { DescriptionTransfer } from "./description-transfer";
import { assignPhotosToSceneAction } from "@/lib/actions/session-scene-actions";
import { intensityColor } from "@/lib/intensity";
import { cn } from "@/lib/utils";
import { DescriptionPill } from "./description-pill";
import { DescriptionScope } from "./description-scope";
import { DescriptionSceneList } from "./description-scene-list";
import { DetailsSizeIcon } from "@/components/intensity/details-size-icon";
import { DescriptionNewSentence } from "./description-new-sentence";
import { DescriptionSearch } from "./description-search";
import { DescriptionAroused } from "./description-aroused";
import { DescriptionMarks } from "./description-marks";
import { DescriptionCanvas } from "./description-canvas";
import { useDescriptionCanvasSlot } from "./description-canvas-slot";
import { DescriptionPropertyEditor } from "./description-property-editor";
import type { CanvasSelection } from "./description-graph";
import { applyTemplate, canonical, changedSentences, dissolveBlock, editState, emptyDraft, newBlockKey, removedCount, personDraft, personTone, personLabel, poseOf, portsOf, viewOf, withPerson } from "./description-model";

export type DescriptionEditorProps = {
  /** The photo described — or, with `templateId`, empty: the template mode (2026-12-15) */
  mediaItemId: string;
  templateId?: string;
  /** The Szene mode (S4d, 2026-12-15): a Szene's own description — sentences without a photo, some "sits" */
  scene?: { sessionId: string; sceneId: string };
  /** After a save: the page behind is read again when the panel closes */
  /** after a save: the templates the photo uses now (its blocks' links and its own) — the tile shows them at once */
  onSaved?: (info?: { templates: { id: string; name: string }[]; acts: { contributionId: string; value: number; act: string }[] }) => void;
  /** ←/→ in the empty search line */
  onPrev?: () => void;
  onNext?: () => void;
  /** Filled by the editor: leaving the photo asks it first while it holds unsaved changes (S4c) */
  navGuard?: { current: ((go: () => void) => void) | null };
  /** Marked photos (S4c): the transfer's targets and the viewer's order */
  marks?: { ids: string[]; order: string[]; toggle: () => void; clear: () => void };
};

/** A choice of the Photo zone (the user, 2026-12-15): set = filled + ✓, the default it counts as = dashed, the rest neutral */
const CHOICE = {
  set: "border-sky-400/70 bg-sky-400/25 font-semibold text-white",
  default: "border-dashed border-sky-400/60 bg-sky-400/[0.08] text-white/85",
  off: "border-white/15 text-white/70 hover:bg-white/10 hover:text-white",
} as const;
function ChoiceLabel({ state, children, note }: { state: keyof typeof CHOICE; children: ReactNode; note?: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      {state === "set" && <Check size={11} aria-hidden="true" />}
      {children}
      {state === "default" && <span className="text-[10px] font-normal text-white/50">· {note ?? "default"}</span>}
    </span>
  );
}
const fmt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const ROLE: Record<string, string> = { SELF: "herself", RECEIVES: "receives", GIVES: "gives", BOTH: "both" };

/** A zone of the panel: its own header, a faint tint, a clear edge — distinguishable at first glance (the user, 2026-12-14) */
function Zone({ title, hint, children, className, changed }: { title: string; hint?: string; children: ReactNode; className?: string; changed?: boolean }) {
  return (
    <section aria-label={title} className={cn("mx-2 mt-2 rounded-lg border border-white/10 bg-white/[0.03]", className)}>
      <header className="flex items-baseline gap-2 border-b border-white/10 px-2.5 py-1.5">
        <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/60">{title}</h3>
        {changed && <span className="text-[12px] text-amber-300" title="Changed — not saved yet" aria-label="changed">●</span>}
        {hint && <span className="truncate text-[11px] text-white/40">{hint}</span>}
      </header>
      <div className="space-y-2 p-2.5">{children}</div>
    </section>
  );
}

// The description editor (scene-description S4a, 2026-12-14 — plan ~/.claude/plans/be-my-senior-software-parallel-stallman.md):
// a photo is described by people (aroused, mood, abuse), sentences (arrow rows) and photo properties; the acts and
// their values are derived live below and pinned. Save writes the description; its acts replace the photo's.
/** Placeholder people of the template mode */
const placeholders = (women: number, men: number): EditorPerson[] => [
  ...Array.from({ length: Math.max(1, women) }, (_, i): EditorPerson => ({ ref: { w: `W${i + 1}` }, label: `W${i + 1}`, kind: "woman" })),
  ...Array.from({ length: men }, (_, i): EditorPerson => ({ ref: { m: i + 1 }, label: `M${i + 1}`, kind: "man" })),
];

export function DescriptionEditor({ mediaItemId, templateId, scene, onSaved, onPrev, onNext, navGuard, marks }: DescriptionEditorProps) {
  const isTemplate = !!templateId;
  const isScene = !!scene;
  const [targets, setTargets] = useState<TemplateTarget[]>([]);
  const [savedTargets, setSavedTargets] = useState("[]");
  const [data, setData] = useState<EditorData | null>(null);
  const [draft, setDraft] = useState<DescriptionDraft>(emptyDraft);
  // blocks collapsed by key (2026-12-16) — a view state, not stored
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const toggleBlock = (key: string) => setCollapsed((c) => { const n = new Set(c); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  // a block linked to a template: this photo as one of its favourites (photo mode, 2026-12-16)
  const favoriteOf = isTemplate || isScene || !data ? undefined : (templateId: string) => {
    const t = data.templates.find((x) => x.id === templateId);
    if (!t) return undefined;
    const on = t.favorites.includes(mediaItemId);
    return {
      on,
      onToggle: async () => {
        const r = await toggleTemplateFavoriteAction(templateId, mediaItemId);
        if (!r.success) { toast.error(r.error); return; }
        setData((d) => d && { ...d, templates: d.templates.map((x) => (x.id === templateId ? { ...x, favorites: r.data.favorite ? [...x.favorites, mediaItemId] : x.favorites.filter((m) => m !== mediaItemId) } : x)) });
        toast.success(r.data.favorite ? `A favourite of “${t.name}”` : `No longer a favourite of “${t.name}”`);
      },
    };
  };
  // a block kept as a template (photo mode): its sentences, the people they name, the block itself
  const saveBlockTemplate = isTemplate || isScene ? undefined : async (key: string) => {
    const block = (draft.blocks ?? []).find((b) => b.key === key);
    const name = prompt("Name of the template", block?.name ?? "");
    if (!name?.trim()) return;
    const sentences = draft.sentences.filter((x) => x.block === key);
    const refs = new Set(sentences.flatMap((x) => [x.from, x.to]).map((r) => JSON.stringify(r)));
    const sub: DescriptionDraft = { ...emptyDraft(), sentences, blocks: block ? [block] : [], persons: draft.persons.filter((p) => refs.has(JSON.stringify(p.ref))) };
    const r = await createTemplateFromPhotoAction(mediaItemId, sub, name, key);
    // the origin block is linked to the new template (stored right away when the block is saved; the draft too)
    if (r.success) {
      setDraft((d) => ({ ...d, blocks: (d.blocks ?? []).map((b) => (b.key === key ? { ...b, templateId: r.data.id } : b)) }));
      // the new template joins the editor's list (its star, the search) — the draft stays as it is
      const fresh = await getDescriptionEditorAction(mediaItemId);
      if (fresh.success) setData((d) => (d ? { ...d, templates: fresh.data.templates } : d));
    }
    if (r.success) toast.success(`Template “${name}” saved`, { action: { label: "Open", onClick: () => window.open(`/settings/catalogs/intensity/templates/${r.data.id}`, "_blank") } });
    else toast.error(r.error);
  };
  const [saved, setSaved] = useState<string>(JSON.stringify(emptyDraft()));
  const [view, setView] = useState<DerivedView | null>(null);
  const [described, setDescribed] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"load" | "preview" | "save" | null>("load");
  const seq = useRef(0);
  // S4c (2026-12-15): the suggestion — the nearest earlier described photo of the same Szene; `baseline` is what the
  // photo opened with (its own description, or the suggestion): leaving asks only when the draft differs from it
  const [suggestion, setSuggestion] = useState<DescriptionSuggestion | null>(null);
  const [fromSuggestion, setFromSuggestion] = useState(false);
  const [baseline, setBaseline] = useState<string>(JSON.stringify(emptyDraft()));
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);
  const [transferring, setTransferring] = useState(false);
  // the viewer's order: the Szene's suggestions are ranked by their nearness in it, before or after (2026-12-16)
  const order = useMemo(() => marks?.order ?? [], [marks?.order]);
  const earlierKey = order.join(",");
  const [sceneEntries, setSceneEntries] = useState<SceneSuggestionEntry[]>([]);
  const [activeEntry, setActiveEntry] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setBusy("load");
    setView(null);
    Promise.all([
      templateId ? getTemplateEditorAction(templateId) : scene ? getSceneEditorAction(scene.sessionId, scene.sceneId) : getDescriptionEditorAction(mediaItemId),
      templateId || scene ? Promise.resolve({ success: true as const, data: null }) : getSceneSuggestionsAction(mediaItemId, order),
    ]).then(([r, sg]) => {
      if (!alive) return;
      if (!r.success) { setError(r.error); setBusy(null); return; }
      setTargets(r.data.template?.targets ?? []);
      setSavedTargets(JSON.stringify(r.data.template?.targets ?? []));
      const own = r.data.draft;
      const sug = sg.success && sg.data ? sg.data.auto : null;
      setSceneEntries(sg.success && sg.data ? sg.data.entries : []);
      setActiveEntry(!own && sg.success && sg.data?.entries[0] ? sg.data.entries[0].key : null);
      const d = own ?? sug?.draft ?? emptyDraft();
      setData(r.data);
      setSuggestion(sug);
      setFromSuggestion(!own && !!sug);
      setDraft(d);
      setBaseline(JSON.stringify(d));
      setSaved(JSON.stringify(own ?? emptyDraft()));
      setDescribed(!!own);
      setSavedAt(r.data.savedAt ?? null);
      setError(null);
      setBusy(null);
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the earlier photos' key stands for the list
  }, [mediaItemId, templateId, scene?.sceneId, earlierKey]);

  // the derived acts, live: a preview written and rolled back on the server, debounced
  const key = JSON.stringify(draft);
  useEffect(() => {
    if (!data) return;
    const n = ++seq.current;
    const t = setTimeout(() => {
      setBusy((b) => b ?? "preview");
      (templateId ? previewTemplateAction(draft) : scene ? previewSceneDescriptionAction(scene.sessionId, scene.sceneId, draft) : previewDescriptionAction(mediaItemId, draft)).then((r) => {
        if (n !== seq.current) return;
        if (r.success) setView(r.data); else setError(r.error);
        setBusy((b) => (b === "preview" ? null : b));
      });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the draft's key stands for the draft
  }, [key, data, mediaItemId, templateId, scene?.sceneId]);

  const dirty = key !== saved || (isTemplate && JSON.stringify(targets) !== savedTargets);
  const changed = key !== baseline;
  // the editor's state at a glance (2026-12-16): suggested (ghost) · unsaved (amber, ● per change) · saved (green)
  const savedDraft = useMemo(() => JSON.parse(saved) as DescriptionDraft, [saved]);
  const state = editState({ dirty, described, fromSuggestion, untouched: !changed });
  const changedIdx = state === "unsaved" ? changedSentences(draft, savedDraft) : new Set<number>();
  const removed = state === "unsaved" ? removedCount(draft, savedDraft) : 0;
  const peopleChanged = state === "unsaved" && JSON.stringify(draft.persons) !== JSON.stringify(savedDraft.persons);
  const photoChanged = state === "unsaved" && JSON.stringify([draft.focus, draft.exposure, draft.details, draft.publicId]) !== JSON.stringify([savedDraft.focus, savedDraft.exposure, savedDraft.details, savedDraft.publicId]);
  const nChanges = changedIdx.size + removed + (peopleChanged ? 1 : 0) + (photoChanged ? 1 : 0);
  const mark = (index: number): "ghost" | "changed" | null => (state === "suggested" ? "ghost" : changedIdx.has(index) ? "changed" : null);
  const save = useCallback(async (): Promise<boolean> => {
    setBusy("save");
    if (templateId) {
      const r = await saveTemplateAction(templateId, { draft, targets });
      setBusy(null);
      if (!r.success) { toast.error(r.error); return false; }
      setSaved(JSON.stringify(draft));
      setBaseline(JSON.stringify(draft));
      setSavedTargets(JSON.stringify(targets));
      toast.success("Template saved");
      return true;
    }
    const r = scene ? await saveSceneDescriptionAction(scene.sessionId, scene.sceneId, draft) : await saveDescriptionAction(mediaItemId, draft);
    setBusy(null);
    if (!r.success) { toast.error(r.error); return false; }
    setView(r.data);
    setSaved(JSON.stringify(draft));
    setBaseline(JSON.stringify(draft));
    setDescribed(true);
    setSavedAt(new Date().toISOString());
    setFromSuggestion(false);
    {
      const ids = [...new Set([...(draft.blocks ?? []).map((b) => b.templateId), data?.descriptionTemplateId].filter((x): x is string => !!x))];
      onSaved?.({
        templates: ids.map((id) => ({ id, name: data?.templates.find((t) => t.id === id)?.name ?? "template" })),
        // the values just derived — the tile's pill shows them at once, as the rating card's do
        acts: r.data.acts.flatMap((a) => a.women.map((w) => ({ contributionId: w.w, value: w.value, act: a.step ? `${a.strand} ${a.step}` : a.strand }))),
      });
    }
    toast.success("Description saved — its acts replace the photo's");
    return true;
  }, [mediaItemId, templateId, scene, draft, targets, onSaved, data]);

  // leaving the photo (arrows, filmstrip, closing the panel) asks while the draft differs from what it opened with
  const leaveRef = useRef<(go: () => void) => void>((go) => go());
  leaveRef.current = (go) => (changed ? setPendingLeave(() => go) : go());
  useEffect(() => {
    if (!navGuard) return;
    navGuard.current = (go) => leaveRef.current(go);
    return () => { navGuard.current = null; };
  }, [navGuard]);
  const guardedPrev = onPrev && (() => leaveRef.current(onPrev));
  const guardedNext = onNext && (() => leaveRef.current(onNext));
  /** ⏎ in the empty search line: save what is shown (a suggestion too), then the next photo */
  const saveAndNext = async () => {
    if (dirty && !(await save())) return;
    onNext?.();
  };
  /** moves this photo to another Szene (or a new one): its people, frames and what sits change — the draft stays */
  const moveToScene = async (sceneId: string) => {
    if (!data?.sessionId || !mediaItemId) return;
    const r = await assignPhotosToSceneAction(data.sessionId, [mediaItemId], sceneId);
    if (!r.success) { toast.error(r.error); return; }
    const fresh = await getDescriptionEditorAction(mediaItemId);
    if (fresh.success) setData(fresh.data);
    toast.success(`Moved to Szene ${fresh.success ? fresh.data.inherited.sceneNumber : ""}`);
    onSaved?.();
  };
  const useSuggestion = () => { if (suggestion) { setDraft(suggestion.draft); setFromSuggestion(true); } };

  const women = useMemo(() => (data?.people ?? []).filter((p) => p.kind === "woman"), [data]);
  // the node view (S6b, 2026-12-16): the lightbox's place between the panel and the photo, g / Alt+G
  const canvasSlot = useDescriptionCanvasSlot();
  // the sentence chain started from a man's row ("+ acts on …")
  const [chainFrom, setChainFrom] = useState<{ ref: EditorPerson["ref"]; n: number } | null>(null);
  // what is selected on the canvas — its properties in the Property Editor (S6c)
  const [selectedRaw, setSelected] = useState<CanvasSelection | null>(null);
  const labelOfW = (w: string) => personLabel(data!, { w }, true);

  if (error && !data) return <p className="p-3 text-[12px] text-red-300">{error}</p>;
  if (!data) return <p className="flex items-center gap-2 p-3 text-[12px] text-white/60"><Loader2 size={13} className="animate-spin" aria-hidden="true" /> Loading the description…</p>;

  /** her card (People zone) — also the Property Editor of her block on the canvas (S6c) */
  const womanCard = (p: EditorPerson) => {
    const ref = p.ref as { w: string };
    const pd = personDraft(draft, ref);
    const inheritedMood = data.inherited.moods[ref.w];
    return (
      <li key={ref.w} className="flex flex-wrap items-center gap-1 rounded-md border border-white/10 bg-black/10 p-1.5" data-testid={`description-person-${ref.w}`}>
        <span className="mr-1 inline-flex min-w-0 items-center gap-1.5 truncate text-[12px] font-medium text-white">
          <span aria-hidden="true" className={cn("h-2.5 w-2.5 shrink-0 rounded-full", personTone(data, p.ref).dot)} />{p.label}
        </span>
        <DescriptionAroused aroused={pd.aroused} visibleSigns={pd.visibleSigns} who={p.label}
          onChange={(aroused, visibleSigns) => setDraft(withPerson(draft, { ...pd, aroused, visibleSigns: aroused && visibleSigns }))} />
        <DescriptionPill label={`Mood of ${p.label}`} options={data.moods.map((m) => ({ id: m.id, label: m.name }))} value={pd.moodId} clearable
          onChange={(moodId) => setDraft(withPerson(draft, { ...pd, moodId }))} tone={pd.moodId ? "detail" : "muted"}>
          {pd.moodId ? data.moods.find((m) => m.id === pd.moodId)?.name : inheritedMood ? `${inheritedMood} (Szene)` : "+ mood"}
        </DescriptionPill>
        <DescriptionPill label={`Abuse on ${p.label}`} options={data.abuseSteps.map((s) => ({ id: s.id, label: `${s.code} ${s.name}`, group: s.strand }))} value={pd.abuseStepId} clearable
          onChange={(abuseStepId) => setDraft(withPerson(draft, { ...pd, abuseStepId }))} tone={pd.abuseStepId ? "detail" : "muted"}>
          {pd.abuseStepId ? data.abuseSteps.find((s) => s.id === pd.abuseStepId)?.code : "+ abuse"}
        </DescriptionPill>
        <DescriptionMarks data={data} person={pd} inherited={data.inherited.marks[ref.w] ?? []} who={p.label} onChange={(next) => setDraft(withPerson(draft, next))} />
        {(() => {
          // her pose and view come from the photo's tags (a hint, no points) — set them with the tags
          const pose = poseOf(data, ref.w), view = viewOf(data, ref.w);
          if (!pose && !view.length) return null;
          const tags = data.photoTags.filter((t) => !t.women || t.women.includes(ref.w)).map((t) => `${t.group}: ${t.name}`).join(" · ");
          return (
            <DescriptionPill label={`Pose of ${p.label}`} title={`From the photo's tags — ${tags}`} tone="muted" className="border-solid">
              {[pose?.name, ...view.map((v) => v.replace(/-/g, " "))].filter(Boolean).join(" · ")}
            </DescriptionPill>
          );
        })()}
        {/* her subsystem (2026-12-16): what she shows, her inner arrows, what sits on her — and her blocks */}
        <DescriptionScope data={data} draft={draft} setDraft={setDraft} home={ref.w} sitsToggle={isScene}
          collapsed={collapsed} onToggle={toggleBlock} onSaveTemplate={saveBlockTemplate} favoriteOf={favoriteOf} mark={mark} />
      </li>
    );
  };

  // a selection that no longer exists (its sentence removed) is dropped
  const selected = selectedRaw && (selectedRaw.kind !== "verb" || selectedRaw.index < draft.sentences.length) && (selectedRaw.kind !== "template" || (draft.blocks ?? []).some((b) => b.key === selectedRaw.key)) ? selectedRaw : null;
  const removeSelected = (sel: CanvasSelection) => {
    if (sel.kind === "verb") setDraft({ ...draft, sentences: draft.sentences.filter((_, k) => k !== sel.index) });
    if (sel.kind === "template") setDraft(dissolveBlock(draft, sel.key, true));
    setSelected(null);
  };
  const focusOptions = women.flatMap((p) => portsOf(data, p.ref).map((port) => ({ id: JSON.stringify({ w: (p.ref as { w: string }).w, siteId: port.id }), label: `${port.name}`, group: p.label })));

  return (
    <div className="relative flex h-full flex-col" data-testid="description-editor" onKeyDown={(e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); if (dirty) void save(); }
      if (e.altKey && (e.key === "g" || e.key === "G" || e.code === "KeyG") && canvasSlot) { e.preventDefault(); canvasSlot.toggle(); }
    }}>
      {canvasSlot && !isTemplate && !isScene && (
        <div className="flex shrink-0 justify-end px-2 pt-1.5">
          <button type="button" onClick={canvasSlot.toggle} aria-pressed={canvasSlot.open} data-testid="description-canvas-toggle"
            title="The description as blocks and lines, between this panel and the photo (g · Alt+G)"
            className={cn("inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] transition-colors duration-150", canvasSlot.open ? "border-sky-300/70 bg-sky-500/25 text-white" : "border-white/20 text-white/70 hover:bg-white/10 hover:text-white")}>
            <Workflow size={12} aria-hidden="true" /> Blocks
          </button>
        </div>
      )}
      {canvasSlot?.open && canvasSlot.el && !isTemplate && !isScene && createPortal(
        <DescriptionCanvas data={data} draft={draft} view={view} changed={changedIdx} ghost={state === "suggested"}
          selected={selected} onSelect={setSelected} onRemove={removeSelected}
          onAdd={(s) => { const next = [...draft.sentences, canonical(data, s)]; setDraft({ ...draft, sentences: next }); setSelected({ kind: "verb", index: next.length - 1 }); }} />,
        canvasSlot.el,
      )}
      <div className="shrink-0 px-2 pt-2">
        <DescriptionSearch data={data} onPrev={guardedPrev} onNext={guardedNext} onEnterEmpty={() => void saveAndNext()} onMark={marks?.toggle}
          onTemplate={(t) => { const r = applyTemplate(data, draft, t); if ("missing" in r) toast.error(r.missing); else { setDraft(r.draft); toast.success(`${t.name} inserted`); } }}
          onAdd={(s) => setDraft({ ...draft, sentences: [...draft.sentences, canonical(data, s)] })} />
      </div>
      {selected && canvasSlot?.open && (
        <DescriptionPropertyEditor data={data} draft={draft} setDraft={setDraft} selected={selected} onClose={() => setSelected(null)} mark={mark}
          renderWoman={(w) => { const p = women.find((x) => (x.ref as { w: string }).w === w); return p ? womanCard(p) : null; }} />
      )}
      <div className={cn("min-h-0 flex-1 overflow-y-auto border-l-4 pb-2 transition-colors duration-200",
        state === "suggested" ? "border-dashed border-sky-300" : state === "unsaved" ? "border-amber-300" : state === "saved" ? "border-emerald-400" : "border-transparent")}>
        <div data-testid="description-state" data-state={state} className={cn("mx-2 mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border px-2.5 py-1.5 text-[11px]",
          // strong on the dark panel (the user, 2026-12-16): saturated borders, a clear tint, light text
          state === "suggested" ? "border-2 border-dashed border-sky-300 bg-sky-500/30 text-sky-50"
            : state === "unsaved" ? "border-2 border-amber-300 bg-amber-500/35 text-amber-50"
              : state === "saved" ? "border-2 border-emerald-300 bg-emerald-500/30 text-emerald-50" : "border-white/20 bg-white/[0.06] text-white/70")}>
          {/* the state first, at a glance (2026-12-16) */}
          <b className="font-semibold uppercase tracking-wide">
            {state === "suggested" ? "Suggested — not saved" : state === "unsaved" ? `● Unsaved · ${nChanges || "some"} change${nChanges === 1 ? "" : "s"}` : state === "saved" ? `✓ Saved${savedAt ? ` ${new Date(savedAt).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : ""}` : "Not described yet"}
          </b>
          {isScene ? <span className="opacity-80">Szene {data.inherited.sceneNumber} · its own description — no photo; ☑ sits = on every photo of the Szene</span> : isTemplate
            ? <span className="opacity-80">Template · <b className="font-semibold">{data.template?.name}</b> · placeholders W1 … / M1 …</span>
            : (
              // the photo's Szene — and moving it to another (2026-12-16: the user rates in the set view, where a photo left
              // in the wrong Szene went unnoticed)
              <DescriptionPill label="The photo's Szene" tone="muted" className="border-current/40 text-inherit" value={null}
                title={`Szene ${data.inherited.sceneNumber} — move this photo to another Szene`}
                options={[
                  ...(data.scenes ?? []).filter((x) => x.id !== data.sceneId && !(x.number === data.inherited.sceneNumber)).map((x) => ({ id: x.id, label: `→ Szene ${x.number}${x.name ? ` · ${x.name}` : ""}` })),
                  { id: "new", label: "→ a new Szene" },
                ]}
                onChange={(id) => { if (id) void moveToScene(id); }}>
                Szene {data.inherited.sceneNumber}{(data.scenes ?? []).find((x) => x.number === data.inherited.sceneNumber)?.name ? ` · ${(data.scenes ?? []).find((x) => x.number === data.inherited.sceneNumber)!.name}` : ""} ▾
              </DescriptionPill>
            )}
          {state === "unsaved" && <span className="opacity-80">Ctrl+S saves</span>}
          {fromSuggestion && suggestion && (
            <span data-testid="description-suggested">
              from <b className="font-semibold">{suggestion.fileName}</b>{state === "suggested" ? " · ⏎ accept + next" : ""}
              <button type="button" onClick={() => { setDraft(emptyDraft()); setFromSuggestion(false); }} className="ml-1.5 rounded px-1 opacity-70 hover:bg-white/10 hover:opacity-100">clear</button>
            </span>
          )}
          {!fromSuggestion && suggestion && (
            <button type="button" onClick={useSuggestion} title={`The description of ${suggestion.fileName} (nearest earlier described photo of this Szene)`}
              className="ml-auto rounded border border-sky-400/40 px-1.5 text-sky-200 hover:bg-sky-400/15">Suggest from {suggestion.fileName}</button>
          )}
        </div>
        {/* the templates this photo uses (2026-12-16 — violet + 🔗 = a template): its blocks' links and its own */}
        {!isTemplate && (() => {
          const ids = [...new Set([...(draft.blocks ?? []).map((b) => b.templateId), data.descriptionTemplateId].filter((x): x is string => !!x))];
          const used = ids.map((id) => ({ id, name: data.templates.find((t) => t.id === id)?.name ?? "template" }));
          if (!used.length) return null;
          return (
            <div className="mx-2 mt-1.5 flex flex-wrap items-center gap-1 rounded-md border-2 border-violet-400/70 bg-violet-500/25 px-2 py-1 text-[11px] text-violet-50" data-testid="description-templates">
              <Link2 size={12} aria-hidden="true" />
              <b className="font-semibold uppercase tracking-wide">Template{used.length > 1 ? "s" : ""}</b>
              {used.map((t) => (
                <a key={t.id} href={`/settings/catalogs/intensity/templates/${t.id}`} target="_blank" rel="noreferrer" title={`Open ${t.name} — its page, its photos`}
                  className="rounded bg-violet-600 px-1.5 font-semibold text-white hover:bg-violet-500">{t.name}</a>
              ))}
            </div>
          );
        })()}
        {!isTemplate && !isScene && (
          <DescriptionSceneList data={data} entries={sceneEntries} activeKey={fromSuggestion ? activeEntry : null}
            onSuggest={(e) => {
              // shown as the suggestion: a ghost on an undescribed photo, a change on a described one
              setDraft(e.draft); setActiveEntry(e.key);
              setSuggestion({ fromMediaItemId: e.fromMediaItemId, fileName: e.fileName, draft: e.draft, values: [] });
              setFromSuggestion(true);
              if (!described) setBaseline(JSON.stringify(e.draft));
            }}
            onAdd={(e) => {
              // its sentences and blocks join this description (fresh block keys)
              const keys = new Map((e.draft.blocks ?? []).map((b) => [b.key, newBlockKey()]));
              setDraft({ ...draft, blocks: [...(draft.blocks ?? []), ...(e.draft.blocks ?? []).map((b) => ({ ...b, key: keys.get(b.key)! }))],
                sentences: [...draft.sentences, ...e.draft.sentences.map((s) => ({ ...s, block: s.block ? keys.get(s.block) ?? null : null }))] });
              toast.success(`Added from ${e.fileName}`);
            }} />
        )}
        {pendingLeave && (
          <div role="alertdialog" aria-label="Unsaved description" className="mx-2 mt-2 flex flex-wrap items-center gap-1.5 rounded-md border border-amber-400/60 bg-amber-400/10 px-2 py-1.5 text-[12px]" data-testid="unsaved-guard">
            <span className="min-w-0 flex-1 text-amber-100">Unsaved description</span>
            <button type="button" autoFocus onClick={async () => { const go = pendingLeave; setPendingLeave(null); if (await save()) go(); }} className="rounded-md bg-amber-300 px-2 py-1 font-semibold text-black hover:bg-amber-200">Save</button>
            <button type="button" onClick={() => { const go = pendingLeave; setPendingLeave(null); go(); }} className="rounded-md border border-white/25 px-2 py-1 hover:bg-white/10">Discard</button>
            <button type="button" onClick={() => setPendingLeave(null)} className="rounded-md px-2 py-1 text-white/70 hover:bg-white/10">Stay</button>
          </div>
        )}

        <Zone title="People" hint="aroused · mood · abuse · marks · pose · what she shows" changed={peopleChanged}>
          {women.length === 0 && <p className="text-[12px] italic text-white/50">No woman in this session.</p>}
          {isTemplate && (
            <div className="flex flex-wrap items-center gap-1 text-[11px] text-white/55" data-testid="template-people">
              placeholders: {data.people.map((p) => p.label).join(" · ")}
              {(["woman", "man"] as const).map((k) => (
                <button key={k} type="button" className="rounded border border-white/20 px-1.5 text-white/70 hover:bg-white/10 hover:text-white"
                  onClick={() => {
                    const w = data.people.filter((p) => p.kind === "woman").length, m = data.people.filter((p) => p.kind === "man").length;
                    setData({ ...data, people: placeholders(w + (k === "woman" ? 1 : 0), m + (k === "man" ? 1 : 0)) });
                  }}>+ {k}</button>
              ))}
            </div>
          )}
          <ul className="space-y-1.5">
            {women.map((p) => womanCard(p))}
            {/* the men on the photo (2026-12-16): no interpretations of theirs — a row to see them and to start what they do */}
            {data.people.filter((p) => p.kind === "man").map((p) => (
              <li key={personLabel(data, p.ref, true)} className="flex items-center gap-1.5 rounded-md border border-white/10 bg-black/10 px-1.5 py-1" data-testid={`description-man-${"m" in p.ref ? p.ref.m : ""}`}>
                <span aria-hidden="true" className={cn("h-2.5 w-2.5 shrink-0 rounded-full", personTone(data, p.ref).dot)} />
                <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-white">{p.label}</span>
                <button type="button" onClick={() => setChainFrom((c) => ({ ref: p.ref, n: (c?.n ?? 0) + 1 }))}
                  className="rounded border border-white/20 px-1.5 text-[11px] text-white/75 hover:bg-white/10 hover:text-white" title={`Start a sentence: ${p.label} · with what → does → to whom → where`}>
                  + acts on …
                </button>
              </li>
            ))}
          </ul>
        </Zone>

        <Zone title="Between people" hint="what connects two people: who · with · does ──▶ whom · where">
          <DescriptionScope data={data} draft={draft} setDraft={setDraft} home={null} sitsToggle={isScene}
            collapsed={collapsed} onToggle={toggleBlock} onSaveTemplate={saveBlockTemplate} favoriteOf={favoriteOf} mark={mark} />
          {data.inherited.sits.map((x) => {
            const off = draft.sitsOff.includes(x.id);
            return (
              <p key={x.id} className="flex items-center gap-2 text-[12px] text-white/60">
                <span className={cn("rounded-full border border-amber-300/40 px-2 py-0.5", off && "line-through opacity-50")}>{x.text} · sits (Szene)</span>
                <button type="button" className="text-[11px] text-white/45 hover:text-white" onClick={() => setDraft({ ...draft, sitsOff: off ? draft.sitsOff.filter((y) => y !== x.id) : [...draft.sitsOff, x.id] })}>
                  {off ? "on here" : "off here"}
                </button>
              </p>
            );
          })}
          <DescriptionNewSentence key={chainFrom ? `from-${chainFrom.n}` : "chain"} data={data} startFrom={chainFrom?.ref ?? null}
            onAdd={(s) => { setDraft({ ...draft, sentences: [...draft.sentences, canonical(data, s)] }); setChainFrom(null); }} />
        </Zone>

        {!isScene && (<>
        <Zone title="Photo" hint="focus · exposure · details · public" changed={photoChanged}>
          {draft.addTagIds && draft.addTagIds.length > 0 && (
            <p className="flex flex-wrap items-center gap-1 text-[11px] text-white/60" data-testid="description-add-tags">
              <span className="w-14 text-white/45">tags</span>
              {data.templates.flatMap((t) => t.tagIds.map((id, i) => [id, t.tagNames[i]] as const)).filter(([id], i, all) => draft.addTagIds!.includes(id) && all.findIndex(([x]) => x === id) === i).map(([id, name]) => (
                <span key={id} className="inline-flex items-center gap-1 rounded-full border border-emerald-300/40 bg-emerald-400/10 px-2 py-0.5 text-emerald-100">
                  + {name}
                  <button type="button" aria-label={`Do not set ${name}`} onClick={() => setDraft({ ...draft, addTagIds: draft.addTagIds!.filter((x) => x !== id) })} className="text-white/50 hover:text-white">×</button>
                </span>
              ))}
              <span className="text-white/40">set on save</span>
            </p>
          )}
          {(() => {
            // what an unset pair counts as: the default of the strands this photo derives (Clear × M unless a strand says otherwise)
            const derived = new Set((view?.acts ?? []).map((a) => a.strand));
            const pairs = data.presentationDefaults.filter((d) => !derived.size || derived.has(d.strand));
            const most = (k: "exposure" | "details", fallback: number) => {
              const n = new Map<number, number>();
              for (const d of pairs) n.set(d[k], (n.get(d[k]) ?? 0) + 1);
              return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? fallback;
            };
            const defExposure = most("exposure", 1), defDetails = most("details", 3);
            const odd = (k: "exposure" | "details", def: number, names: readonly string[]) =>
              pairs.filter((d) => d[k] !== def).map((d) => `${d.strand}: ${names[d[k]]}`).join(", ");
            const row = (label: string, names: readonly string[], value: number | null, def: number, set: (v: number | null) => void, hints?: readonly string[], k?: "exposure" | "details", icon?: (i: number) => ReactNode) => {
              const others = k ? odd(k, def, names) : "";
              return (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="w-14 text-[11px] text-white/45">{label}</span>
                  {names.map((x, i) => {
                    const state = value === i ? "set" : value == null && i === def ? "default" : "off";
                    return (
                      <button key={x} type="button" aria-pressed={value === i} aria-label={icon ? x : undefined} onClick={() => set(value === i ? null : i)}
                        title={[icon ? x : null, hints?.[i], state === "default" ? `Not set — counts as ${x}${others ? ` (other strands: ${others})` : ""}` : state === "set" ? "Set — click to go back to the default" : ""].filter(Boolean).join(" · ") || undefined}
                        className={cn("rounded-md border px-1.5 py-0.5 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60", CHOICE[state])}>
                        <ChoiceLabel state={state}>{icon ? icon(i) : x}</ChoiceLabel>
                      </button>
                    );
                  })}
                </div>
              );
            };
            const focusSet = !!draft.focus, publicSet = !!draft.publicId;
            return (
              <>
                <div className="flex flex-wrap items-center gap-1">
                  <span className="w-14 text-[11px] text-white/45">focus</span>
                  <DescriptionPill label="Focus" options={focusOptions} value={draft.focus ? JSON.stringify(draft.focus) : null} clearable
                    onChange={(id) => setDraft({ ...draft, focus: id ? (JSON.parse(id) as DescriptionDraft["focus"]) : null })}
                    title={focusSet ? "Set" : "Not set — the whole picture"} className={focusSet ? CHOICE.set : CHOICE.default}>
                    <ChoiceLabel state={focusSet ? "set" : "default"}>
                      {draft.focus ? `${labelOfW(draft.focus.w)} · ${data.ports.find((p) => p.id === draft.focus!.siteId)?.name}` : "the whole picture"}
                    </ChoiceLabel>
                  </DescriptionPill>
                </div>
                {row("exposure", EXPOSURE_GRADES, draft.exposure, defExposure, (exposure) => setDraft({ ...draft, exposure }), undefined, "exposure")}
                {/* the Details sizes as the user's sketch icons (2026-12-16) — the name stays the tooltip and the label */}
                {row("details", DETAILS_SIZES, draft.details, defDetails, (details) => setDraft({ ...draft, details }), DETAILS_HINTS, "details", (i) => <DetailsSizeIcon size={i} className="h-5 w-5" />)}
                {!isTemplate && <div className="flex flex-wrap items-center gap-1">
                  <span className="w-14 text-[11px] text-white/45">public</span>
                  <DescriptionPill label="Public" options={data.publicGrades.map((g) => ({ id: g.id, label: `${g.name} (${g.points})` }))} value={draft.publicId} clearable
                    onChange={(publicId) => setDraft({ ...draft, publicId })}
                    title={publicSet ? "Set on this photo" : data.inherited.publicName ? `Not set — the ${data.inherited.publicFrom}'s` : "Not said anywhere"}
                    className={publicSet ? CHOICE.set : data.inherited.publicName ? CHOICE.default : undefined} tone={publicSet || data.inherited.publicName ? "detail" : "muted"}>
                    {publicSet
                      ? <ChoiceLabel state="set">{data.publicGrades.find((g) => g.id === draft.publicId)?.name}</ChoiceLabel>
                      : data.inherited.publicName
                        ? <ChoiceLabel state="default" note={data.inherited.publicFrom ?? "default"}>{data.inherited.publicName}</ChoiceLabel>
                        : "not said"}
                  </DescriptionPill>
                </div>}
              </>
            );
          })()}
        </Zone>
        </>)}
      </div>

      <footer className="border-t-2 border-sky-400/30 bg-black/70 px-3 py-2 backdrop-blur" aria-label="Derived acts">
        <div className="mb-1.5 flex items-center gap-2">
          <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-sky-200/80">Derived</h3>
          {busy === "preview" && <Loader2 size={11} className="animate-spin text-white/50" aria-label="Deriving" />}
        </div>
        {view && view.acts.length === 0 && <p className="text-[12px] italic text-white/50">Nothing derived yet — add a sentence.</p>}
        <ul className="max-h-40 space-y-1 overflow-y-auto" data-testid="description-derived">
          {view?.acts.map((a, i) => (
            <li key={i} className="text-[12px]">
              <span className="text-white/85">{a.strand}{a.step ? ` ${a.step}` : ""}</span>
              {a.men.length > 0 && <span className="text-white/45"> · {[...a.men.filter((m) => m < 1000).map((m) => `M${m}`), ...(a.men.some((m) => m > 1000) ? [`men ×${a.men.filter((m) => m > 1000).length}`] : [])].join(" ")}</span>}
              <ul className="pl-3">
                {a.women.map((w) => (
                  <li key={w.w} className="flex items-center gap-2" title={w.parts.join("\n")}>
                    <span className="truncate text-white/70">{labelOfW(w.w)} · {ROLE[w.role] ?? w.role}</span>
                    {(() => {
                      // S4c: a value that differs from the suggestion's source photo — amber ▲/▼
                      if (!fromSuggestion || !suggestion) return null;
                      const src = suggestion.values.find((x) => x.strand === a.strand && x.w === w.w)?.value;
                      if (src != null && Math.abs(src - w.value) < 0.05) return null;
                      return (
                        <span className="ml-auto text-[11px] text-amber-300" title={src == null ? `New — not on ${suggestion.fileName}` : `${suggestion.fileName}: ${fmt(src)}`}>
                          {src == null ? "new" : w.value > src ? `▲ ${fmt(src)}` : `▼ ${fmt(src)}`}
                        </span>
                      );
                    })()}
                    <span className={cn("rounded px-1 font-mono text-[11px] text-black", !(fromSuggestion && suggestion) && "ml-auto")} style={{ background: intensityColor(w.value, data.max) }}>{fmt(w.value)}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        {view && view.notes.length > 0 && <p className="mt-1 text-[11px] text-amber-200/80">{view.notes.join(" · ")}</p>}
        {isTemplate && view && (() => {
          // the template's reference: her value on the "photo" now (her highest act) against the target (2026-12-15)
          const now = new Map<string, { strand: string; value: number }>();
          for (const a of view.acts) for (const w of a.women) if ((now.get(w.w)?.value ?? -1) < w.value) now.set(w.w, { strand: a.strand, value: w.value });
          const people = [...new Set([...now.keys(), ...targets.map((t) => t.person)])].sort();
          const setTarget = (person: string, value: number | null) =>
            setTargets(value == null ? targets.filter((t) => t.person !== person) : [...targets.filter((t) => t.person !== person), { person, strand: now.get(person)?.strand ?? "", value }]);
          return (
            <div className="mt-2 space-y-1 border-t border-white/10 pt-1.5" data-testid="template-targets">
              <p className="text-[10px] uppercase tracking-[0.12em] text-amber-200/80">Reference · now · target</p>
              {people.map((p) => {
                const n = now.get(p), t = targets.find((x) => x.person === p);
                const drift = n && t ? Math.round((n.value - t.value) * 10) / 10 : null;
                return (
                  <div key={p} className="flex items-center gap-2 text-[12px]">
                    <span className="w-8 text-white/70">{p}</span>
                    <span className="text-white/50">{n ? `${n.strand} ${fmt(n.value)}` : "—"}</span>
                    <input type="number" step="0.1" aria-label={`Target of ${p}`} defaultValue={t?.value ?? ""} key={`${p}-${t?.value ?? ""}`}
                      onBlur={(e) => setTarget(p, e.target.value === "" ? null : Number(e.target.value))}
                      className="ml-auto h-6 w-14 rounded border border-white/20 bg-black/30 px-1 text-right text-[12px]" />
                    {drift != null && Math.abs(drift) >= 0.1 && <span className="text-[11px] text-amber-300">{drift > 0 ? "▲" : "▼"} {fmt(Math.abs(drift))}</span>}
                    {n && <button type="button" className="text-[11px] text-white/50 hover:text-white" onClick={() => setTarget(p, n.value)}>= now</button>}
                  </div>
                );
              })}
            </div>
          );
        })()}
        <div className="mt-2 flex items-center gap-1.5">
          <button type="button" onClick={() => void save()} disabled={!dirty || busy === "save"}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-sky-500 px-3 text-[12px] font-semibold text-white transition-colors duration-150 hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-40">
            {busy === "save" && <Loader2 size={12} className="animate-spin" aria-hidden="true" />} Save
          </button>
          <button type="button" onClick={() => setDraft(JSON.parse(saved) as DescriptionDraft)} disabled={!dirty}
            className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-[12px] text-white/60 hover:bg-white/10 hover:text-white disabled:opacity-30" title="Back to what is saved">
            <RotateCcw size={12} aria-hidden="true" /> Revert
          </button>
          {!isTemplate && !isScene && (
            <button type="button" title="Keep this description as a template — its people become W1 … / M1 …, its values the targets"
              onClick={async () => {
                const name = prompt("Name of the template");
                if (!name?.trim()) return;
                const r = await createTemplateFromPhotoAction(mediaItemId, draft, name);
                if (r.success) toast.success(`Template “${name}” saved`, { action: { label: "Open", onClick: () => window.open(`/settings/catalogs/intensity/templates/${r.data.id}`, "_blank") } });
                else toast.error(r.error);
              }}
              disabled={!draft.sentences.length}
              className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-[12px] text-white/60 hover:bg-white/10 hover:text-white disabled:opacity-30">Save as template…</button>
          )}
          {marks && marks.ids.filter((x) => x !== mediaItemId).length > 0 && (
            <button type="button" onClick={() => setTransferring(true)} title="Transfer this description to the marked photos (m / Alt+M marks)"
              className="inline-flex h-8 items-center gap-1 rounded-md border border-sky-400/50 px-2 text-[12px] text-sky-100 hover:bg-sky-400/15" data-testid="transfer-marked">
              → marked ({marks.ids.filter((x) => x !== mediaItemId).length})
            </button>
          )}
          <span className="ml-auto text-[11px] text-white/40">{isTemplate ? "Ctrl+S" : "⏎ save + next · Ctrl+S"}</span>
        </div>
      </footer>
      {transferring && marks && (
        <DescriptionTransfer data={data} draft={draft} targets={marks.ids.filter((x) => x !== mediaItemId)} onClose={() => setTransferring(false)}
          onDone={() => { setTransferring(false); marks.clear(); onSaved?.(); }} />
      )}
    </div>
  );
}

