"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import type { EditorData, SceneSuggestionEntry } from "@/lib/services/description-editor-service";
import { cn } from "@/lib/utils";
import { gradesFor, isShowState, portName, sentenceTitle } from "./description-model";

export type DescriptionSceneListProps = {
  data: EditorData;
  entries: SceneSuggestionEntry[];
  /** the entry shown as the suggestion now */
  activeKey: string | null;
  onSuggest: (e: SceneSuggestionEntry) => void;
  onAdd: (e: SceneSuggestionEntry) => void;
};

const KEY = "description-scene-list-open";
const SHOWN = 5;
const stem = (f: string) => f.replace(/\.[^.]+$/, "");

/** One line of an entry: its blocks' names, else its sentences' titles; show states as "Pussy D5" */
function titleOf(data: EditorData, e: SceneSuggestionEntry): string {
  const blocks = (e.draft.blocks ?? []).map((b) => b.name);
  const loose = e.draft.sentences.filter((s) => !s.block || !blocks.length).map((s) => isShowState(data, s)
    ? `${portName(data, s.toSiteId)} ${gradesFor(data, s.actionId).find((g) => g.id === s.gradeStepId)?.code ?? ""}`.trim()
    : sentenceTitle(data, s));
  return [...blocks, ...new Set(loose)].join(" · ") || "—";
}

// The Szene's descriptions as suggestions (decided 2026-12-16 — Lightroom's keyword suggestions from nearby photos):
// every description given in this Szene, the same ones folded together, nearest first (before or after this photo),
// then the most used; five shown, the rest on "all". A click shows one as the suggestion (ghost), "+" adds its blocks.
export function DescriptionSceneList({ data, entries, activeKey, onSuggest, onAdd }: DescriptionSceneListProps) {
  // remembered per viewer (open by default; storage may be off)
  const [open, setOpen] = useState(() => { try { return typeof window === "undefined" || localStorage.getItem(KEY) !== "0"; } catch { return true; } });
  const [all, setAll] = useState(false);
  const toggle = () => { setOpen((o) => { try { localStorage.setItem(KEY, o ? "0" : "1"); } catch { /* ignore */ } return !o; }); };
  if (!entries.length) return null;
  const shown = all ? entries : entries.slice(0, SHOWN);
  return (
    <section className="mx-2 mt-2 rounded-md border border-sky-300/30 bg-sky-400/[0.06]" data-testid="description-scene-list" aria-label="Descriptions in this Szene">
      <button type="button" onClick={toggle} aria-expanded={open} className="flex w-full items-center gap-1 px-2 py-1 text-left text-[11px] text-sky-100/90 hover:bg-white/5">
        {open ? <ChevronDown size={12} aria-hidden="true" /> : <ChevronRight size={12} aria-hidden="true" />}
        <span className="font-semibold uppercase tracking-wide">In this Szene</span>
        <span className="text-white/55">· {entries.length} description{entries.length === 1 ? "" : "s"} · nearest first</span>
      </button>
      {open && (
        <ul className="space-y-0.5 px-1 pb-1">
          {shown.map((e) => {
            const range = e.fileNames.length > 1 ? `${stem(e.fileNames[0]!)}–${stem(e.fileNames.at(-1)!)}` : stem(e.fileNames[0] ?? "");
            return (
              <li key={e.key} className={cn("flex items-center gap-1 rounded px-1 py-0.5 text-[11px]", activeKey === e.key ? "bg-sky-400/25 text-white" : "text-white/80 hover:bg-white/5")} data-testid="description-scene-entry">
                <button type="button" onClick={() => onSuggest(e)} className="min-w-0 flex-1 truncate text-left" title={`Show as the suggestion — from ${e.fileNames.join(", ")}`}>
                  {titleOf(data, e)}
                </button>
                <span className="shrink-0 tabular-nums text-white/50" title={e.fileNames.join(", ")}>×{e.count} · {range}</span>
                <button type="button" onClick={() => onAdd(e)} aria-label={`Add ${titleOf(data, e)} to this description`} title="Add its sentences and blocks to this description"
                  className="shrink-0 rounded p-0.5 text-white/55 hover:bg-white/10 hover:text-white"><Plus size={12} /></button>
              </li>
            );
          })}
          {entries.length > SHOWN && (
            <li><button type="button" onClick={() => setAll(!all)} className="px-1 text-[11px] text-sky-200/80 hover:text-sky-100">{all ? "fewer" : `all (${entries.length})`}</button></li>
          )}
        </ul>
      )}
    </section>
  );
}
