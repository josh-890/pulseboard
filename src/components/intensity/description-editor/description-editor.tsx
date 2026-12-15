"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Loader2, RotateCcw } from "lucide-react";
import type { DerivedView, DescriptionDraft, EditorData } from "@/lib/services/description-editor-service";
import { getDescriptionEditorAction, previewDescriptionAction, saveDescriptionAction } from "@/lib/actions/description-editor-actions";
import { intensityColor } from "@/lib/intensity";
import { cn } from "@/lib/utils";
import { DescriptionPill } from "./description-pill";
import { DescriptionSentenceRow } from "./description-sentence-row";
import { DescriptionNewSentence } from "./description-new-sentence";
import { DescriptionAroused } from "./description-aroused";
import { canonical, emptyDraft, personDraft, personTone, personLabel, poseOf, portsOf, viewOf, withPerson } from "./description-model";

export type DescriptionEditorProps = {
  mediaItemId: string;
  /** After a save: the page behind is read again when the panel closes */
  onSaved?: () => void;
};

const DETAILS = ["XXS", "XS", "S", "M", "L", "XL", "XXL"];
const EXPOSURE = ["Clear", "Partly", "Mostly", "Fully"];
const fmt = (v: number) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const ROLE: Record<string, string> = { SELF: "herself", RECEIVES: "receives", GIVES: "gives", BOTH: "both" };

/** A zone of the panel: its own header, a faint tint, a clear edge — distinguishable at first glance (the user, 2026-12-14) */
function Zone({ title, hint, children, className }: { title: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={cn("mx-2 mt-2 rounded-lg border border-white/10 bg-white/[0.03]", className)}>
      <header className="flex items-baseline gap-2 border-b border-white/10 px-2.5 py-1.5">
        <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/60">{title}</h3>
        {hint && <span className="truncate text-[11px] text-white/40">{hint}</span>}
      </header>
      <div className="space-y-2 p-2.5">{children}</div>
    </section>
  );
}

// The description editor (scene-description S4a, 2026-12-14 — plan ~/.claude/plans/be-my-senior-software-parallel-stallman.md):
// a photo is described by people (aroused, mood, abuse), sentences (arrow rows) and photo properties; the acts and
// their values are derived live below and pinned. Save writes the description; its acts replace the photo's.
export function DescriptionEditor({ mediaItemId, onSaved }: DescriptionEditorProps) {
  const [data, setData] = useState<EditorData | null>(null);
  const [draft, setDraft] = useState<DescriptionDraft>(emptyDraft);
  const [saved, setSaved] = useState<string>(JSON.stringify(emptyDraft()));
  const [view, setView] = useState<DerivedView | null>(null);
  const [described, setDescribed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"load" | "preview" | "save" | null>("load");
  const seq = useRef(0);

  useEffect(() => {
    let alive = true;
    setBusy("load");
    setView(null);
    getDescriptionEditorAction(mediaItemId).then((r) => {
      if (!alive) return;
      if (!r.success) { setError(r.error); setBusy(null); return; }
      const d = r.data.draft ?? emptyDraft();
      setData(r.data);
      setDraft(d);
      setSaved(JSON.stringify(d));
      setDescribed(!!r.data.draft);
      setError(null);
      setBusy(null);
    });
    return () => { alive = false; };
  }, [mediaItemId]);

  // the derived acts, live: a preview written and rolled back on the server, debounced
  const key = JSON.stringify(draft);
  useEffect(() => {
    if (!data) return;
    const n = ++seq.current;
    const t = setTimeout(() => {
      setBusy((b) => b ?? "preview");
      previewDescriptionAction(mediaItemId, draft).then((r) => {
        if (n !== seq.current) return;
        if (r.success) setView(r.data); else setError(r.error);
        setBusy((b) => (b === "preview" ? null : b));
      });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the draft's key stands for the draft
  }, [key, data, mediaItemId]);

  const dirty = key !== saved;
  const save = useCallback(async () => {
    setBusy("save");
    const r = await saveDescriptionAction(mediaItemId, draft);
    setBusy(null);
    if (!r.success) { toast.error(r.error); return; }
    setView(r.data);
    setSaved(JSON.stringify(draft));
    setDescribed(true);
    onSaved?.();
    toast.success("Description saved — its acts replace the photo's");
  }, [mediaItemId, draft, onSaved]);

  const women = useMemo(() => (data?.people ?? []).filter((p) => p.kind === "woman"), [data]);
  const labelOfW = (w: string) => personLabel(data!, { w }, true);

  if (error && !data) return <p className="p-3 text-[12px] text-red-300">{error}</p>;
  if (!data) return <p className="flex items-center gap-2 p-3 text-[12px] text-white/60"><Loader2 size={13} className="animate-spin" aria-hidden="true" /> Loading the description…</p>;

  const focusOptions = women.flatMap((p) => portsOf(data, p.ref).map((port) => ({ id: JSON.stringify({ w: (p.ref as { w: string }).w, siteId: port.id }), label: `${port.name}`, group: p.label })));

  return (
    <div className="flex h-full flex-col" data-testid="description-editor" onKeyDown={(e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); if (dirty) void save(); }
    }}>
      <div className="min-h-0 flex-1 overflow-y-auto pb-2">
        <p className="mx-2 mt-2 rounded-md bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-white/55">
          Szene {data.inherited.sceneNumber}{described ? " · described" : " · not described yet"}{dirty ? " · changed" : ""}
        </p>

        <Zone title="People" hint="aroused · mood · abuse · pose">
          {women.length === 0 && <p className="text-[12px] italic text-white/50">No woman in this session.</p>}
          <ul className="space-y-1.5">
            {women.map((p) => {
              const ref = p.ref as { w: string };
              const pd = personDraft(draft, ref);
              const inheritedMood = data.inherited.moods[ref.w];
              return (
                <li key={ref.w} className="flex flex-wrap items-center gap-1" data-testid={`description-person-${ref.w}`}>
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
                </li>
              );
            })}
          </ul>
        </Zone>

        <Zone title="Sentences" hint="who · with · does ──▶ whom · where">
          <ul className="space-y-1.5">
            {draft.sentences.map((s, i) => (
              <DescriptionSentenceRow key={i} data={data} sentence={s}
                onChange={(next) => setDraft({ ...draft, sentences: draft.sentences.map((x, k) => (k === i ? canonical(data, next) : x)) })}
                onRemove={() => setDraft({ ...draft, sentences: draft.sentences.filter((_, k) => k !== i) })} />
            ))}
          </ul>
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
          <DescriptionNewSentence data={data} onAdd={(s) => setDraft({ ...draft, sentences: [...draft.sentences, canonical(data, s)] })} />
        </Zone>

        <Zone title="Photo" hint="focus · exposure · details · public">
          <div className="flex flex-wrap items-center gap-1">
            <span className="w-14 text-[11px] text-white/45">focus</span>
            <DescriptionPill label="Focus" options={focusOptions} value={draft.focus ? JSON.stringify(draft.focus) : null} clearable
              onChange={(id) => setDraft({ ...draft, focus: id ? (JSON.parse(id) as DescriptionDraft["focus"]) : null })} tone={draft.focus ? "port" : "muted"}>
              {draft.focus ? `${labelOfW(draft.focus.w)} · ${data.ports.find((p) => p.id === draft.focus!.siteId)?.name}` : "the whole picture"}
            </DescriptionPill>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <span className="w-14 text-[11px] text-white/45">exposure</span>
            {EXPOSURE.map((x, i) => (
              <button key={x} type="button" aria-pressed={draft.exposure === i} onClick={() => setDraft({ ...draft, exposure: draft.exposure === i ? null : i })}
                className={cn("rounded-md border px-1.5 py-0.5 text-[11px]", draft.exposure === i ? "border-sky-400/70 bg-sky-400/20" : "border-white/15 text-white/70 hover:text-white")}>{x}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <span className="w-14 text-[11px] text-white/45">details</span>
            {DETAILS.map((x, i) => (
              <button key={x} type="button" aria-pressed={draft.details === i} onClick={() => setDraft({ ...draft, details: draft.details === i ? null : i })}
                className={cn("rounded-md border px-1.5 py-0.5 text-[11px]", draft.details === i ? "border-sky-400/70 bg-sky-400/20" : "border-white/15 text-white/70 hover:text-white")}>{x}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <span className="w-14 text-[11px] text-white/45">public</span>
            <DescriptionPill label="Public" options={data.publicGrades.map((g) => ({ id: g.id, label: `${g.name} (${g.points})` }))} value={draft.publicId} clearable
              onChange={(publicId) => setDraft({ ...draft, publicId })} tone={draft.publicId ? "detail" : "muted"}>
              {draft.publicId ? data.publicGrades.find((g) => g.id === draft.publicId)?.name : data.inherited.publicName ? `${data.inherited.publicName} (Szene)` : "not said"}
            </DescriptionPill>
          </div>
        </Zone>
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
              {a.men.length > 0 && <span className="text-white/45"> · {a.men.map((m) => `M${m}`).join(" ")}</span>}
              <ul className="pl-3">
                {a.women.map((w) => (
                  <li key={w.w} className="flex items-center gap-2" title={w.parts.join("\n")}>
                    <span className="truncate text-white/70">{labelOfW(w.w)} · {ROLE[w.role] ?? w.role}</span>
                    <span className="ml-auto rounded px-1 font-mono text-[11px] text-black" style={{ background: intensityColor(w.value, data.max) }}>{fmt(w.value)}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        {view && view.notes.length > 0 && <p className="mt-1 text-[11px] text-amber-200/80">{view.notes.join(" · ")}</p>}
        <div className="mt-2 flex items-center gap-1.5">
          <button type="button" onClick={() => void save()} disabled={!dirty || busy === "save"}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-sky-500 px-3 text-[12px] font-semibold text-white transition-colors duration-150 hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-40">
            {busy === "save" && <Loader2 size={12} className="animate-spin" aria-hidden="true" />} Save
          </button>
          <button type="button" onClick={() => setDraft(JSON.parse(saved) as DescriptionDraft)} disabled={!dirty}
            className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-[12px] text-white/60 hover:bg-white/10 hover:text-white disabled:opacity-30" title="Back to what is saved">
            <RotateCcw size={12} aria-hidden="true" /> Revert
          </button>
          <span className="ml-auto text-[11px] text-white/40">Ctrl+S</span>
        </div>
      </footer>
    </div>
  );
}

