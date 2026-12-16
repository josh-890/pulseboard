"use client";

import type { ReactNode } from "react";
import type { SentenceDetail } from "@/lib/sentence-details";
import { X } from "lucide-react";
import type { EditorData, SentenceDraft } from "@/lib/services/description-editor-service";
import { cn } from "@/lib/utils";
import { DescriptionAddMenu, type DescriptionAddItem } from "./description-add-menu";
import { DescriptionPill } from "./description-pill";
import {
  resultsFor, depthChip, depthLabel, actionsFor, extrasFor, gradesFor, meansPortsOf, personLabel, personSub, personTone, portName, portsOf, poseOf, sentenceTitle, targetsFor,
} from "./description-model";

export type DescriptionSentenceRowProps = {
  data: EditorData;
  sentence: SentenceDraft;
  onChange: (s: SentenceDraft) => void;
  onRemove: () => void;
  /** The Szene mode: the sentence may "sit" — on every photo of the Szene */
  sitsToggle?: boolean;
  /** Inside her person card (2026-12-16): both ends are her — no person heads */
  inner?: boolean;
};

const LEADS: Record<string, string> = { SOURCE: "from leads", TARGET: "to leads", BOTH: "both lead" };
/** A value set outside the verb's details: kept, marked amber */
const OFF = "border-amber-400/70 bg-amber-400/15 text-amber-100";

/** One end of the arrow (layout L4 — a node box): the person's header in their colour (description below, muted), the
 * port band with the socket at the inner edge, the body with the end's details (a thin "+" line when empty) */
function End({ side, tone, head, sub, socket, body, inner }: { side: "from" | "to"; tone: { head: string }; head: ReactNode; sub: string | null; socket: ReactNode; body: ReactNode; inner?: boolean }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-md border border-white/15 bg-black/20">
      {/* one line, never wrapping: the name, then the description muted, cut off when too long (the user, 2026-12-15) */}
      {!inner && (
        <div className={cn("flex h-6 min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap border-b px-1.5", tone.head)} title={sub ?? undefined}>
          <span className="shrink-0">{head}</span>
          {sub && <span className="min-w-0 truncate text-[10px] text-white/60">{sub}</span>}
        </div>
      )}
      <div className={cn("flex h-8 items-center border-b border-white/10 bg-violet-400/[0.08] px-1", side === "from" ? "justify-end" : "justify-start")}>
        {socket}
      </div>
      <div className="flex min-h-6 flex-wrap items-center gap-1 px-1.5 py-1">{body}</div>
    </div>
  );
}

// One sentence (S4 + layout review 2026-12-15): a fixed grid — left the end that acts (who + means port), right the
// receiving end (whom + port), the verb on the arrow between with who leads; each detail sits where it belongs (means
// under the left end, receiving under the right, how on the arrow, grade / result / scored extras below), only set
// values show, one "+" per place offers the rest. The same picture as the node view (S6).
export function DescriptionSentenceRow({ data, sentence: s, onChange, onRemove, sitsToggle, inner }: DescriptionSentenceRowProps) {
  const set = (patch: Partial<SentenceDraft>) => onChange({ ...s, ...patch });
  const people = data.people.map((p) => ({ id: JSON.stringify(p.ref), label: p.label, group: p.kind === "woman" ? "Women" : "Men" }));
  const parse = (id: string | null) => (id ? (JSON.parse(id) as SentenceDraft["to"]) : null);
  const action = data.actions.find((a) => a.id === s.actionId);
  // the details this verb offers (its family + its own switches, 2026-12-15); a value set outside them stays, amber
  const on = (d: SentenceDetail) => !action || action.details.includes(d);
  const off = (d: SentenceDetail) => (on(d) ? undefined : OFF);
  const offTitle = (d: SentenceDetail) => (on(d) ? undefined : `${action?.name ?? "This verb"} does not offer ${d} — remove it, or switch it on in Settings › Places & actions`);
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
    ...(on("with") && !s.fromSiteId && s.from ? meansPortsOf(data, s.from).map((p) => ({ group: "with", label: p.name, onPick: () => set({ fromSiteId: p.id, size: null }) })) : []),
    ...(on("size") && means && !s.size ? means.sizes.map((x) => ({ group: "size", label: x, onPick: () => set({ size: x }) })) : []),
    ...(on("object") && !s.objectId ? objects.map((o) => ({ group: `object · ${o.kind.toLowerCase()}`, label: o.name, onPick: () => set({ objectId: o.id }) })) : []),
  ];
  const howAdd: DescriptionAddItem[] = [
    ...(on("leads") && !s.leads && s.from ? Object.entries(LEADS).map(([id, label]) => ({ group: "who leads", label, onPick: () => set({ leads: id as SentenceDraft["leads"] }) })) : []),
    ...(on("ways") ? (action?.manners ?? []) : []).filter((m) => !s.manners.includes(m)).map((m) => ({ group: "ways", label: m, onPick: () => set({ manners: [...s.manners, m] }) })),
  ];
  const receiveAdd: DescriptionAddItem[] = [
    ...(on("depth") && toPort && !s.depth ? toPort.depthReach.map((x) => ({ group: "depth", label: depthLabel(toPort, x), onPick: () => set({ depth: x }) })) : []),
    ...extraItems(portExtras),
  ];
  const restAdd: DescriptionAddItem[] = [
    ...(on("grade") && !s.gradeStepId ? grades.map((g) => ({ group: "grade", label: `${g.code} ${g.name}`, onPick: () => set({ gradeStepId: g.id, extraOptionIds: [] }) })) : []),
    ...(on("fluid") && !s.fluid ? fluids.map((x) => ({ group: "fluid", label: x, onPick: () => set({ fluid: x }) })) : []),
    ...(on("result") && !s.result ? resultsFor(action?.rule).map((x) => ({ group: "result", label: x, onPick: () => set({ result: x }) })) : []),
    ...extraItems(actExtras),
  ];
  const below = [
    s.gradeStepId && (
      <DescriptionPill key="grade" label="Grade" options={grades.map((g) => ({ id: g.id, label: `${g.code} ${g.name}` }))} value={s.gradeStepId} clearable onChange={(gradeStepId) => set({ gradeStepId, extraOptionIds: [] })} className={off("grade")} title={offTitle("grade")}>
        {grades.find((g) => g.id === s.gradeStepId)?.code ?? "grade"}
      </DescriptionPill>
    ),
    s.fluid && <DescriptionPill key="fluid" label="Fluid" options={fluids.map((x) => ({ id: x, label: x }))} value={s.fluid} clearable onChange={(fluid) => set({ fluid })} className={off("fluid")} title={offTitle("fluid")}>{s.fluid}</DescriptionPill>,
    s.result && <DescriptionPill key="result" label="Result" options={resultsFor(action?.rule).map((x) => ({ id: x, label: x }))} value={s.result} clearable onChange={(result) => set({ result })} className={off("result")} title={offTitle("result")}>{s.result}</DescriptionPill>,
    ...actExtras.map(extraChip),
  ].filter(Boolean);

  return (
    <li className="space-y-1.5 rounded-lg border border-white/10 bg-white/[0.05] p-2" data-testid="description-sentence">
      <div className="flex items-center gap-2">
        <span className="truncate text-[12px] font-semibold text-white/90">
          {sentenceTitle(data, s)}
          {(() => {
            // a woman showing herself: her pose joins the title ("Presenting anus · Doggy")
            const w = s.from && "w" in s.from && s.to && "w" in s.to && s.from.w === s.to.w ? s.to.w : null;
            const pose = w && data.actions.find((a) => a.id === s.actionId)?.rule === "SHOW" ? poseOf(data, w) : null;
            return pose ? <span className="font-normal text-white/60"> · {pose.name}</span> : null;
          })()}
        </span>
        {sitsToggle && (
          <button type="button" aria-pressed={!!s.sits} onClick={() => set({ sits: !s.sits })}
            title={s.sits ? "Sits — on every photo of the Szene (a photo can switch it off)" : "Only the Szene's own act — click to let it sit on every photo"}
            className={cn("ml-auto rounded-full border px-2 py-0.5 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
              s.sits ? "border-amber-300/70 bg-amber-300/20 text-amber-50" : "border-white/20 text-white/60 hover:text-white")}>
            {s.sits ? "☑ sits" : "☐ sits"}
          </button>
        )}
        <button type="button" onClick={onRemove} aria-label={`Remove ${sentenceTitle(data, s)}`}
          className="ml-auto rounded p-0.5 text-white/40 transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60">
          <X size={13} aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start">
        <End side="from" inner={inner} tone={personTone(data, s.from)}
          head={
            <DescriptionPill tone="person" label="Who" options={[...people, { id: JSON.stringify({ someone: true }), label: "someone (not in the picture)" }]}
              value={JSON.stringify(s.from)} clearable onChange={(id) => set({ from: parse(id), fromSiteId: null, size: null })} title={personLabel(data, s.from)} className="border-transparent bg-transparent px-0 text-[13px] font-semibold">
              {s.from ? personLabel(data, s.from, true) : (data.objects.find((o) => o.id === s.objectId)?.name ?? "— sits")}
            </DescriptionPill>
          }
          sub={personSub(data, s.from)}
          socket={fromPort ? (
            <DescriptionPill tone="port" label="With" options={meansPortsOf(data, s.from).map((p) => ({ id: p.id, label: p.name, group: p.area }))} value={s.fromSiteId} clearable
              onChange={(id) => set({ fromSiteId: id, size: null })} className={off("with")} title={offTitle("with")}>
              {fromPort.name}
            </DescriptionPill>
          ) : null}
          body={<>
            {s.size && means && <DescriptionPill label="Size" options={means.sizes.map((x) => ({ id: x, label: x }))} value={s.size} clearable onChange={(size) => set({ size })} className={off("size")} title={offTitle("size")}>{s.size}</DescriptionPill>}
            {s.objectId && s.from && (
              <DescriptionPill label="Object" options={objects.map((o) => ({ id: o.id, label: o.name, group: o.kind }))} value={s.objectId} clearable onChange={(objectId) => set({ objectId })} className={off("object")} title={offTitle("object")}>
                {data.objects.find((o) => o.id === s.objectId)?.name}
              </DescriptionPill>
            )}
            <DescriptionAddMenu items={meansAdd} label="Add to the means: port, size, object" />
          </>}
        />

        <div className={cn("flex min-w-[76px] flex-col items-stretch", inner ? "pt-[5px]" : "pt-[29px]")} aria-label="The action">
          <div className="flex items-center">
            <span aria-hidden="true" className={cn("h-px flex-1", s.leads === "SOURCE" || s.leads === "BOTH" ? "bg-white" : "bg-white/40")} />
            {(s.leads === "SOURCE" || s.leads === "BOTH") && <span aria-hidden="true" className="-ml-1 h-1.5 w-1.5 rounded-full bg-white" />}
            <DescriptionPill tone="verb" label="Does" options={actionsFor(data, s.fromSiteId).map((a) => ({ id: a.id, label: a.name, group: a.family ?? "no family" }))} value={s.actionId}
              onChange={(id) => id && set({ actionId: id, gradeStepId: null, extraOptionIds: [], manners: [] })} className="mx-0.5 shrink-0">
              {action?.name ?? "?"}
            </DescriptionPill>
            <span aria-hidden="true" className="h-px flex-1 bg-white/40" />
            <span aria-hidden="true" className={cn("-ml-px text-[10px] leading-none", s.leads === "TARGET" || s.leads === "BOTH" ? "text-white" : "text-white/50")}>▶</span>
          </div>
          <div className="mt-1 flex flex-wrap justify-center gap-0.5">
            {s.leads && (
              <DescriptionPill label="Who leads" options={Object.entries(LEADS).map(([id, label]) => ({ id, label }))} value={s.leads} clearable onChange={(v) => set({ leads: v as SentenceDraft["leads"] })} className={off("leads")} title={offTitle("leads")}>
                ● {s.leads === "SOURCE" ? personLabel(data, s.from, true) : s.leads === "TARGET" ? personLabel(data, s.to, true) : "both"}
              </DescriptionPill>
            )}
            {s.manners.map((m) => (
              <button key={m} type="button" onClick={() => set({ manners: s.manners.filter((x) => x !== m) })} title={offTitle("ways") ?? "Click to remove"}
                className={cn("rounded-full border border-white/20 bg-white/10 px-1.5 text-[11px] text-white/80 hover:border-white/50", off("ways"))}>{m}</button>
            ))}
            <DescriptionAddMenu items={howAdd} label="Add to the action: who leads, ways" />
          </div>
        </div>

        <End side="to" inner={inner} tone={personTone(data, s.to)}
          head={
            <DescriptionPill tone="person" label="To whom" options={people} value={JSON.stringify(s.to)} onChange={(id) => { const to = parse(id); if (to) set({ to }); }} title={personLabel(data, s.to)}
              className="border-transparent bg-transparent px-0 text-[13px] font-semibold">
              {personLabel(data, s.to, true)}
            </DescriptionPill>
          }
          sub={personSub(data, s.to)}
          socket={
            <DescriptionPill tone="port" label="Where" options={(targets.length ? targets : portsOf(data, s.to)).map((p) => ({ id: p.id, label: p.name, group: p.area }))} value={s.toSiteId}
              onChange={(id) => id && set({ toSiteId: id, depth: null, extraOptionIds: s.extraOptionIds.filter((x) => !portExtras.some((g) => g.options.some((o) => o.id === x))) })}>
              {portName(data, s.toSiteId)}
            </DescriptionPill>
          }
          body={<>
            {s.depth && toPort && <DescriptionPill label="Depth" options={toPort.depthReach.map((x) => ({ id: x, label: depthLabel(toPort, x) }))} value={s.depth} clearable onChange={(depth) => set({ depth })} title={offTitle("depth") ?? depthLabel(toPort, s.depth)} className={off("depth")}>{depthChip(toPort, s.depth)}</DescriptionPill>}
            {portExtras.map(extraChip)}
            <DescriptionAddMenu items={receiveAdd} label="Add to the receiving end: depth, port extras" />
          </>}
        />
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
