"use client";

import { useState, type ReactNode } from "react";
import type { DescriptionDraft, EditorData, SentenceDraft } from "@/lib/services/description-editor-service";
import { cn } from "@/lib/utils";
import { DescriptionAddMenu } from "./description-add-menu";
import { DescriptionBlockCard } from "./description-block-card";
import { DescriptionSentenceRow } from "./description-sentence-row";
import { DescriptionShownPort } from "./description-shown-port";
import { blockHome, canonical, dissolveBlock, gradesFor, groupAsBlock, isShowState, personalOf, portName, sentenceTitle, targetsFor } from "./description-model";

export type DescriptionScopeProps = {
  data: EditorData;
  draft: DescriptionDraft;
  setDraft: (d: DescriptionDraft) => void;
  /** her id: her subsystem; null: between people */
  home: string | null;
  sitsToggle?: boolean;
  /** collapsed blocks by key (the editor keeps it across scopes) */
  collapsed: Set<string>;
  onToggle: (key: string) => void;
  onSaveTemplate?: (key: string) => void;
  /** a block linked to a template: is this photo its favourite, and toggle it (photo mode) */
  favoriteOf?: (templateId: string) => { on: boolean; onToggle: () => void } | undefined;
  /** a sentence's state against what is saved (2026-12-16): ghost = suggested, changed = new or changed */
  mark?: (index: number) => "ghost" | "changed" | null;
};

/** One line of a block's key parameters */
function summaryOf(data: EditorData, sentences: SentenceDraft[]): string {
  return sentences.map((s) => {
    if (isShowState(data, s)) return `${portName(data, s.toSiteId)} ${gradesFor(data, s.actionId).find((g) => g.id === s.gradeStepId)?.code ?? ""}`.trim();
    return sentenceTitle(data, s);
  }).join(" · ");
}

// A scope of the description (decided 2026-12-16 — the person as a subsystem, Simulink / SysML internal block diagrams):
// her card holds everything that stays with her — the ports she shows, her inner arrows, what sits on her or is done by
// someone unseen; "Between people" holds what connects two people on the photo. Blocks live where their sentences do.
export function DescriptionScope({ data, draft, setDraft, home, sitsToggle, collapsed, onToggle, onSaveTemplate, favoriteOf, mark }: DescriptionScopeProps) {
  const [grouping, setGrouping] = useState<{ picked: number[]; name: string } | null>(null);
  // a sentence lives in its block's scope; a loose one (or one whose block is gone) where it stays — with her or between
  const known = new Set((draft.blocks ?? []).map((b) => b.key));
  const homeOf = (s: SentenceDraft) => (s.block && known.has(s.block) ? blockHome(draft, s.block) : personalOf(s));
  const items = draft.sentences.map((s, index) => ({ s, index })).filter(({ s }) => homeOf(s) === home);
  const blocks = (draft.blocks ?? []).filter((b) => blockHome(draft, b.key) === home && draft.sentences.some((s) => s.block === b.key));
  const loose = items.filter(({ s }) => !s.block || !known.has(s.block));
  const change = (index: number, next: SentenceDraft) => setDraft({ ...draft, sentences: draft.sentences.map((x, k) => (k === index ? canonical(data, next) : x)) });
  const remove = (index: number) => setDraft({ ...draft, sentences: draft.sentences.filter((_, k) => k !== index) });
  // ghost (suggested): dashed and dimmed; changed: an amber bar and ● — like git's modified marks
  const marked = (index: number, node: ReactNode) => {
    const m = mark?.(index);
    return (
      <div key={index} data-mark={m ?? undefined} className={cn("relative rounded-md", m === "ghost" && "opacity-70 outline-dashed outline-2 outline-offset-1 outline-sky-300", m === "changed" && "border-l-4 border-amber-300 bg-amber-400/15 pl-1.5")}>
        {m === "changed" && <span className="absolute -left-[13px] top-0.5 text-[11px] text-amber-300" aria-label="changed" title="New or changed — not saved yet">●</span>}
        {node}
      </div>
    );
  };
  const row = ({ s, index }: { s: SentenceDraft; index: number }) => marked(index, isShowState(data, s)
    ? <DescriptionShownPort data={data} sentence={s} onChange={(n) => change(index, n)} onRemove={() => remove(index)} />
    : <ul className="list-none"><DescriptionSentenceRow data={data} sentence={s} sitsToggle={sitsToggle} inner={home != null && !!s.from && "w" in s.from}
        onChange={(n) => change(index, n)} onRemove={() => remove(index)} /></ul>);

  // her additions: a port she shows, an act on herself
  const show = data.actions.find((a) => a.name === "show");
  const touch = data.actions.find((a) => a.name === "touch");
  const hand = data.ports.find((p) => p.name === "Hand");
  const who = home ? { w: home } : null;
  const d4 = show ? gradesFor(data, show.id).find((g) => g.code === "D4") : undefined;
  const shownHere = new Set(items.filter(({ s }) => isShowState(data, s)).map(({ s }) => s.toSiteId));
  const blank = (over: Partial<SentenceDraft>): SentenceDraft => ({ from: who, fromSiteId: null, objectId: null, size: null, fluid: null, to: who!, toSiteId: "", actionId: "", leads: null, depth: null, manners: [], result: null, gradeStepId: null, extraOptionIds: [], ...over });
  const add = (s: SentenceDraft) => setDraft({ ...draft, sentences: [...draft.sentences, canonical(data, s)] });

  return (
    <div className={cn("w-full space-y-1", home && "pl-4")} data-testid={home ? `description-scope-${home}` : "description-scope-between"}>
      {blocks.map((b) => {
        const inside = items.filter(({ s }) => s.block === b.key);
        return (
          <DescriptionBlockCard key={b.key} name={b.name} summary={summaryOf(data, inside.map((x) => x.s))} open={!collapsed.has(b.key)} onToggle={() => onToggle(b.key)}
            onRename={(name) => setDraft({ ...draft, blocks: (draft.blocks ?? []).map((x) => (x.key === b.key ? { ...x, name } : x)) })}
            onDissolve={() => setDraft(dissolveBlock(draft, b.key))} onRemove={() => setDraft(dissolveBlock(draft, b.key, true))}
            onSaveTemplate={onSaveTemplate ? () => onSaveTemplate(b.key) : undefined}
            favorite={b.templateId ? favoriteOf?.(b.templateId) : undefined} template={!!b.templateId}
            marked={inside.some((x) => mark?.(x.index) === "ghost") ? "ghost" : inside.some((x) => mark?.(x.index) === "changed") ? "changed" : null}
            params={inside.map(({ s, index }) => (
              <div key={index} className="flex flex-wrap items-center gap-1 text-[11px]">
                <span className="w-24 shrink-0 truncate text-white/70">{isShowState(data, s) ? portName(data, s.toSiteId) : sentenceTitle(data, s)}</span>
                {isShowState(data, s)
                  ? <DescriptionShownPort compact data={data} sentence={s} onChange={(n) => change(index, n)} onRemove={() => remove(index)} />
                  : [s.size && `size ${s.size}`, s.depth && `depth ${s.depth}`].filter(Boolean).map((x) => <span key={String(x)} className="rounded-full border border-white/15 px-1.5 text-white/60">{x}</span>)}
              </div>
            ))}>
            {inside.map(row)}
          </DescriptionBlockCard>
        );
      })}
      {loose.map(row)}

      {grouping && (
        <div className="space-y-1 rounded-md border border-sky-300/30 bg-sky-300/[0.06] p-1.5 text-[12px]" data-testid="description-grouping">
          <input autoFocus value={grouping.name} onChange={(e) => setGrouping({ ...grouping, name: e.target.value })} placeholder="Name of the block" aria-label="Name of the new block"
            className="h-6 w-full rounded border border-white/20 bg-black/30 px-1.5 text-[12px] text-white focus:outline-none focus:ring-1 focus:ring-white/40" />
          {loose.map(({ s, index }) => (
            <label key={index} className="flex items-center gap-1.5 text-white/80">
              <input type="checkbox" checked={grouping.picked.includes(index)} onChange={(e) => setGrouping({ ...grouping, picked: e.target.checked ? [...grouping.picked, index] : grouping.picked.filter((x) => x !== index) })} />
              {sentenceTitle(data, s)}
            </label>
          ))}
          <div className="flex gap-1">
            <button type="button" disabled={grouping.picked.length < 2 || !grouping.name.trim()} onClick={() => { setDraft(groupAsBlock(draft, grouping.picked, grouping.name)); setGrouping(null); }}
              className="rounded bg-sky-300 px-2 py-0.5 font-semibold text-black disabled:opacity-40">group</button>
            <button type="button" onClick={() => setGrouping(null)} className="rounded px-2 py-0.5 text-white/70 hover:bg-white/10">cancel</button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1">
        {home && show && (() => {
          const free = targetsFor(data, who!, show.id).filter((p) => !shownHere.has(p.id));
          return free.length ? <DescriptionAddMenu text="shows a port" label="She shows a port" items={free.map((p) => ({ group: p.area, label: p.name, onPick: () => add(blank({ toSiteId: p.id, actionId: show.id, gradeStepId: d4?.id ?? null })) }))} /> : null;
        })()}
        {home && touch && hand && (
          <DescriptionAddMenu text="acts on herself" label="She acts on herself — with her hand at …"
            items={targetsFor(data, who!, touch.id).map((p) => ({ group: p.area, label: p.name, onPick: () => add(blank({ fromSiteId: hand.id, toSiteId: p.id, actionId: touch.id })) }))} />
        )}
        {loose.length >= 2 && !grouping && (
          <button type="button" onClick={() => setGrouping({ picked: [], name: "" })} className="rounded-full border border-dashed border-sky-300/40 px-2 py-0.5 text-[11px] text-sky-100/80 hover:bg-sky-300/10">+ block</button>
        )}
      </div>
    </div>
  );
}
