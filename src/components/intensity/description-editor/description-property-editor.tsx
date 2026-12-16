"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ExternalLink, X } from "lucide-react";
import type { DescriptionDraft, EditorData, SentenceDraft } from "@/lib/services/description-editor-service";
import { cn } from "@/lib/utils";
import { DescriptionSentenceRow } from "./description-sentence-row";
import { DescriptionShownPort } from "./description-shown-port";
import { personKey, refOfKey, type CanvasSelection } from "./description-graph";
import { canonical, dissolveBlock, gradesFor, isShowState, personLabel } from "./description-model";

export type DescriptionPropertyEditorProps = {
  data: EditorData;
  draft: DescriptionDraft;
  setDraft: (d: DescriptionDraft) => void;
  selected: CanvasSelection;
  onClose: () => void;
  /** her card, as in the People zone */
  renderWoman: (w: string) => ReactNode;
  mark?: (index: number) => "ghost" | "changed" | null;
};

// The Property Editor (S6c, 2026-12-16 — the user's term; Simulink's Property Inspector, Unreal's Details panel): what is
// selected on the canvas, with the same rows as the sentence list — a woman's header opens her card (aroused, mood, abuse,
// marks, what she shows); a port the sentences at it (its size or object at a giving port, depth and extras at a
// receiving one) and "+ shows" for a port she can show; a verb its sentence (grade, depth, who leads, manners …); a masked
// block its sentences with dissolve, remove and its template.
export function DescriptionPropertyEditor({ data, draft, setDraft, selected, onClose, renderWoman, mark }: DescriptionPropertyEditorProps) {
  const change = (index: number, next: SentenceDraft) => setDraft({ ...draft, sentences: draft.sentences.map((x, k) => (k === index ? canonical(data, next) : x)) });
  const remove = (index: number) => { setDraft({ ...draft, sentences: draft.sentences.filter((_, k) => k !== index) }); onClose(); };
  const row = (index: number) => {
    const s = draft.sentences[index]!;
    const m = mark?.(index);
    return (
      <div key={index} className={cn("rounded-md", m === "changed" && "border-l-4 border-amber-300 bg-amber-400/15 pl-1.5", m === "ghost" && "opacity-70")}>
        {isShowState(data, s)
          ? <DescriptionShownPort data={data} sentence={s} onChange={(n) => change(index, n)} onRemove={() => remove(index)} />
          : <ul className="list-none"><DescriptionSentenceRow data={data} sentence={s} onChange={(n) => change(index, n)} onRemove={() => remove(index)} /></ul>}
      </div>
    );
  };
  const indexes = (f: (s: SentenceDraft) => boolean) => draft.sentences.flatMap((s, i) => (f(s) ? [i] : []));

  let title = "";
  let body: ReactNode = null;
  if (selected.kind === "person") {
    const ref = refOfKey(selected.key);
    title = personLabel(data, ref);
    if ("w" in ref) body = <ul>{renderWoman(ref.w)}</ul>;
    else {
      const mine = indexes((s) => (!!s.from && personKey(s.from) === selected.key) || personKey(s.to) === selected.key);
      body = (
        <>
          {mine.length ? mine.map(row) : <p className="text-[11px] text-white/55">Nothing with {title} yet — drag from one of his ports on the canvas.</p>}
        </>
      );
    }
  } else if (selected.kind === "port") {
    const ref = refOfKey(selected.key);
    const port = data.ports.find((p) => p.id === selected.port);
    title = `${port?.name ?? "?"} · ${personLabel(data, ref, true)}`;
    const at = indexes((s) => (!!s.from && personKey(s.from) === selected.key && s.fromSiteId === selected.port) || (personKey(s.to) === selected.key && s.toSiteId === selected.port));
    const show = data.actions.find((a) => a.name === "show");
    const shown = at.some((i) => isShowState(data, draft.sentences[i]!));
    const canShow = "w" in ref && !!show && !!port?.takes.includes(show.id) && !shown;
    const d4 = show ? gradesFor(data, show.id).find((g) => g.code === "D4") : undefined;
    body = (
      <>
        {at.map(row)}
        {!at.length && <p className="text-[11px] text-white/55">Nothing at {port?.name} yet — drag from its handle on the canvas{canShow ? ", or show it" : ""}.</p>}
        {canShow && (
          <button type="button" className="rounded border border-white/20 px-2 py-0.5 text-[11px] text-white/80 hover:bg-white/10 hover:text-white"
            onClick={() => setDraft({ ...draft, sentences: [...draft.sentences, canonical(data, { from: ref, fromSiteId: null, objectId: null, size: null, fluid: null, to: ref, toSiteId: port!.id, actionId: show!.id, leads: null, depth: null, manners: [], result: null, gradeStepId: d4?.id ?? null, extraOptionIds: [] })] })}>
            + shows {port!.name}
          </button>
        )}
      </>
    );
  } else if (selected.kind === "verb") {
    const s = draft.sentences[selected.index];
    title = s ? "the connection" : "";
    body = s ? row(selected.index) : null;
  } else {
    const b = (draft.blocks ?? []).find((x) => x.key === selected.key);
    title = b?.name ?? "block";
    const mine = indexes((s) => s.block === selected.key);
    body = (
      <>
        {mine.map(row)}
        <div className="flex flex-wrap gap-1.5 pt-1">
          <button type="button" className="rounded border border-white/20 px-2 py-0.5 text-[11px] text-white/80 hover:bg-white/10" title="The sentences stay, loose"
            onClick={() => { setDraft(dissolveBlock(draft, selected.key)); onClose(); }}>Dissolve</button>
          <button type="button" className="rounded border border-red-400/40 px-2 py-0.5 text-[11px] text-red-200 hover:bg-red-500/15" title="The block and its sentences go"
            onClick={() => { setDraft(dissolveBlock(draft, selected.key, true)); onClose(); }}>Remove</button>
          {b?.templateId && (
            <Link href={`/settings/catalogs/intensity/templates/${b.templateId}`} target="_blank" className="inline-flex items-center gap-1 rounded border border-white/20 px-2 py-0.5 text-[11px] text-white/80 hover:bg-white/10">
              <ExternalLink size={11} /> Open template
            </Link>
          )}
        </div>
      </>
    );
  }
  if (!body) return null;
  return (
    <section className="mx-2 mt-2 max-h-[55vh] shrink-0 overflow-y-auto rounded-md border-2 border-sky-300/70 bg-sky-500/10 p-2" aria-label="Property Editor" data-testid="description-property-editor">
      <header className="mb-1.5 flex items-center gap-2 text-[11px]">
        <b className="font-semibold uppercase tracking-wide text-sky-100">Property Editor</b>
        <span className="min-w-0 flex-1 truncate text-white/80">{title}</span>
        <button type="button" onClick={onClose} aria-label="Close the Property Editor" title="Close (Esc on the canvas)" className="rounded p-0.5 text-white/60 hover:bg-white/10 hover:text-white"><X size={13} /></button>
      </header>
      <div className="space-y-1.5">{body}</div>
    </section>
  );
}
