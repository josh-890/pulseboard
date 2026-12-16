"use client";

import { X } from "lucide-react";
import type { EditorData, SentenceDraft } from "@/lib/services/description-editor-service";
import { DescriptionAddMenu, type DescriptionAddItem } from "./description-add-menu";
import { DescriptionPill } from "./description-pill";
import { extrasFor, gradesFor, sentenceTitle, targetsFor } from "./description-model";

export type DescriptionShownPortsProps = {
  data: EditorData;
  /** her show states with their place in the draft's sentences */
  shown: { index: number; sentence: SentenceDraft }[];
  /** her ref and the action "show" (to add a port) */
  who: { w: string };
  showActionId: string | null;
  onChange: (index: number, s: SentenceDraft) => void;
  onRemove: (index: number) => void;
  onAdd: (s: SentenceDraft) => void;
};

// What she shows (decided 2026-12-16 — like Simulink's block parameters and the attributes of a scene graph): showing is
// a STATE of her port, not an arrow from her to herself. Her person card lists the ports she shows, each with its grade
// (D4 shows · D5 presents · D6 reveals …) and its port details (the labia axes …). Arrows stay for what acts on a port.
export function DescriptionShownPorts({ data, shown, who, showActionId, onChange, onRemove, onAdd }: DescriptionShownPortsProps) {
  const used = new Set(shown.map((x) => x.sentence.toSiteId));
  const free = showActionId ? targetsFor(data, who, showActionId).filter((p) => !used.has(p.id)) : [];
  const d4 = showActionId ? gradesFor(data, showActionId).find((g) => g.code === "D4") : undefined;

  return (
    <div className="w-full space-y-1 pl-4" data-testid={`description-shows-${who.w}`}>
      {shown.map(({ index, sentence: s }) => {
        const set = (patch: Partial<SentenceDraft>) => onChange(index, { ...s, ...patch });
        const grades = gradesFor(data, s.actionId);
        const ports = targetsFor(data, s.to, s.actionId);
        const extras = extrasFor(data, s);
        const chosen = (g: (typeof extras)[number]) => g.options.find((o) => s.extraOptionIds.includes(o.id));
        const pick = (g: (typeof extras)[number], id: string | null) => set({ extraOptionIds: [...s.extraOptionIds.filter((x) => !g.options.some((o) => o.id === x)), ...(id ? [id] : [])] });
        const add: DescriptionAddItem[] = extras.filter((g) => !chosen(g)).flatMap((g) => g.options.map((o) => ({ group: g.name, label: `${o.name}${o.points ? ` (${o.points > 0 ? "+" : ""}${o.points})` : ""}`, hint: o.hint ?? g.hint ?? undefined, onPick: () => pick(g, o.id) })));
        const grade = grades.find((g) => g.id === s.gradeStepId);
        return (
          <div key={index} className="flex flex-wrap items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-1" data-testid="description-shown-port">
            <span className="mr-0.5 text-[11px] font-semibold text-white/85">{sentenceTitle(data, s)}</span>
            <DescriptionPill tone="port" label="Port" options={ports.map((p) => ({ id: p.id, label: p.name, group: p.area }))} value={s.toSiteId}
              onChange={(id) => id && set({ toSiteId: id, extraOptionIds: [] })}>
              {data.ports.find((p) => p.id === s.toSiteId)?.name ?? "?"}
            </DescriptionPill>
            <DescriptionPill label="Grade" options={grades.map((g) => ({ id: g.id, label: `${g.code} ${g.name}` }))} value={s.gradeStepId} clearable
              onChange={(gradeStepId) => set({ gradeStepId, extraOptionIds: [] })} tone={grade ? "detail" : "muted"}>
              {grade ? `${grade.code} ${grade.name}` : "+ grade"}
            </DescriptionPill>
            {extras.map((g) => {
              const c = chosen(g);
              return c ? (
                <DescriptionPill key={g.id} label={g.name} options={g.options.map((o) => ({ id: o.id, label: o.name }))} value={c.id} clearable onChange={(id) => pick(g, id)} title={c.hint ?? g.hint ?? undefined}>
                  {g.name}: {c.name}{c.points ? <span className="text-white/50"> {c.points > 0 ? "+" : ""}{c.points}</span> : null}
                </DescriptionPill>
              ) : null;
            })}
            <DescriptionAddMenu items={add} label={`Add a detail to ${sentenceTitle(data, s)}`} />
            <button type="button" onClick={() => onRemove(index)} aria-label={`Remove ${sentenceTitle(data, s)}`}
              className="ml-auto rounded p-0.5 text-white/40 transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60">
              <X size={12} aria-hidden="true" />
            </button>
          </div>
        );
      })}
      {showActionId && free.length > 0 && (
        <DescriptionAddMenu text="shows a port" label="She shows a port"
          items={free.map((p) => ({ group: p.area, label: p.name, onPick: () => onAdd({
            from: who, fromSiteId: null, objectId: null, size: null, fluid: null, to: who, toSiteId: p.id, actionId: showActionId,
            leads: null, depth: null, manners: [], result: null, gradeStepId: d4?.id ?? null, extraOptionIds: [], sits: false,
          }) }))} />
      )}
    </div>
  );
}
