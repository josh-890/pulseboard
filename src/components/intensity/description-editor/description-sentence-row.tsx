"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import type { EditorData, SentenceDraft } from "@/lib/services/description-editor-service";
import { cn } from "@/lib/utils";
import { DescriptionAddMenu, type DescriptionAddItem } from "./description-add-menu";
import { DescriptionPill } from "./description-pill";
import { FLUID_RESULTS, depthLabel, actionsFor, extrasFor, gradesFor, meansPortsOf, personLabel, portName, portsOf, sentenceTitle, targetsFor } from "./description-model";

export type DescriptionSentenceRowProps = {
  data: EditorData;
  sentence: SentenceDraft;
  onChange: (s: SentenceDraft) => void;
  onRemove: () => void;
};

const LEADS: Record<string, string> = { SOURCE: "from leads", TARGET: "to leads", BOTH: "both lead" };

/** One end of the arrow: a person and a port, its details below, its "+" */
function End({ side, children }: { side: "from" | "to"; children: ReactNode }) {
  return (
    <div className={cn("min-w-0 space-y-1 rounded-md border p-1.5", side === "from" ? "border-sky-400/25 bg-sky-400/[0.06]" : "border-violet-400/25 bg-violet-400/[0.06]")}>
      {children}
    </div>
  );
}

// One sentence (S4 + layout review 2026-12-15): a fixed grid — left the end that acts (who + means port), right the
// receiving end (whom + port), the verb on the arrow between with who leads; each detail sits where it belongs (means
// under the left end, receiving under the right, how on the arrow, grade / result / scored extras below), only set
// values show, one "+" per place offers the rest. The same picture as the node view (S6).
export function DescriptionSentenceRow({ data, sentence: s, onChange, onRemove }: DescriptionSentenceRowProps) {
  const set = (patch: Partial<SentenceDraft>) => onChange({ ...s, ...patch });
  const people = data.people.map((p) => ({ id: JSON.stringify(p.ref), label: p.label, group: p.kind === "woman" ? "Women" : "Men" }));
  const parse = (id: string | null) => (id ? (JSON.parse(id) as SentenceDraft["to"]) : null);
  const action = data.actions.find((a) => a.id === s.actionId);
  const fromPort = data.ports.find((p) => p.id === s.fromSiteId);
  const toPort = data.ports.find((p) => p.id === s.toSiteId);
  const means = fromPort?.means.find((m) => m.actionId === s.actionId);
  const targets = targetsFor(data, s.to, s.actionId);
  const grades = gradesFor(data, s.actionId);
  const extras = extrasFor(data, s);
  const portExtras = extras.filter((g) => g.siteIds.length > 0), actExtras = extras.filter((g) => !g.siteIds.length);
  const chosenOf = (g: (typeof extras)[number]) => g.options.find((o) => s.extraOptionIds.includes(o.id));
  const pickExtra = (g: (typeof extras)[number], id: string | null) => set({ extraOptionIds: [...s.extraOptionIds.filter((x) => !g.options.some((o) => o.id === x)), ...(id ? [id] : [])] });
  const extraChip = (g: (typeof extras)[number]) => {
    const c = chosenOf(g);
    return c ? (
      <DescriptionPill key={g.id} label={g.name} options={g.options.map((o) => ({ id: o.id, label: `${o.name} (${o.points >= 0 ? "+" : ""}${o.points})` }))} value={c.id} clearable onChange={(id) => pickExtra(g, id)}>
        {g.name}: {c.name} <span className="text-white/50">{c.points >= 0 ? "+" : ""}{c.points}</span>
      </DescriptionPill>
    ) : null;
  };
  const extraItems = (gs: typeof extras): DescriptionAddItem[] =>
    gs.filter((g) => !chosenOf(g)).flatMap((g) => g.options.map((o) => ({ group: g.name, label: `${o.name} (${o.points >= 0 ? "+" : ""}${o.points})`, hint: g.hint ?? undefined, onPick: () => pickExtra(g, o.id) })));
  const objects = data.objects.filter((o) => o.kind !== "BODY");
  const fluids = fromPort?.fluids.length ? fromPort.fluids : ["cum", "urine", "squirt", "saliva", "milk", "expelled"];

  // what each place can still take
  const meansAdd: DescriptionAddItem[] = [
    ...(!s.fromSiteId && s.from ? meansPortsOf(data, s.from).map((p) => ({ group: "with", label: p.name, onPick: () => set({ fromSiteId: p.id, size: null }) })) : []),
    ...(means && !s.size ? means.sizes.map((x) => ({ group: "size", label: x, onPick: () => set({ size: x }) })) : []),
    ...(!s.objectId && (action?.rule === "INSERT" || action?.rule === "MANIPULATE") ? objects.map((o) => ({ group: `object · ${o.kind.toLowerCase()}`, label: o.name, onPick: () => set({ objectId: o.id }) })) : []),
  ];
  const howAdd: DescriptionAddItem[] = [
    ...(!s.leads && s.from ? Object.entries(LEADS).map(([id, label]) => ({ group: "who leads", label, onPick: () => set({ leads: id as SentenceDraft["leads"] }) })) : []),
    ...(action?.manners ?? []).filter((m) => !s.manners.includes(m)).map((m) => ({ group: "ways", label: m, onPick: () => set({ manners: [...s.manners, m] }) })),
  ];
  const receiveAdd: DescriptionAddItem[] = [
    ...(toPort && !s.depth ? toPort.depthReach.map((x) => ({ group: "depth", label: depthLabel(toPort, x), onPick: () => set({ depth: x }) })) : []),
    ...extraItems(portExtras),
  ];
  const restAdd: DescriptionAddItem[] = [
    ...(!s.gradeStepId ? grades.map((g) => ({ group: "grade", label: `${g.code} ${g.name}`, onPick: () => set({ gradeStepId: g.id, extraOptionIds: [] }) })) : []),
    ...(action?.rule === "FLUID" && !s.fluid ? fluids.map((x) => ({ group: "fluid", label: x, onPick: () => set({ fluid: x }) })) : []),
    ...(action?.rule === "FLUID" && !s.result ? FLUID_RESULTS.map((x) => ({ group: "result", label: x, onPick: () => set({ result: x }) })) : []),
    ...extraItems(actExtras),
  ];
  const below = [
    s.gradeStepId && (
      <DescriptionPill key="grade" label="Grade" options={grades.map((g) => ({ id: g.id, label: `${g.code} ${g.name}` }))} value={s.gradeStepId} clearable onChange={(gradeStepId) => set({ gradeStepId, extraOptionIds: [] })}>
        {grades.find((g) => g.id === s.gradeStepId)?.code ?? "grade"}
      </DescriptionPill>
    ),
    s.fluid && <DescriptionPill key="fluid" label="Fluid" options={fluids.map((x) => ({ id: x, label: x }))} value={s.fluid} clearable onChange={(fluid) => set({ fluid })}>{s.fluid}</DescriptionPill>,
    s.result && <DescriptionPill key="result" label="Result" options={FLUID_RESULTS.map((x) => ({ id: x, label: x }))} value={s.result} clearable onChange={(result) => set({ result })}>{s.result}</DescriptionPill>,
    ...actExtras.map(extraChip),
  ].filter(Boolean);

  return (
    <li className="space-y-1.5 rounded-lg border border-white/10 bg-white/[0.05] p-2" data-testid="description-sentence">
      <div className="flex items-center gap-2">
        <span className="truncate text-[12px] font-semibold text-white/90">{sentenceTitle(data, s)}</span>
        <button type="button" onClick={onRemove} aria-label={`Remove ${sentenceTitle(data, s)}`}
          className="ml-auto rounded p-0.5 text-white/40 transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60">
          <X size={13} aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-1.5">
        <End side="from">
          <DescriptionPill tone="person" label="Who" options={[...people, { id: JSON.stringify({ someone: true }), label: "someone (not in the picture)" }]}
            value={JSON.stringify(s.from)} clearable onChange={(id) => set({ from: parse(id), fromSiteId: null, size: null })} title={personLabel(data, s.from)}>
            {s.from ? personLabel(data, s.from, true) : "— (sits)"}
          </DescriptionPill>
          {fromPort && (
            <DescriptionPill tone="port" label="With" options={meansPortsOf(data, s.from).map((p) => ({ id: p.id, label: p.name, group: p.area }))} value={s.fromSiteId} clearable
              onChange={(id) => set({ fromSiteId: id, size: null })}>
              {fromPort.name}
            </DescriptionPill>
          )}
          <div className="flex flex-wrap items-center gap-1">
            {s.size && means && <DescriptionPill label="Size" options={means.sizes.map((x) => ({ id: x, label: x }))} value={s.size} clearable onChange={(size) => set({ size })}>{s.size}</DescriptionPill>}
            {s.objectId && (
              <DescriptionPill label="Object" options={objects.map((o) => ({ id: o.id, label: o.name, group: o.kind }))} value={s.objectId} clearable onChange={(objectId) => set({ objectId })}>
                {data.objects.find((o) => o.id === s.objectId)?.name}
              </DescriptionPill>
            )}
            <DescriptionAddMenu items={meansAdd} label="Add to the means: port, size, object" />
          </div>
        </End>

        <div className="flex min-w-[64px] flex-col items-center gap-0.5 pt-1">
          <DescriptionPill tone="verb" label="Does" options={actionsFor(data, s.fromSiteId).map((a) => ({ id: a.id, label: a.name, group: a.family ?? "no family" }))} value={s.actionId}
            onChange={(id) => id && set({ actionId: id, gradeStepId: null, extraOptionIds: [], manners: [] })}>
            {action?.name ?? "?"}
          </DescriptionPill>
          <span aria-hidden="true" className="font-mono text-[12px] leading-none text-white/50">
            {s.leads === "SOURCE" || s.leads === "BOTH" ? "●" : "─"}──{s.leads === "TARGET" || s.leads === "BOTH" ? "◀▶" : "─▶"}
          </span>
          {s.leads && (
            <DescriptionPill label="Who leads" options={Object.entries(LEADS).map(([id, label]) => ({ id, label }))} value={s.leads} clearable onChange={(v) => set({ leads: v as SentenceDraft["leads"] })}>
              ● {s.leads === "SOURCE" ? personLabel(data, s.from, true) : s.leads === "TARGET" ? personLabel(data, s.to, true) : "both"}
            </DescriptionPill>
          )}
          {s.manners.map((m) => (
            <button key={m} type="button" onClick={() => set({ manners: s.manners.filter((x) => x !== m) })} title="Click to remove"
              className="rounded-full border border-white/20 bg-white/10 px-1.5 text-[11px] text-white/80 hover:border-white/50">{m}</button>
          ))}
          <DescriptionAddMenu items={howAdd} label="Add to the action: who leads, ways" />
        </div>

        <End side="to">
          <DescriptionPill tone="person" label="To whom" options={people} value={JSON.stringify(s.to)} onChange={(id) => { const to = parse(id); if (to) set({ to }); }} title={personLabel(data, s.to)}>
            {personLabel(data, s.to, true)}
          </DescriptionPill>
          <DescriptionPill tone="port" label="Where" options={(targets.length ? targets : portsOf(data, s.to)).map((p) => ({ id: p.id, label: p.name, group: p.area }))} value={s.toSiteId}
            onChange={(id) => id && set({ toSiteId: id, depth: null, extraOptionIds: s.extraOptionIds.filter((x) => !portExtras.some((g) => g.options.some((o) => o.id === x))) })}>
            {portName(data, s.toSiteId)}
          </DescriptionPill>
          <div className="flex flex-wrap items-center gap-1">
            {s.depth && toPort && <DescriptionPill label="Depth" options={toPort.depthReach.map((x) => ({ id: x, label: depthLabel(toPort, x) }))} value={s.depth} clearable onChange={(depth) => set({ depth })}>{depthLabel(toPort, s.depth)}</DescriptionPill>}
            {portExtras.map(extraChip)}
            <DescriptionAddMenu items={receiveAdd} label="Add to the receiving end: depth, port extras" />
          </div>
        </End>
      </div>

      {(below.length > 0 || restAdd.length > 0) && (
        <div className="flex flex-wrap items-center gap-1 px-0.5">
          {below}
          <DescriptionAddMenu items={restAdd} label="Add grade, result or an extra" text={below.length ? undefined : "grade · extra"} />
        </div>
      )}
    </li>
  );
}
