"use client";

import { X } from "lucide-react";
import type { EditorData, PersonDraft } from "@/lib/services/description-editor-service";
import { cn } from "@/lib/utils";
import { DescriptionPill } from "./description-pill";

export type DescriptionMarksProps = {
  data: EditorData;
  person: PersonDraft;
  /** her marks on the Szene */
  inherited: string[];
  who: string;
  onChange: (p: PersonDraft) => void;
};

// A woman's person marks (2026-12-15, decided with the user): several at once beside her mood — her own on this photo
// (× takes it off), the Szene's shown with "(Szene)" and switched off here by a click; "+ mark" adds one.
export function DescriptionMarks({ data, person, inherited, who, onChange }: DescriptionMarksProps) {
  if (!data.marks.length) return null;
  const own = person.markIds ?? [], off = person.marksOff ?? [];
  const nameOf = (id: string) => data.marks.find((m) => m.id === id)?.name ?? "?";
  const free = data.marks.filter((m) => !own.includes(m.id) && !(inherited.includes(m.id) && !off.includes(m.id)));
  return (
    <>
      {inherited.map((id) => {
        const isOff = off.includes(id);
        return (
          <button key={`s-${id}`} type="button" aria-pressed={!isOff} title={isOff ? "The Szene's — off on this photo; click to take it on again" : "The Szene's — click to switch it off on this photo"}
            onClick={() => onChange({ ...person, marksOff: isOff ? off.filter((x) => x !== id) : [...off, id] })}
            className={cn("rounded-full border border-dashed border-fuchsia-300/50 px-2 py-0.5 text-[12px] text-fuchsia-100/90 transition-colors duration-150 hover:border-fuchsia-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
              isOff && "line-through opacity-50")}>
            {nameOf(id)} <span className="text-[10px] text-white/50">(Szene)</span>
          </button>
        );
      })}
      {own.map((id) => (
        <span key={`o-${id}`} className="inline-flex items-center gap-1 rounded-full border border-fuchsia-300/60 bg-fuchsia-400/15 px-2 py-0.5 text-[12px] text-fuchsia-50">
          {nameOf(id)}
          <button type="button" aria-label={`Remove ${nameOf(id)} from ${who}`} onClick={() => onChange({ ...person, markIds: own.filter((x) => x !== id) })}
            className="rounded-full text-white/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"><X size={11} /></button>
        </span>
      ))}
      {free.length > 0 && (
        <DescriptionPill label={`Mark on ${who}`} options={free.map((m) => ({ id: m.id, label: m.name, hint: m.description ?? undefined }))} value={null}
          onChange={(id) => id && onChange({ ...person, markIds: [...own, id] })} tone="muted">
          + mark
        </DescriptionPill>
      )}
    </>
  );
}
