"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import type { EditorData, SceneSuggestionEntry } from "@/lib/services/description-editor-service";
import { cn } from "@/lib/utils";
import { IntensityValue } from "@/components/intensity/intensity-value";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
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

/** The photos' short names: what differs after their common start ("… 017.jpg" → "017") */
function shortNames(files: string[]): string[] {
  const names = files.map(stem);
  if (names.length < 2) return names.map((n) => n.match(/[^\s_-]+$/)?.[0] ?? n);
  let i = 0;
  while (names.every((n) => n[i] === names[0]![i]) && i < names[0]!.length) i++;
  while (i > 0 && /[0-9]/.test(names[0]![i - 1]!)) i--;
  return names.map((n) => n.slice(i) || n);
}

/** What tells one entry from another: per sentence its grade, size, depth, object and the chosen extras */
function detailsOf(data: EditorData, e: SceneSuggestionEntry): string {
  const option = new Map(data.actions.flatMap((a) => a.extras.flatMap((g) => g.options.map((o) => [o.id, o.name] as const))));
  const object = new Map(data.objects.map((o) => [o.id, o.name]));
  const parts = e.draft.sentences.map((s) => [
    gradesFor(data, s.actionId).find((g) => g.id === s.gradeStepId)?.code, s.size, s.depth, s.objectId ? object.get(s.objectId) : null,
    ...s.extraOptionIds.map((x) => option.get(x)),
  ].filter(Boolean).join(" · ")).filter(Boolean);
  const people = e.draft.persons.filter((p) => p.aroused).length ? ["aroused"] : [];
  return [...new Set([...parts, ...people])].join(" | ");
}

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
        <TooltipProvider delayDuration={350}>
        <ul className="space-y-0.5 px-1 pb-1">
          {shown.map((e) => {
            const short = shortNames(e.fileNames);
            const details = detailsOf(data, e);
            const title = titleOf(data, e);
            return (
              <li key={e.key} className={cn("group/entry relative flex items-start gap-2 rounded px-1 py-1 text-[11px]", activeKey === e.key ? "bg-sky-400/25 text-white" : "text-white/85 hover:bg-white/5")} data-testid="description-scene-entry">
                <Tooltip>
                <TooltipTrigger asChild>
                <button type="button" onClick={() => onSuggest(e)} className="flex min-w-0 flex-1 items-start gap-2 text-left" aria-label={`Show ${title} as the suggestion`}>
                  <span className="relative shrink-0">
                    {e.thumbUrl
                      // eslint-disable-next-line @next/next/no-img-element -- MinIO thumbnails
                      ? <img src={e.thumbUrl} alt="" className="h-11 w-11 rounded object-cover" loading="lazy" />
                      : <span className="block h-11 w-11 rounded bg-white/10" />}
                    <span className="absolute bottom-0 right-0 rounded-tl bg-black/75 px-1 text-[9px] font-semibold tabular-nums text-white">×{e.count}</span>
                  </span>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="flex items-center gap-1.5">
                      <span className="min-w-0 flex-1 truncate font-semibold">{title}</span>
                      {e.value != null && <IntensityValue value={e.value} max={data.max} className="shrink-0 text-[10px]" />}
                    </span>
                    {details && <span className="block truncate text-white/70" title={details}>{details}</span>}
                    <span className="block truncate tabular-nums text-white/50" title={e.fileNames.join(", ")}>{short.join(" · ")}</span>
                  </span>
                </button>
                </TooltipTrigger>
                <TooltipContent side="left" align="start" className="w-64 border border-white/15 bg-zinc-900 p-1.5 text-white" data-testid="description-scene-entry-preview">
                  {e.viewUrl && (
                    // eslint-disable-next-line @next/next/no-img-element -- MinIO medium variant
                    <img src={e.viewUrl} alt="" className="max-h-72 w-full rounded object-contain" loading="lazy" />
                  )}
                  <span className="mt-1 block text-[11px] font-semibold">{title}{e.value != null ? ` · ${e.value}` : ""}</span>
                  <span className="block space-y-0.5 text-[10px] text-white/75">
                    {e.draft.sentences.map((s, k) => { const d = detailsOf(data, { ...e, draft: { ...e.draft, sentences: [s], persons: [] } }); return <span key={k} className="block">{sentenceTitle(data, s)}{d ? ` — ${d}` : ""}</span>; })}
                  </span>
                  <span className="mt-0.5 block text-[10px] text-white/50">{e.fileNames.map(stem).join(", ")}</span>
                </TooltipContent>
                </Tooltip>
                <button type="button" onClick={() => onAdd(e)} aria-label={`Add ${title} to this description`} title="Add its sentences and blocks to this description"
                  className="shrink-0 self-center rounded p-1 text-white/60 hover:bg-white/10 hover:text-white"><Plus size={13} /></button>
              </li>
            );
          })}
          {entries.length > SHOWN && (
            <li><button type="button" onClick={() => setAll(!all)} className="px-1 text-[11px] text-sky-200/80 hover:text-sky-100">{all ? "fewer" : `all (${entries.length})`}</button></li>
          )}
        </ul>
        </TooltipProvider>
      )}
    </section>
  );
}
