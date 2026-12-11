"use client";

import { useState } from "react";
import { Pencil, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { describeContact, type CardContact, type CardState } from "./rating-card-model";
import { siteClash, toggleSite } from "./rating-card-summary-model";
import { RatingCardLine as Line } from "./rating-card-line";
import { ObjectPicker } from "./object-picker";

export type ContactBuilderProps = {
  cat: SpheresCatalog;
  st: CardState;
  update: (next: CardState) => void;
  labelOf: (contributionId: string) => string;
  /** The strand's name — oral: her mouth used means she gives (the role suggestion) */
  strandName: string;
};

type Person = CardContact["actor"];
/** moreSiteIds: further sites the same sentence is said of (several at once, 2026-12-11) — Add makes one sentence
 * each; siteId stays the first */
type Draft = { actor: Person | null; actionId: string | null; target: Person | null; siteId: string | null; moreSiteIds?: string[]; objectId: string | null; instrument: string | null; extras: Record<string, string> };
const EMPTY: Draft = { actor: null, actionId: null, target: null, siteId: null, objectId: null, instrument: null, extras: {} };

const chip = (on: boolean) =>
  cn("inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[12px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 [@media(pointer:coarse)]:min-h-9",
    on ? "border-sky-400/80 bg-sky-400/20 text-white" : "border-white/15 bg-white/5 text-white/80 hover:border-white/40");
const same = (a: Person | null, b: Person | null) =>
  !!a && !!b && (("contributionId" in a && "contributionId" in b && a.contributionId === b.contributionId) || ("manPosition" in a && "manPosition" in b && a.manPosition === b.manPosition));
const fmt = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "±0");

// The sentence builder of the rating card (contact model, 2026-12-09): who → does → where (person + site) → with
// what → extras, then "add". The sentences of the act stand above; "again" keeps the action for the next one. On a
// strand that reads contacts it replaces Region, the object line and the fills.
export function ContactBuilder({ cat, st, update, labelOf, strandName }: ContactBuilderProps) {
  const k = cat.contacts;
  const [d, setD] = useState<Draft>(EMPTY);
  /** The sentence being changed (2026-12-10): ✎ loads it into the draft, Add then replaces it */
  const [editing, setEditing] = useState<number | null>(null);
  const contacts = st.contacts ?? [];
  const people: Person[] = [...st.women.map((c) => ({ contributionId: c })), ...st.men.map((m) => ({ manPosition: m }))];
  const nameOf = (p: Person) => ("contributionId" in p ? labelOf(p.contributionId) : `M${p.manPosition}`);
  const site = (id: string) => k.sites.find((x) => x.id === id);
  const action = (id: string) => k.actions.find((x) => x.id === id);
  const objectName = (id: string) => cat.objects.find((o) => o.id === id)?.name ?? "object";
  const sentence = (c: CardContact) => describeContact(cat, c, labelOf);

  const act = d.actionId ? action(d.actionId) : null;
  const allowedSites = (p: Person) => {
    const owner = "contributionId" in p ? "WOMAN" : "MAN";
    return k.sites.filter((x) => (x.owner === owner || x.owner === "BOTH") && k.siteActions.some((sa) => sa.siteId === x.id && sa.actionId === d.actionId));
  };
  const chosenSite = d.siteId ? site(d.siteId) : null;
  const withWhat = d.objectId ? objectName(d.objectId) : d.instrument;
  const chosen = d.siteId ? [d.siteId, ...(d.moreSiteIds ?? [])] : [];
  const groups = act ? act.extraGroups.filter((g) => (!g.siteIds.length || chosen.some((id) => g.siteIds.includes(id))) && (!g.withWhat.length || (withWhat && g.withWhat.includes(withWhat)))) : [];
  const defaultObject = (actor: Person | null, target: Person | null) => {
    const by = (n: string) => cat.objects.find((o) => o.name === n)?.id ?? null;
    if (actor && "manPosition" in actor) return by("Penis");
    if (actor && target && !same(actor, target)) return by("Strap-on dildo");
    return by("2 fingers");
  };
  const ready = !!(d.actor && act && d.target && d.siteId && (act.fills ? d.objectId : act.instruments.length === 0 || d.instrument));

  const add = () => {
    if (!ready) return;
    const c: CardContact = {
      actor: d.actor!, target: d.target!, siteId: d.siteId!, actionId: d.actionId!,
      objectId: act!.fills ? d.objectId : null, instrument: act!.fills ? null : d.instrument, extraOptionIds: Object.values(d.extras).filter(Boolean),
    };
    // several sites: the same sentence at each, with the extras that apply there
    const fitsSite = (sid: string) => (id: string) => { const g = act!.extraGroups.find((x) => x.options.some((o) => o.id === id)); return !!g && (!g.siteIds.length || g.siteIds.includes(sid)); };
    const made = chosen.map((sid) => ({ ...c, siteId: sid, extraOptionIds: (c.extraOptionIds ?? []).filter(fitsSite(sid)) }));
    // her sentences of the same doing at a site a new one already says (the same site, or Delta and what it covers)
    // go — nothing counts twice
    const sameDoing = (a: CardContact, b: CardContact) => a.actionId === b.actionId && same(a.actor, b.actor) && same(a.target, b.target);
    const clashes = (x: CardContact) => made.some((m) => sameDoing(m, x) && siteClash(cat, m.siteId, x.siteId));
    const kept = contacts.flatMap((x, j) => (j === editing ? [] : [{ x, j }])).filter(({ x }) => !clashes(x));
    const at = editing != null && editing < contacts.length ? kept.findIndex(({ j }) => j > editing) : -1;
    const rest = kept.map(({ x }) => x);
    const next = at < 0 ? [...rest, ...made] : [...rest.slice(0, at), ...made, ...rest.slice(at)];
    // the role suggestion for women not yet set: she acts on someone else → gives; her site → receives (oral: her mouth → gives)
    const sides = { ...st.sides };
    for (const w of st.women) {
      if (sides[w]) continue;
      const acts = next.some((x) => "contributionId" in x.actor && x.actor.contributionId === w && !("contributionId" in x.target && x.target.contributionId === w));
      const mouth = next.some((x) => "contributionId" in x.target && x.target.contributionId === w && site(x.siteId)?.opening === "MOUTH");
      const hers = next.some((x) => "contributionId" in x.target && x.target.contributionId === w);
      if (acts || (strandName === "Oral" && mouth)) sides[w] = "GIVES";
      else if (hers) sides[w] = "RECEIVES";
    }
    update({ ...st, contacts: next, sides });
    setD({ ...EMPTY, actionId: d.actionId }); // "again": the action stays
    setEditing(null);
  };

  return (
    <div className="space-y-2" data-testid="contact-builder">
      <Line name="Sentences">
        {contacts.length === 0 && <span className="pt-1 text-[11px] text-white/40">None yet — build one below.</span>}
        {contacts.map((c, i) => (
          <span key={i} className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[12px] text-white", editing === i ? "border-amber-300 bg-amber-400/20" : "border-sky-400/40 bg-sky-400/10")} data-testid="contact-sentence">
            {sentence(c)}
            <button type="button" aria-label={`Change: ${sentence(c)}`} title="Change this sentence below" className="text-white/50 hover:text-white"
              onClick={() => {
                const a = action(c.actionId);
                const extras = Object.fromEntries((c.extraOptionIds ?? []).flatMap((id) => { const g = a?.extraGroups.find((x) => x.options.some((o) => o.id === id)); return g ? [[g.id, id]] : []; }));
                setD({ actor: c.actor, actionId: c.actionId, target: c.target, siteId: c.siteId, objectId: c.objectId ?? null, instrument: c.instrument ?? null, extras });
                setEditing(i);
              }}><Pencil size={11} /></button>
            <button type="button" aria-label={`Remove: ${sentence(c)}`} className="text-white/50 hover:text-white" onClick={() => { update({ ...st, contacts: contacts.filter((_, j) => j !== i) }); setEditing(null); setD(EMPTY); }}><X size={12} /></button>
          </span>
        ))}
      </Line>
      <Line name="Who">
        {people.map((p) => <button key={nameOf(p)} type="button" aria-pressed={same(d.actor, p)} className={chip(same(d.actor, p))} onClick={() => setD({ ...d, actor: p, objectId: d.objectId ?? null })}>{nameOf(p)}</button>)}
      </Line>
      {d.actor && (
        <Line name="Does">
          {k.actions.map((a) => <button key={a.id} type="button" aria-pressed={d.actionId === a.id} title={a.description ?? undefined} className={chip(d.actionId === a.id)}
            onClick={() => setD({ ...d, actionId: a.id, target: null, siteId: null, moreSiteIds: [], instrument: a.instruments[0] ?? null, objectId: null, extras: {} })}>{a.name}</button>)}
        </Line>
      )}
      {d.actor && act && (
        <Line name="Where">
          {people.map((p) => {
            const sites = allowedSites(p);
            if (!sites.length) return null;
            return (
              <span key={nameOf(p)} className="flex flex-wrap items-center gap-1">
                <span className="text-[11px] text-white/45">{nameOf(p)}</span>
                {sites.map((x) => {
                  const mine = same(d.target, p);
                  const on = mine && chosen.includes(x.id);
                  const pick = () => {
                    // an action that fills takes one site (one object is in one place); the others toggle, several at once
                    if (act.fills || !mine) return setD({ ...d, target: p, siteId: x.id, moreSiteIds: [], objectId: act.fills ? defaultObject(d.actor, p) : null, extras: mine ? d.extras : {} });
                    const next = toggleSite(cat, chosen, x.id);
                    setD({ ...d, target: p, siteId: next[0] ?? null, moreSiteIds: next.slice(1) });
                  };
                  return <button key={x.id} type="button" aria-pressed={on} title={`${x.description ?? x.name}${act.fills ? "" : " — several at once: one sentence each"}${x.name === "Delta" ? " (covers pussy, anus and perineum)" : ""}`} className={chip(on)} onClick={pick}>{x.name}</button>;
                })}
              </span>
            );
          })}
        </Line>
      )}
      {d.actor && act && d.siteId && (
        <Line name="With">
          {act.fills ? (
            <ObjectPicker objects={cat.objects} groups={cat.objectGroups} scale={cat.objectScale} opening={chosenSite?.opening ?? undefined} label="With"
              value={d.objectId} onChange={(id) => setD({ ...d, objectId: id })} />
          ) : act.instruments.length ? (
            act.instruments.map((w) => <button key={w} type="button" aria-pressed={d.instrument === w} className={chip(d.instrument === w)} onClick={() => setD({ ...d, instrument: w })}>{w}</button>)
          ) : <span className="pt-1 text-[11px] text-white/40">—</span>}
        </Line>
      )}
      {d.actor && act && d.siteId && groups.map((g) => (
        <Line key={g.id} name={g.name} hint={g.hint}>
          <button type="button" aria-pressed={!d.extras[g.id]} className={chip(!d.extras[g.id])} onClick={() => setD({ ...d, extras: { ...d.extras, [g.id]: "" } })}>—</button>
          {g.options.map((o) => <button key={o.id} type="button" aria-pressed={d.extras[g.id] === o.id} className={chip(d.extras[g.id] === o.id)} title={o.hint ?? undefined}
            onClick={() => setD({ ...d, extras: { ...d.extras, [g.id]: o.id } })}>{o.name} <span className="text-white/40">{fmt(o.points)}</span></button>)}
        </Line>
      ))}
      <div className="flex flex-wrap items-center gap-2 pl-[5.75rem]">
        <button type="button" disabled={!ready} onClick={add} className="rounded-md border border-sky-400/80 bg-sky-400/20 px-3 py-1 text-[12px] font-semibold text-white disabled:opacity-40" data-testid="contact-add">
          {editing != null ? (chosen.length > 1 ? `Change into ${chosen.length} sentences` : "Change sentence") : chosen.length > 1 ? `Add ${chosen.length} sentences` : "Add sentence"}
        </button>
        {(d.actor || editing != null) && <button type="button" className="text-[11px] text-white/50 underline" onClick={() => { setD(EMPTY); setEditing(null); }}>{editing != null ? "cancel" : "clear"}</button>}
      </div>
      <Line name="In turn">
        {[null, 2, 3, 4, 5].map((n) => (
          <button key={n ?? "no"} type="button" aria-pressed={(st.inTurn ?? null) === n} className={chip((st.inTurn ?? null) === n)}
            title="Several partners one after another" onClick={() => update({ ...st, inTurn: n })}>{n == null ? "—" : n === 5 ? "5+" : n}</button>
        ))}
      </Line>
    </div>
  );
}
