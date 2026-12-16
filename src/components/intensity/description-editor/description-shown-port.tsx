"use client";

import { X } from "lucide-react";
import type { EditorData, SentenceDraft } from "@/lib/services/description-editor-service";
import { DescriptionAddMenu, type DescriptionAddItem } from "./description-add-menu";
import { DescriptionPill } from "./description-pill";
import { extrasFor, gradesFor, sentenceTitle, targetsFor } from "./description-model";

export type DescriptionShownPortProps = {
  data: EditorData;
  sentence: SentenceDraft;
  onChange: (s: SentenceDraft) => void;
  onRemove: () => void;
};

// A port she shows (decided 2026-12-16 — like Simulink's block parameters and the attributes of a scene graph): a STATE
// of her port inside her person card, not an arrow from her to herself — the port, its grade (D4 shows · D5 presents ·
// D6 reveals …) and the port's details (the labia axes …).
export function DescriptionShownPort({ data, sentence: s, onChange, onRemove }: DescriptionShownPortProps) {
  const set = (patch: Partial<SentenceDraft>) => onChange({ ...s, ...patch });
  const grades = gradesFor(data, s.actionId);
  const ports = targetsFor(data, s.to, s.actionId);
  const extras = extrasFor(data, s);
  const chosen = (g: (typeof extras)[number]) => g.options.find((o) => s.extraOptionIds.includes(o.id));
  const pick = (g: (typeof extras)[number], id: string | null) => set({ extraOptionIds: [...s.extraOptionIds.filter((x) => !g.options.some((o) => o.id === x)), ...(id ? [id] : [])] });
  const add: DescriptionAddItem[] = extras.filter((g) => !chosen(g)).flatMap((g) => g.options.map((o) => ({ group: g.name, label: `${o.name}${o.points ? ` (${o.points > 0 ? "+" : ""}${o.points})` : ""}`, hint: o.hint ?? g.hint ?? undefined, onPick: () => pick(g, o.id) })));
  const grade = grades.find((g) => g.id === s.gradeStepId);
  const title = sentenceTitle(data, s);
  return (
    <div className="flex flex-wrap items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-1" data-testid="description-shown-port">
      <span className="mr-0.5 text-[11px] font-semibold text-white/85">{title}</span>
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
      <DescriptionAddMenu items={add} label={`Add a detail to ${title}`} />
      <button type="button" onClick={onRemove} aria-label={`Remove ${title}`}
        className="ml-auto rounded p-0.5 text-white/40 transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60">
        <X size={12} aria-hidden="true" />
      </button>
    </div>
  );
}
