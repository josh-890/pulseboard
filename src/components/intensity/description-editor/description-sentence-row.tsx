"use client";

import { X } from "lucide-react";
import type { EditorData, SentenceDraft } from "@/lib/services/description-editor-service";
import { DescriptionPill } from "./description-pill";
import {
  FLUID_RESULTS, actionsFor, extrasFor, gradesFor, meansPortsOf, personLabel, portName, portsOf, sentenceTitle, targetsFor,
} from "./description-model";

export type DescriptionSentenceRowProps = {
  data: EditorData;
  sentence: SentenceDraft;
  onChange: (s: SentenceDraft) => void;
  onRemove: () => void;
};

const LEADS = [{ id: "SOURCE", label: "● from leads" }, { id: "TARGET", label: "● to leads" }, { id: "BOTH", label: "● both lead" }];

// One sentence as an arrow row (S4, decided 2026-12-14): its name, [from · port] ── verb ──▶ [to · port], the details as
// small pills below. Every pill changes only within what the ports allow.
export function DescriptionSentenceRow({ data, sentence: s, onChange, onRemove }: DescriptionSentenceRowProps) {
  const people = data.people.map((p) => ({ id: JSON.stringify(p.ref), label: p.label, group: p.kind === "woman" ? "Women" : "Men" }));
  const parse = (id: string | null) => (id ? (JSON.parse(id) as SentenceDraft["to"]) : null);
  const fromPorts = meansPortsOf(data, s.from);
  const verbs = actionsFor(data, s.fromSiteId);
  const targets = targetsFor(data, s.to, s.actionId);
  const means = data.ports.find((p) => p.id === s.fromSiteId)?.means.find((m) => m.actionId === s.actionId);
  const toPort = data.ports.find((p) => p.id === s.toSiteId);
  const fromPort = data.ports.find((p) => p.id === s.fromSiteId);
  const action = data.actions.find((a) => a.id === s.actionId);
  const grades = gradesFor(data, s.actionId);
  const extras = extrasFor(data, s);
  const set = (patch: Partial<SentenceDraft>) => onChange({ ...s, ...patch });
  const fromLabel = personLabel(data, s.from, true);

  return (
    <li className="space-y-1.5 rounded-lg border border-white/10 bg-white/[0.06] p-2" data-testid="description-sentence">
      <div className="flex items-center gap-2">
        <span className="truncate text-[12px] font-semibold text-white/90">{sentenceTitle(data, s)}</span>
        <button type="button" onClick={onRemove} aria-label={`Remove ${sentenceTitle(data, s)}`}
          className="ml-auto rounded p-0.5 text-white/40 transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60">
          <X size={13} aria-hidden="true" />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <DescriptionPill tone="person" label="Who" options={[...people, { id: JSON.stringify({ someone: true }), label: "someone (not in the picture)" }]}
          value={JSON.stringify(s.from)} clearable onChange={(id) => set({ from: parse(id), fromSiteId: null })}>
          {fromLabel}
        </DescriptionPill>
        {s.from && (
          <DescriptionPill tone={fromPort ? "port" : "muted"} label="With" options={fromPorts.map((p) => ({ id: p.id, label: p.name, group: p.area }))} value={s.fromSiteId} clearable
            onChange={(id) => set({ fromSiteId: id, size: null })}>
            {fromPort ? portName(data, s.fromSiteId) : "+ with"}
          </DescriptionPill>
        )}
        <span className="text-white/40" aria-hidden="true">──</span>
        <DescriptionPill tone="verb" label="Does" options={verbs.map((a) => ({ id: a.id, label: a.name, group: a.family ?? "no family" }))} value={s.actionId} onChange={(id) => id && set({ actionId: id, gradeStepId: null, extraOptionIds: [] })}>
          {action?.name ?? "?"}
        </DescriptionPill>
        <span className="text-white/40" aria-hidden="true">──▶</span>
        <DescriptionPill tone="person" label="To whom" options={people} value={JSON.stringify(s.to)} onChange={(id) => { const to = parse(id); if (to) set({ to }); }}>
          {personLabel(data, s.to, true)}
        </DescriptionPill>
        <DescriptionPill tone="port" label="Where" options={(targets.length ? targets : portsOf(data, s.to)).map((p) => ({ id: p.id, label: p.name, group: p.area }))} value={s.toSiteId}
          onChange={(id) => id && set({ toSiteId: id, depth: null, extraOptionIds: [] })}>
          {toPort?.name ?? "?"}
        </DescriptionPill>
      </div>
      <div className="flex flex-wrap items-center gap-1 pl-2">
        {means && means.sizes.length > 0 && (
          <DescriptionPill label="Size" options={means.sizes.map((x) => ({ id: x, label: x }))} value={s.size} clearable onChange={(size) => set({ size })}>
            {s.size ?? "size"}
          </DescriptionPill>
        )}
        {action?.rule === "INSERT" || action?.rule === "MANIPULATE" ? (
          <DescriptionPill label="Object" options={data.objects.filter((o) => o.kind !== "BODY").map((o) => ({ id: o.id, label: o.name, group: o.kind }))} value={s.objectId} clearable
            onChange={(objectId) => set({ objectId })} tone={s.objectId ? "detail" : "muted"}>
            {data.objects.find((o) => o.id === s.objectId)?.name ?? "+ object"}
          </DescriptionPill>
        ) : null}
        {toPort && toPort.depthReach.length > 0 && (
          <DescriptionPill label="Depth" options={toPort.depthReach.map((x) => ({ id: x, label: x }))} value={s.depth} clearable onChange={(depth) => set({ depth })} tone={s.depth ? "detail" : "muted"}>
            {s.depth ?? "+ depth"}
          </DescriptionPill>
        )}
        {s.from && (
          <DescriptionPill label="Who leads" options={LEADS} value={s.leads} clearable onChange={(v) => set({ leads: v as SentenceDraft["leads"] })} tone={s.leads ? "detail" : "muted"}>
            {s.leads ? LEADS.find((l) => l.id === s.leads)!.label : "○ leads"}
          </DescriptionPill>
        )}
        {grades.length > 0 && (
          <DescriptionPill label="Grade" options={grades.map((g) => ({ id: g.id, label: `${g.code} ${g.name}` }))} value={s.gradeStepId} clearable onChange={(gradeStepId) => set({ gradeStepId, extraOptionIds: [] })} tone={s.gradeStepId ? "detail" : "muted"}>
            {grades.find((g) => g.id === s.gradeStepId)?.code ?? "+ grade"}
          </DescriptionPill>
        )}
        {action?.rule === "FLUID" && (
          <>
            <DescriptionPill label="Fluid" options={(fromPort?.fluids ?? ["cum", "urine", "squirt", "saliva", "milk", "expelled"]).map((x) => ({ id: x, label: x }))} value={s.fluid} clearable onChange={(fluid) => set({ fluid })} tone={s.fluid ? "detail" : "muted"}>
              {s.fluid ?? "+ fluid"}
            </DescriptionPill>
            <DescriptionPill label="Result" options={FLUID_RESULTS.map((x) => ({ id: x, label: x }))} value={s.result} clearable onChange={(result) => set({ result })} tone={s.result ? "detail" : "muted"}>
              {s.result ?? "+ result"}
            </DescriptionPill>
          </>
        )}
        {(action?.manners ?? []).map((m) => (
          <button key={m} type="button" aria-pressed={s.manners.includes(m)} onClick={() => set({ manners: s.manners.includes(m) ? s.manners.filter((x) => x !== m) : [...s.manners, m] })}
            className={s.manners.includes(m) ? "rounded-full border border-white/30 bg-white/15 px-2 py-0.5 text-[12px]" : "rounded-full border border-dashed border-white/20 px-2 py-0.5 text-[12px] text-white/50 hover:text-white"}>
            {m}
          </button>
        ))}
        {extras.map((g) => {
          const chosen = g.options.find((o) => s.extraOptionIds.includes(o.id));
          return (
            <DescriptionPill key={g.id} label={g.name} options={g.options.map((o) => ({ id: o.id, label: `${o.name} (${o.points >= 0 ? "+" : ""}${o.points})` }))} value={chosen?.id ?? null} clearable
              onChange={(id) => set({ extraOptionIds: [...s.extraOptionIds.filter((x) => !g.options.some((o) => o.id === x)), ...(id ? [id] : [])] })} tone={chosen ? "detail" : "muted"}>
              {chosen ? `${g.name}: ${chosen.name}` : `+ ${g.name}`}
            </DescriptionPill>
          );
        })}
      </div>
    </li>
  );
}
