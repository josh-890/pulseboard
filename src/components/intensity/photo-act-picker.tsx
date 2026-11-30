"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, Camera, Check, ChevronDown, ChevronRight, History, Minus, Search, Users } from "lucide-react";
import { IntensityValue } from "./intensity-value";
import { formatIntensity, formatPoints } from "@/lib/intensity";
import type { GalleryItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { ActRole, ActState, PhotoIntensity } from "./use-photo-intensity";
import type { PhotoLead, QuickAct } from "./photo-intensity";
import type { SessionActlet } from "@/components/sessions/intensity/types";
import { IntensityExtrasPicker } from "./intensity-extras-picker";

export type PhotoActPickerProps = {
  intensity: PhotoIntensity;
  /** The photos in hand — the viewer's one, or a gallery selection */
  items: GalleryItem[];
  /** The viewer is always dark */
  dark?: boolean;
  /** ← → page the viewer while the search is empty */
  onPrev?: () => void;
  onNext?: () => void;
  /** Arm mode (⇧A): a pick holds the act ready to paint with P, instead of rating this photo */
  onArm?: (armed: ArmedAct) => void;
};

/** What P paints: each act with whom it goes to (a giving/receiving act splits by role) */
export type ArmedAct = { label: string; parts: { actId: string; personIds: string[]; actletId?: string }[] };

type ActRef = { id: string; level: number };
/** One line in the list: an act — or a giving/receiving pair shown as one */
type Row = {
  key: string;
  name: string;
  description: string | null;
  scenarioId: string;
  scenarioName: string;
  act?: ActRef;
  pair?: { giving: ActRef; receiving: ActRef };
  /** An act with a side group (2026-11-29): giving / receiving as its actlets, set per person like a pair's sides */
  sides?: { giving: SideRef; receiving: SideRef };
  /** An act with a partner group (2026-12-01): Woman / Man as its actlets, set per person like the side */
  partners?: { id: string; name: string; points: number }[];
  /** Found through an actlet's words (2026-11-30): "spagat" → Showing · Extreme — a pick marks the actlet */
  via?: { actletId: string; actletName: string; points: number; term: string };
};
type SideRef = { id: string; points: number };
type Part = { actId: string; personIds: string[]; actletId?: string };
type CatalogAct = { id: string; name: string; description: string | null; level: number; actlets?: SessionActlet[] };

const PAIR = /^(.*) \((giving|receiving)\)$/;

/**
 * The actlets a search finds by their own name or their vocabulary (2026-11-30):
 * the tags they imply, those tags' synonyms and the named kinds under them —
 * each as a row of its act with the actlet, naming the word that found it
 */
function actletRowsOf(s: { id: string; name: string; acts: CatalogAct[] }, q: string): Row[] {
  const out: Row[] = [];
  for (const a of s.acts) {
    for (const x of a.actlets ?? []) {
      if (x.isSide || x.isPartner) continue;
      const own = x.name.toLowerCase().includes(q);
      const hit = own ? null : (x.terms ?? []).find((t) => t.term.toLowerCase().includes(q));
      if (!own && !hit) continue;
      out.push({
        key: `${s.id}:${a.id}:${x.id}`,
        name: `${a.name} · ${x.name}`,
        description: x.description,
        scenarioId: s.id,
        scenarioName: s.name,
        act: { id: a.id, level: a.level },
        via: { actletId: x.id, actletName: x.name, points: x.points, term: hit ? (hit.via.toLowerCase() === hit.term.toLowerCase() ? hit.via : `${hit.term} → ${hit.via}`) : "" },
      });
    }
  }
  return out;
}

/** A column's acts as rows — a giving/receiving pair folds into one */
function rowsOf(s: { id: string; name: string; acts: CatalogAct[] }, scenarioName: string): Row[] {
  const out: Row[] = [];
  const seen = new Set<string>();
  for (const a of s.acts) {
    const m = a.name.match(PAIR);
    if (m) {
      const base = m[1]!;
      const giving = s.acts.find((x) => x.name === `${base} (giving)`);
      const receiving = s.acts.find((x) => x.name === `${base} (receiving)`);
      if (giving && receiving) {
        if (seen.has(base)) continue;
        seen.add(base);
        out.push({
          key: `${s.id}:${base}`,
          name: base,
          description: receiving.description,
          scenarioId: s.id,
          scenarioName,
          pair: { giving: { id: giving.id, level: giving.level }, receiving: { id: receiving.id, level: receiving.level } },
        });
        continue;
      }
    }
    const side = (name: string) => a.actlets?.find((x) => x.isSide && x.name.toLowerCase() === name);
    const giving = side("giving");
    const receiving = side("receiving");
    const partners = (a.actlets ?? []).filter((x) => x.isPartner).map((x) => ({ id: x.id, name: x.name, points: x.points }));
    out.push({
      key: `${s.id}:${a.id}`,
      name: a.name,
      description: a.description,
      scenarioId: s.id,
      scenarioName,
      act: { id: a.id, level: a.level },
      ...(giving && receiving ? { sides: { giving: { id: giving.id, points: giving.points }, receiving: { id: receiving.id, points: receiving.points } } } : {}),
      ...(partners.length > 1 ? { partners } : {}),
    });
  }
  return out;
}

const ROLES: ActRole[] = ["giving", "receiving", "both"];

/** A quick pick's key: its actlet's id, or its act's */
const quickKey = (q: QuickAct) => q.actlet?.id ?? q.act.id;
/** "Act" or "Act · Actlet" */
const quickLabel = (q: QuickAct) => (q.actlet ? `${q.act.name} · ${q.actlet.name}` : q.act.name);

// Rating an act where it is seen (2026-11-28): who (the people on the photo),
// which column (the one the photo suggests, the others as tabs), which act
// (type to find it anywhere). A pick ticks it for the chosen people where
// missing and links the photos; picking a linked act again takes the photos
// back (the tick stays). ↑↓ move, ⏎ picks, ← → page while the search is empty.
export function PhotoActPicker({ intensity, items, dark, onPrev, onNext, onArm }: PhotoActPickerProps) {
  const first = items[0];
  const leads = useMemo(() => {
    const byPerson = new Map<string, PhotoLead>();
    for (const item of items) for (const l of intensity.peopleOn(item).leads) if (!byPerson.has(l.personId)) byPerson.set(l.personId, l);
    return [...byPerson.values()];
  }, [items, intensity]);
  const others = first ? intensity.peopleOn(first).others : [];
  const chosen = first ? intensity.chosenOn(first) : [];
  // Who is on the photo, then the partner columns ticked in its session (2026-11-30)
  const suggestedIds = first ? intensity.suggestedScenarioIds(first, chosen[0]) : [];
  const suggested = suggestedIds[0] ?? null;
  const scenarios = intensity.catalog.scenarios.filter((s) => s.acts.length > 0);

  const [query, setQuery] = useState("");
  // A tab picked by hand holds while the photos suggest the same column
  const [tabPick, setTabPick] = useState<{ suggested: string | null; tab: string } | null>(null);
  const tab = (tabPick && tabPick.suggested === suggested ? tabPick.tab : null) ?? suggested ?? scenarios[0]?.id ?? null;
  const [active, setActive] = useState(0);
  // The act whose own extras are unfolded (one person chosen, the act ticked)
  const [expanded, setExpanded] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // The quick picks: the acts already ticked here, recent first — the order is
  // held while these photos are in hand (no chip moves under the cursor) and
  // taken up afresh when the viewer pages or the people change
  const fresh = intensity.quickActs(items, chosen);
  const handKey = `${items.map((i) => i.id).join(",")}|${chosen.join(",")}`;
  const [held, setHeld] = useState<{ key: string; order: string[] }>({ key: handKey, order: fresh.map(quickKey) });
  if (held.key !== handKey) setHeld({ key: handKey, order: fresh.map(quickKey) });
  const order = held.key === handKey ? held.order : fresh.map(quickKey);
  const quick: QuickAct[] = [...order.flatMap((id) => fresh.filter((q) => quickKey(q) === id)), ...fresh.filter((q) => !order.includes(quickKey(q)))];
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const q = query.trim().toLowerCase();
  const rows: Row[] = q
    ? scenarios.flatMap((s) => [
        ...rowsOf(s, s.name).filter((r) => r.name.toLowerCase().includes(q) || (r.description ?? "").toLowerCase().includes(q)),
        ...actletRowsOf(s, q),
      ])
    : rowsOf(scenarios.find((s) => s.id === tab) ?? { id: "", name: "", acts: [] }, "");
  const at = Math.min(active, Math.max(0, rows.length - 1));
  // The highlighted row is a giving/receiving pair: the people show their side
  // The people's sides show while the list holds an act with sides (or a pair) — not only
  // while one is highlighted: they sit above the list, so following the hover would shift
  // the rows under the pointer and flicker (2026-11-29)
  const activePair = rows.some((r) => r.pair || r.sides);
  // Whom each chosen person does it with (Woman / Man) shows the same way — names from the first such act
  const partnerNames = rows.find((r) => r.partners)?.partners?.map((x) => x.name) ?? [];
  // Whom with follows from the photo and the session's men (2026-12-01): only women → Woman, only men →
  // Man; with both, one choice for everyone chosen
  const partnerMode = first ? intensity.partnerModeOn(first) : "Woman";
  const chosenPartner = partnerMode === "choose" ? (intensity.partnerOf(chosen[0] ?? "") ?? "Man") : partnerMode;
  /** The partner actlet of a row: Woman / Man as the cast says or as chosen, else the group's first */
  const partnerFor = (row: Row, personId: string) => {
    if (!row.partners) return null;
    const name = partnerMode === "choose" ? (intensity.partnerOf(personId) ?? chosenPartner) : partnerMode;
    return row.partners.find((x) => x.name === name) ?? row.partners[0]!;
  };

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-row="${at}"]`)?.scrollIntoView({ block: "nearest" });
  }, [at]);

  /** Who gets which act for a row: a pair splits the chosen people by their role */
  function partsOf(row: Row): Part[] {
    if (row.act && row.via) return [{ actId: row.act.id, personIds: chosen, actletId: row.via.actletId }];
    const givers = chosen.filter((id) => intensity.roleOf(id) !== "receiving");
    const receivers = chosen.filter((id) => intensity.roleOf(id) !== "giving");
    // An act with sides: the act for everyone, each with the side actlet of her role
    if (row.act && row.sides) {
      return [
        ...(givers.length ? [{ actId: row.act.id, personIds: givers, actletId: row.sides.giving.id }] : []),
        ...(receivers.length ? [{ actId: row.act.id, personIds: receivers, actletId: row.sides.receiving.id }] : []),
      ];
    }
    if (row.act) return [{ actId: row.act.id, personIds: chosen }];
    const p = row.pair!;
    return [
      ...(givers.length ? [{ actId: p.giving.id, personIds: givers }] : []),
      ...(receivers.length ? [{ actId: p.receiving.id, personIds: receivers }] : []),
    ];
  }

  function stateOf(row: Row): { ticked: ActState; linked: ActState } {
    // For a side: linked means the photo is marked with that person's side
    if (row.via) {
      const act = intensity.stateAt(items, chosen, row.act!.id);
      return { ticked: act.ticked, linked: intensity.actletStateAt(items, chosen, row.via.actletId).marked };
    }
    const states = partsOf(row).map((part) => {
      const act = intensity.stateAt(items, part.personIds, part.actId);
      return part.actletId ? { ticked: act.ticked, linked: intensity.actletStateAt(items, part.personIds, part.actletId).marked } : act;
    });
    const all = (k: "ticked" | "linked"): ActState =>
      states.length === 0 ? "none" : states.every((x) => x[k] === "all") ? "all" : states.every((x) => x[k] === "none") ? "none" : "some";
    return { ticked: all("ticked"), linked: all("linked") };
  }

  const nameOf = (id: string) => (leads.find((l) => l.personId === id)?.label ?? id).replace(/ \(.*\)$/, "");

  function pick(row: Row) {
    if (chosen.length === 0) return;
    // Found through an actlet: the act with that actlet, as its chip does
    if (row.via) {
      toggleActlet(row, row.via.actletId, row.via.actletName);
      return;
    }
    const parts = partsOf(row);
    // Whom with: each person's partner actlet goes along (2026-12-01)
    const withWhom = row.act && row.partners ? chosen.map((id) => ({ personId: id, actlet: partnerFor(row, id)! })) : [];
    if (onArm) {
      const roles = row.pair || row.sides ? chosen.map((id) => `${nameOf(id)} ${intensity.roleOf(id)}`) : [];
      const label = roles.length || withWhom.length ? `${row.name} · ${[...roles, ...withWhom.map((w) => `with ${w.actlet.name}`)].join(", ")}` : row.name;
      const partnerParts = withWhom.map((w) => ({ actId: row.act!.id, personIds: [w.personId], actletId: w.actlet.id }));
      intensity.noteUsed(parts.map((p) => p.actletId ?? p.actId));
      onArm({ label, parts: [...parts, ...partnerParts] });
      return;
    }
    if (stateOf(row).linked === "all") {
      // Again: the photos go back — and with them their side marks
      for (const part of parts) intensity.unlink(items, part.personIds, part.actId);
      return;
    }
    for (const part of parts) {
      if (part.actletId && row.sides) {
        // Each her side: the other side's mark goes unless she does both
        const other = part.actletId === row.sides.giving.id ? row.sides.receiving.id : row.sides.giving.id;
        const oneSided = part.personIds.filter((id) => intensity.roleOf(id) !== "both");
        if (oneSided.length && intensity.actletStateAt(items, oneSided, other).marked !== "none") intensity.unmarkActlet(items, oneSided, other);
        if (intensity.actletStateAt(items, part.personIds, part.actletId).marked !== "all") intensity.applyActlet(items, part.personIds, part.actletId);
      } else if (intensity.stateAt(items, part.personIds, part.actId).linked !== "all") intensity.apply(items, part.personIds, part.actId);
    }
    for (const w of withWhom) if (intensity.actletStateAt(items, [w.personId], w.actlet.id).marked !== "all") intensity.applyActlet(items, [w.personId], w.actlet.id);
  }

  /** A quick pick: links (or takes back) the photos for those who have the act ticked — or arms it */
  function pickQuick(q: QuickAct) {
    if (onArm) {
      intensity.noteUsed([quickKey(q)]);
      onArm({ label: quickLabel(q), parts: [{ actId: q.act.id, personIds: q.personIds, actletId: q.actlet?.id }] });
      return;
    }
    if (q.actlet) {
      if (intensity.actletStateAt(items, q.personIds, q.actlet.id).marked === "all") intensity.unmarkActlet(items, q.personIds, q.actlet.id);
      else intensity.applyActlet(items, q.personIds, q.actlet.id);
      return;
    }
    if (intensity.stateAt(items, q.personIds, q.act.id).linked === "all") intensity.unlink(items, q.personIds, q.act.id);
    else intensity.apply(items, q.personIds, q.act.id);
  }

  /** Whether a quick pick is on these photos: its act linked — or, for an act + actlet, the actlet marked */
  const quickOn = (q: QuickAct): ActState =>
    q.actlet ? intensity.actletStateAt(items, q.personIds, q.actlet.id).marked : intensity.stateAt(items, q.personIds, q.act.id).linked;

  /** An actlet chip under its act: mark it on these photos, or take the mark off — or arm it */
  function toggleActlet(row: Row, actletId: string, name: string) {
    if (!row.act || chosen.length === 0) return;
    if (onArm) {
      intensity.noteUsed([actletId]);
      onArm({ label: `${row.name} · ${name}`, parts: [{ actId: row.act.id, personIds: chosen, actletId }] });
      return;
    }
    if (intensity.actletStateAt(items, chosen, actletId).marked === "all") intensity.unmarkActlet(items, chosen, actletId);
    else intensity.applyActlet(items, chosen, actletId);
  }

  /** The act whose own extras one person refines: a pair's by her role — none for both */
  function extrasActOf(row: Row): string | null {
    if (row.act) return row.act.id;
    if (!single) return null;
    const role = intensity.roleOf(single.personId);
    return role === "giving" ? row.pair!.giving.id : role === "receiving" ? row.pair!.receiving.id : null;
  }

  // Refining extras is for one person at a time
  const single = chosen.length === 1 ? leads.find((l) => l.personId === chosen[0]) : undefined;

  function togglePerson(personId: string) {
    const next = chosen.includes(personId) ? chosen.filter((id) => id !== personId) : [...chosen, personId];
    intensity.setPicked(next.length ? next : [personId]);
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive(Math.min(at + 1, rows.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive(Math.max(at - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const row = rows[at];
      if (!row) return;
      // ⇧⏎: rate it (if not yet) and unfold its extras to refine
      const target = extrasActOf(row);
      if (e.shiftKey && !onArm && single && target) {
        if (intensity.stateAt(items, chosen, target).linked !== "all") intensity.apply(items, chosen, target);
        setExpanded(row.key);
        return;
      }
      pick(row);
    } else if (e.altKey && /^Digit[1-9]$/.test(e.code)) {
      // ⌥1–9: the highlighted act's actlet of that number (2026-11-29)
      e.preventDefault();
      const row = rows[at];
      const x = row?.act ? intensity.actletsOf(row.act.id).filter((a) => !a.isSide && !a.isPartner)[Number(e.code.slice(5)) - 1] : undefined;
      if (row && x) toggleActlet(row, x.id, x.name);
    } else if (!query && /^[1-9]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      // 1–9 with the search empty: the quick pick of that number (act names never start with a digit)
      e.preventDefault();
      const q = quick[Number(e.key) - 1];
      if (q) pickQuick(q);
    } else if (!query && e.key === "ArrowLeft" && onPrev) {
      e.preventDefault();
      onPrev();
    } else if (!query && e.key === "ArrowRight" && onNext) {
      e.preventDefault();
      onNext();
    }
  }

  const muted = dark ? "text-white/55" : "text-muted-foreground";
  if (leads.length === 0) {
    return (
      <p className={cn("px-1 py-2 text-xs", muted)}>
        {others.length ? "Only people appearing are on this photo — they carry no intensity." : "Nobody of this session's models is on this photo."}
      </p>
    );
  }

  return (
    <div className="space-y-2" data-testid="photo-act-picker">
      {quick.length > 0 && (
        <section aria-labelledby="quick-acts-title" data-testid="quick-acts">
          <h3 id="quick-acts-title" className={cn("mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide", muted)}>
            <History size={11} aria-hidden /> In this session
          </h3>
          <ul className="flex flex-wrap gap-1">
            {quick.map((q, i) => {
              const on = quickOn(q);
              const label = quickLabel(q);
              const n = i < 9 ? i + 1 : null;
              const who = q.personIds.length < chosen.length ? ` — ${q.personIds.map(nameOf).join(", ")}` : "";
              return (
                <li key={quickKey(q)} className="min-w-0 max-w-full">
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => {
                      pickQuick(q);
                      inputRef.current?.focus();
                    }}
                    aria-label={`${n ? `${n}: ` : ""}${label}${who}, ${q.linkedCount} photo${q.linkedCount === 1 ? "" : "s"}${on === "all" ? ", this photo linked" : ""}`}
                    aria-pressed={on === "all"}
                    title={onArm ? `Arm ${label}` : on === "all" ? `Take this photo back from ${label}` : `Link this photo to ${label}${who}`}
                    className={cn(
                      "flex max-w-full items-center gap-1.5 rounded-md border py-0.5 pl-1 pr-1.5 text-left text-xs transition-colors duration-150",
                      on === "all"
                        ? "border-primary/60 bg-primary/20"
                        : dark
                          ? "border-white/15 bg-white/5 hover:border-white/35 hover:bg-white/10"
                          : "border-border bg-background hover:bg-muted",
                    )}
                  >
                    {n && <kbd className={cn("w-3 shrink-0 text-center font-mono text-[10px]", muted)}>{n}</kbd>}
                    <IntensityValue value={q.act.level + (q.actlet?.points ?? 0)} max={intensity.catalog.max} className="text-[10px] leading-4" />
                    <span className="min-w-0 truncate">
                      {q.act.name}
                      {q.actlet && <span className="opacity-70"> · {q.actlet.name}</span>}
                    </span>
                    <span className={cn("shrink-0 text-[10px] tabular-nums", muted)}>{q.linkedCount}</span>
                    {on !== "none" && (on === "all" ? <Check size={12} aria-hidden className="shrink-0 text-primary" /> : <Minus size={12} aria-hidden className={cn("shrink-0", muted)} />)}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {/* Who: the leads on the photo; one alone is chosen, several can be */}
      <div role="group" aria-label="For" className="flex flex-wrap items-center gap-1">
        <Users size={13} aria-hidden className={cn("mr-0.5 shrink-0", muted)} />
        {leads.map((l) => {
          const on = chosen.includes(l.personId);
          const c = intensity.castById.get(l.personId);
          return (
            <button
              key={l.personId}
              type="button"
              aria-pressed={on}
              onClick={() => togglePerson(l.personId)}
              className={cn(
                "flex min-w-0 items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2",
                dark ? "focus-visible:ring-white/60" : "focus-visible:ring-ring",
                on
                  ? "border-primary/60 bg-primary/20"
                  : dark
                    ? "border-white/20 text-white/60 hover:border-white/40 hover:text-white"
                    : "border-border/50 text-muted-foreground hover:border-border hover:text-foreground",
              )}
            >
              {c?.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- MinIO URL
                <img src={c.avatarUrl} alt="" className="h-5 w-5 shrink-0 rounded-full object-cover" />
              ) : (
                <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px]", dark ? "bg-white/15" : "bg-muted")}>
                  {l.label.slice(0, 1)}
                </span>
              )}
              <span className="truncate">{l.label}</span>
              {on && activePair && <span className="text-[10px] font-normal opacity-70">· {intensity.roleOf(l.personId)}</span>}
            </button>
          );
        })}
        {others.map((o) => (
          <span
            key={o.id}
            title="Only appearing — carries no intensity"
            aria-disabled="true"
            className={cn("rounded-full border border-dashed px-2 py-0.5 text-[11px]", dark ? "border-white/15 text-white/35" : "border-border/50 text-muted-foreground/60")}
          >
            {o.label}
          </span>
        ))}
      </div>

      {/* Giving / receiving: each chosen person's side — kept while paging */}
      {activePair && (
        <div role="group" aria-label="Who gives, who receives" className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {chosen.map((id) => (
            <span key={id} className="inline-flex items-center gap-1 text-[11px]">
              <span className={muted}>{nameOf(id)}</span>
              <span role="radiogroup" aria-label={`${nameOf(id)}'s side`} className={cn("inline-flex rounded-md p-0.5", dark ? "bg-white/10" : "bg-muted")}>
                {ROLES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={intensity.roleOf(id) === r}
                    onClick={() => {
                      intensity.setRole(id, r);
                      inputRef.current?.focus();
                    }}
                    className={cn(
                      "rounded px-1.5 py-px text-[10px] font-medium transition-colors duration-150",
                      intensity.roleOf(id) === r ? "bg-primary text-primary-foreground" : dark ? "text-white/60 hover:text-white" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {r}
                  </button>
                ))}
              </span>
            </span>
          ))}
          {chosen.length === 2 && (
            <button
              type="button"
              onClick={() => {
                intensity.swapRoles(chosen[0]!, chosen[1]!);
                inputRef.current?.focus();
              }}
              aria-label="Swap sides"
              title="Swap sides"
              className={cn("rounded p-0.5", dark ? "text-white/60 hover:bg-white/10 hover:text-white" : "text-muted-foreground hover:bg-muted")}
            >
              <ArrowLeftRight size={13} aria-hidden />
            </button>
          )}
        </div>
      )}

      {/* Whom with (Woman / Man): only where women and men are both in it — one choice for everyone chosen (2026-12-01) */}
      {partnerNames.length > 1 && partnerMode === "choose" && (
        <div role="group" aria-label="Whom with" className="flex flex-wrap items-center gap-1 text-[11px]" data-testid="photo-act-partners">
          <span className={muted}>with</span>
          <span role="radiogroup" aria-label="Whom with" className={cn("inline-flex rounded-md p-0.5", dark ? "bg-white/10" : "bg-muted")}>
            {partnerNames.map((name) => (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={chosenPartner === name}
                onClick={() => {
                  for (const id of chosen) intensity.setPartner(id, name);
                  inputRef.current?.focus();
                }}
                className={cn(
                  "rounded px-1.5 py-px text-[10px] font-medium transition-colors duration-150",
                  chosenPartner === name ? "bg-primary text-primary-foreground" : dark ? "text-white/60 hover:text-white" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {name}
              </button>
            ))}
          </span>
        </div>
      )}

      {/* Which act: type to search every column */}
      <label className={cn("flex items-center gap-1.5 rounded-md border px-2", dark ? "border-white/15 bg-white/5" : "border-border bg-background")}>
        <Search size={13} aria-hidden className={muted} />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKey}
          placeholder="Find an act…"
          aria-label="Find an act"
          aria-controls="photo-act-rows"
          aria-activedescendant={rows[at] ? `photo-act-${rows[at]!.key}` : undefined}
          className="h-8 w-full bg-transparent text-sm outline-none placeholder:text-current placeholder:opacity-50"
        />
      </label>

      {!q && (
        <div role="tablist" aria-label="Scenario" className="flex flex-wrap gap-1">
          {scenarios.map((s) => {
            const on = s.id === tab;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => {
                  setTabPick({ suggested, tab: s.id });
                  setActive(0);
                  inputRef.current?.focus();
                }}
                title={suggestedIds.includes(s.id) ? "Suggested — by who is on the photo, or ticked in this session" : undefined}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors duration-150",
                  on ? "bg-primary text-primary-foreground" : dark ? "bg-white/10 text-white/70 hover:bg-white/15" : "bg-muted hover:bg-muted/70",
                )}
              >
                {s.name}
                {suggestedIds.includes(s.id) && <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", on ? "bg-primary-foreground" : "bg-primary")} />}
              </button>
            );
          })}
        </div>
      )}

      <ul id="photo-act-rows" ref={listRef} role="listbox" aria-label="Acts" className="max-h-72 space-y-0.5 overflow-y-auto">
        {rows.length === 0 && <li className={cn("px-1 py-2 text-xs", muted)}>No act matches “{query}”.</li>}
        {rows.map((row, i) => {
          const st = stateOf(row);
          const target = extrasActOf(row);
          return (
            <li key={row.key} id={`photo-act-${row.key}`} role="option" aria-selected={i === at} data-row={i}>
              <button
                type="button"
                tabIndex={-1}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(row)}
                aria-label={`${row.name}${st.ticked === "all" ? ", ticked" : ""}${st.linked === "all" ? ", this photo linked" : ""}`}
                title={row.description ?? undefined}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm transition-colors",
                  i === at ? (dark ? "bg-white/15" : "bg-muted") : dark ? "hover:bg-white/10" : "hover:bg-muted/60",
                )}
              >
                <span className={cn("w-7 shrink-0 text-right text-xs tabular-nums", muted)}>
                  {formatIntensity(
                    row.act
                      ? row.act.level + (row.via ? row.via.points : row.sides ? Math.min(row.sides.giving.points, row.sides.receiving.points) : 0)
                      : Math.min(row.pair!.giving.level, row.pair!.receiving.level),
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {row.name}
                  {row.via?.term && (
                    <span className={cn("ml-1.5 text-[10px]", muted)} data-testid="actlet-via">
                      via {row.via.term}
                    </span>
                  )}
                  {row.act && row.sides && (
                    <span className={cn("ml-1.5 text-[10px]", muted)} title="Receiving · giving — each person's side above">
                      ⇄ {formatIntensity(row.act.level + row.sides.receiving.points)} · {formatIntensity(row.act.level + row.sides.giving.points)}
                    </span>
                  )}
                  {row.pair && (
                    <span className={cn("ml-1.5 text-[10px]", muted)} title="Giving / receiving — each person's side above">
                      ⇄ {formatIntensity(row.pair.receiving.level)} · {formatIntensity(row.pair.giving.level)}
                    </span>
                  )}
                </span>
                {row.scenarioName && <span className={cn("shrink-0 text-[10px]", muted)}>{row.scenarioName}</span>}
                <Mark state={st.ticked} label="ticked" icon="check" dark={dark} />
                <Mark state={st.linked} label="photo linked" icon="camera" dark={dark} />
              </button>
              {row.act && !row.via && (i === at || st.linked !== "none") && (() => {
                // The side actlets are set through the people's sides above, not as chips
                const actlets = intensity.actletsOf(row.act.id).filter((x) => !x.isSide && !x.isPartner);
                if (actlets.length === 0) return null;
                return (
                  <ul className="ml-9 mt-0.5 mb-1 flex flex-wrap gap-1" aria-label={`Actlets of ${row.name}`} data-testid="actlet-chips">
                    {actlets.map((x, k) => {
                      const on = intensity.actletStateAt(items, chosen, x.id).marked;
                      // The photo already carries every tag it implies: suggested, never set by itself
                      // … or a tag under each of them (2026-11-30): "splits" suggests Extreme
                      const sets = x.tagSets ?? (x.tagIds ?? []).map((t) => [t]);
                      const suggested = on === "none" && sets.length > 0 && items.every((it) => sets.every((set) => it.tags?.some((tag) => set.includes(tag.id))));
                      return (
                        <li key={x.id}>
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => {
                              toggleActlet(row, x.id, x.name);
                              inputRef.current?.focus();
                            }}
                            aria-pressed={on === "all"}
                            aria-label={`${row.name} · ${x.name} ${formatPoints(x.points)}${on === "all" ? ", marked on this photo" : suggested ? ", suggested by its tags" : ""}`}
                            title={suggested ? "Suggested — the photo carries its tags; click to mark it" : (x.description ?? (i === at && k < 9 ? `Alt+${k + 1}` : undefined))}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2 py-px text-[11px] transition-colors duration-150",
                              on === "all"
                                ? "border-primary/60 bg-primary/20"
                                : dark
                                  ? "border-white/20 text-white/70 hover:border-white/40 hover:text-white"
                                  : "border-border text-muted-foreground hover:text-foreground",
                              suggested && "border-dashed border-primary/60",
                            )}
                            data-suggested={suggested || undefined}
                          >
                            {i === at && k < 9 && <kbd className={cn("font-mono text-[9px]", muted)}>⌥{k + 1}</kbd>}
                            {x.name}
                            <span className={cn("tabular-nums text-[10px]", muted)}>{formatPoints(x.points)}</span>
                            {on === "all" && <Check size={11} aria-hidden className="text-primary" />}
                            {on === "some" && <Minus size={11} aria-hidden className={muted} />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                );
              })()}
              {single && target && !onArm && st.ticked === "all" && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setExpanded(expanded === row.key ? null : row.key)}
                  aria-expanded={expanded === row.key}
                  aria-label={`Refine the extras of ${row.name}`}
                  className={cn("ml-9 inline-flex items-center gap-0.5 rounded px-1 text-[10px]", muted, dark ? "hover:bg-white/10" : "hover:bg-muted")}
                >
                  {expanded === row.key ? <ChevronDown size={11} aria-hidden /> : <ChevronRight size={11} aria-hidden />} Extras
                </button>
              )}
              {single && target && expanded === row.key && st.ticked === "all" && (() => {
                const ex = intensity.extrasOf(single, target);
                return (
                  <div className="ml-9 mt-1 mb-1.5">
                    <IntensityExtrasPicker
                      extras={intensity.catalog.extras.filter((x) => !x.offIn?.includes(row.scenarioId))}
                      groups={intensity.catalog.groups}
                      selected={ex.selected}
                      inherited={ex.inherited}
                      onChange={(ids) => intensity.setActExtras(single, target, ids)}
                      context={`${row.name} — ${single.label}`}
                      max={intensity.catalog.max}
                    />
                  </div>
                );
              })()}
            </li>
          );
        })}
      </ul>
      <p className={cn("px-1 text-[10px]", muted)}>
        {onArm ? `${quick.length ? "1–9 or " : ""}⏎ arms the act — then P links it on each photo, ⇧P takes it off` : `${quick.length ? "1–9 quick · " : ""}⏎ tick and link · again: unlink · ⌥1–9 actlet · ⇧⏎ extras · ↑↓ · ← → photo · Esc`}
      </p>
    </div>
  );
}

function Mark({ state, label, icon, dark }: { state: ActState; label: string; icon: "check" | "camera"; dark?: boolean }) {
  if (state === "none") return <span aria-hidden className="w-4 shrink-0" />;
  const Icon = state === "some" ? Minus : icon === "check" ? Check : Camera;
  return (
    <span
      title={state === "some" ? `${label} — some of them` : label}
      className={cn("flex w-4 shrink-0 justify-center", state === "all" ? "text-primary" : dark ? "text-white/50" : "text-muted-foreground")}
    >
      <Icon size={13} aria-hidden />
    </span>
  );
}
