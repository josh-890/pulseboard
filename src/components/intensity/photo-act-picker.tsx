"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Check, ChevronRight, Search, Star } from "lucide-react";
import { toast } from "sonner";
import { IntensityValue } from "./intensity-value";
import { formatIntensity } from "@/lib/intensity";
import {
  columnsFor,
  finalStateKey,
  menOf,
  finalStateLabel,
  fixedSide,
  partnerNameFor,
  sideActletIds,
  type FinalState,
  type Participants,
  type Sentence,
  type Side,
} from "@/lib/intensity-participants";
import { ladderColor } from "@/lib/intensity-ladders";
import type { GalleryItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { presentationPoints } from "@/lib/intensity-presentation";
import { markedPoints } from "@/lib/intensity";
import type { PhotoIntensity, StateEntry } from "./use-photo-intensity";
import type { PhotoLead } from "./photo-intensity";
import { ActDetailCard, type CardStart } from "./act-detail-card";
import { PhotoActStates } from "./photo-act-states";
import { PickerParticipants } from "./picker-participants";
import { ActAnchorPreview } from "./act-anchor-preview";

export type PhotoActPickerProps = {
  intensity: PhotoIntensity;
  /** The photos in hand — the viewer's one, or a gallery selection */
  items: GalleryItem[];
  /** The viewer is always dark */
  dark?: boolean;
  /** ← → page the viewer while the search is empty */
  onPrev?: () => void;
  onNext?: () => void;
  /** The host names the photos in hand itself (the gallery panel) */
  hideTarget?: boolean;
};

/** One line of the act list: an act — or an actlet found by its words, opening the card with it */
type Row = { key: string; actId: string; heading?: string; via?: { actletId: string; label: string } };

const nameOf = (label: string) => label.replace(/ \(.*\)$/, "");

// Rating from the photo (2026-12-02, grilling round 3): ① who takes part — the
// column and whom with follow — ② which act, by ladder (or typed), with what
// was already set in this session on top (1–9), ③ its card when it has a
// direction or refinements; ⏎ on an act without either sets it at once. Below,
// what stands on the photo.
export function PhotoActPicker({ intensity, items, dark, onPrev, onNext, hideTarget = false }: PhotoActPickerProps) {
  const first = items[0];
  const leads = useMemo(() => {
    const byPerson = new Map<string, PhotoLead>();
    for (const item of items) for (const l of intensity.peopleOn(item).leads) if (!byPerson.has(l.personId)) byPerson.set(l.personId, l);
    return [...byPerson.values()];
  }, [items, intensity]);
  const on = first ? intensity.peopleOn(first) : null;
  const sessionId = on?.sessionId ?? null;
  const men = intensity.menOn(sessionId).men;
  const participants = intensity.participantsOn(items);
  // The men chosen take part by M-position (2026-12-03) — their relation counts on the photo
  const menNow = participants.men > 0 ? menOf(participants) : [];
  const setParticipants = intensity.setParticipants;
  const handKey = items.map((i) => i.id).join(",");

  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [card, setCard] = useState<{ hand: string; actId: string; start: CardStart } | null>(null);
  const openCard = card && card.hand === handKey ? card : null;
  const inputRef = useRef<HTMLInputElement>(null);
  const whoRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const needWho = participants.women.length === 0;

  // S4 (2026-12-04): resting on an act — the pointer, or ↑↓ — shows its anchors beside the list
  const [peek, setPeek] = useState<{ actId: string; rect: { top: number; left: number; right: number } } | null>(null);
  const peekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function unpeek() {
    if (peekTimer.current) clearTimeout(peekTimer.current);
    peekTimer.current = null;
    setPeek(null);
  }
  function peekAt(i: number, actId: string, delay: number) {
    if (peekTimer.current) clearTimeout(peekTimer.current);
    peekTimer.current = setTimeout(() => {
      const el = listRef.current?.querySelector<HTMLElement>(`[data-row="${i}"] button`);
      if (!el) return;
      const r = el.getBoundingClientRect();
      setPeek({ actId, rect: { top: r.top, left: r.left, right: r.right } });
    }, delay);
  }
  useEffect(() => () => {
    if (peekTimer.current) clearTimeout(peekTimer.current);
  }, []);

  // New photos in hand (opening, paging): the focus where it is needed — on ① while nobody is chosen.
  // Only then: choosing her with a letter must not move it (the next letter adds the next one).
  useEffect(() => {
    if (openCard) return;
    (needWho ? whoRef.current : inputRef.current)?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on new photos only
  }, [handKey]);

  const peaks = useMemo(() => new Map(leads.map((l) => [l.personId, intensity.peakFor(l)?.value ?? null] as const)), [leads, intensity]);
  const peakPhotos = useMemo(() => new Map(leads.map((l) => [l.personId, intensity.peakFor(l)?.mediaId ?? null] as const)), [leads, intensity]);
  const lowestPeak = participants.women.reduce<number | null>((low, w) => {
    const p = peaks.get(w) ?? null;
    return p === null ? null : low === null ? p : Math.min(low, p);
  }, participants.women.length ? Infinity : null);

  const scenarios = intensity.catalog.scenarios;
  const ladderIndex = new Map((intensity.catalog.ladders ?? []).map((l, i) => [l.id, i] as const));
  const ladderById = new Map((intensity.catalog.ladders ?? []).map((l) => [l.id, l] as const));
  const byLadder = (a: { ladderId?: string | null; level: number; name: string }, b: { ladderId?: string | null; level: number; name: string }) =>
    (ladderIndex.get(a.ladderId ?? "") ?? 999) - (ladderIndex.get(b.ladderId ?? "") ?? 999) || a.level - b.level || a.name.localeCompare(b.name);

  const q = query.trim().toLowerCase();
  const columns = columnsFor(participants);
  const rows: Row[] = q
    ? scenarios.flatMap((s) => [
        ...s.acts.filter((a) => a.name.toLowerCase().includes(q) || (a.description ?? "").toLowerCase().includes(q)).map((a) => ({ key: a.id, actId: a.id })),
        ...s.acts.flatMap((a) =>
          (a.actlets ?? [])
            .filter((x) => !x.isSide && !x.isPartner)
            .flatMap((x) => {
              const own = x.name.toLowerCase().includes(q);
              const hit = own ? null : (x.terms ?? []).find((t) => t.term.toLowerCase().includes(q));
              // Its description's words find it too (2026-12-05: Seductive — sensual, naughty …)
              const said = !own && !hit && (x.description ?? "").toLowerCase().includes(q);
              if (!own && !hit && !said) return [];
              const term = hit ? (hit.via.toLowerCase() === hit.term.toLowerCase() ? hit.via : `${hit.term} → ${hit.via}`) : "";
              const label = said ? `${x.name} — “${q}”` : `${x.name}${term ? ` — via ${term}` : ""}`;
              return [{ key: `${a.id}:${x.id}`, actId: a.id, via: { actletId: x.id, label } }];
            }),
        ),
      ])
    : participants.women.length === 0
      ? []
      : columns.flatMap((sid, ci) => {
          const s = scenarios.find((x) => x.id === sid);
          if (!s) return [];
          const acts = [...s.acts].sort(byLadder);
          const heading = columns.length > 1 ? (ci === 0 ? s.name : `${s.name} — each with …`) : undefined;
          return acts.map((a, i) => ({ key: a.id, actId: a.id, heading: i === 0 ? heading : undefined }));
        });
  const at = Math.min(active, Math.max(0, rows.length - 1));
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-row="${at}"]`)?.scrollIntoView({ block: "nearest" });
  }, [at]);

  // What was set on photos of this session, whose people are all here — stable, highest first
  const stateValue = (s: FinalState) => {
    const act = intensity.actById.get(s.actId);
    if (!act) return 0;
    return (
      act.level +
      Math.max(
        0,
        ...s.parts.map(
          (p) =>
            markedPoints(p.actletIds, (id) => intensity.actletById.get(id)?.points, (id) => !!intensity.actletById.get(id)?.isRegion) +
            presentationPoints(act.presentation?.matrix, p.exposure, p.details),
        ),
      )
    );
  };
  const labelOf = (s: FinalState) =>
    finalStateLabel(s, intensity.actById.get(s.actId)?.name ?? "?", (id) => nameOf(leads.find((l) => l.personId === id)?.label ?? id), (id) => intensity.actletById.get(id));
  const here = new Set(leads.map((l) => l.personId));
  const quick = (sessionId ? intensity.sessionStates(sessionId) : [])
    .filter((s) => s.parts.every((p) => here.has(p.personId)))
    .sort((a, b) => stateValue(b) - stateValue(a) || labelOf(a).localeCompare(labelOf(b)));
  const onPhoto = new Set(first ? intensity.statesOn(first).map(finalStateKey) : []);

  function applyQuick(s: FinalState) {
    intensity.commit(
      items,
      // … with its presentation (2026-12-04)
      s.parts.map((p) => ({ personId: p.personId, actId: s.actId, actletIds: p.actletIds, men: menNow, exposure: p.exposure ?? null, details: p.details ?? null })),
      labelOf(s),
    );
  }

  /** The card's start for an act: what stands on the photo for these women, else the actlet the search found */
  function startFor(actId: string, viaActletId?: string, p: Participants = participants): CardStart {
    const state = first ? intensity.statesOn(first).find((s) => s.actId === actId) : undefined;
    const parts = state?.parts.filter((x) => p.women.includes(x.personId)) ?? [];
    const isSide = (id: string) => intensity.actletById.get(id)?.isSide;
    const isPartner = (id: string) => intensity.actletById.get(id)?.isPartner;
    const sideOf = (ids: string[]): Side | null => {
      const names = ids.filter(isSide).map((id) => intensity.actletById.get(id)!.name.toLowerCase());
      return names.includes("giving") && names.includes("receiving") ? "both" : names.includes("giving") ? "giving" : names.includes("receiving") ? "receiving" : null;
    };
    const sides = Object.fromEntries(parts.map((x) => [x.personId, sideOf(x.actletIds)]).filter(([, v]) => v !== null)) as Record<string, Side>;
    let sentence: Sentence | undefined;
    const [a, b] = p.women;
    const sa = a ? sides[a] : undefined;
    const sb = b ? sides[b] : undefined;
    if (sa === "both" && (b === undefined || sb === "both")) sentence = "mutual";
    else if (sa === "giving" && (b === undefined || sb === "receiving")) sentence = "forward";
    else if (sa === "receiving" && (b === undefined || sb === "giving")) sentence = "back";
    const actletIds = [...new Set(parts.flatMap((x) => x.actletIds).filter((id) => !isSide(id) && !isPartner(id)))];
    return { actletIds: viaActletId ? [...new Set([...actletIds, viaActletId])] : actletIds, sentence, sides };
  }

  function choose(row: Row, forceCard = false) {
    unpeek();
    if (participants.women.length === 0) {
      toast.message("Who takes part? Choose her first");
      whoRef.current?.focus();
      return;
    }
    const act = intensity.actById.get(row.actId);
    if (!act) return;
    const actlets = act.actlets ?? [];
    const giving = actlets.find((x) => x.isSide && x.name.toLowerCase() === "giving");
    const receiving = actlets.find((x) => x.isSide && x.name.toLowerCase() === "receiving");
    const sided = !!giving && !!receiving;
    // With a man, a side she cannot take drops out (giving Cunnilingus): the one left is set, not asked
    const fixed = sided ? fixedSide(participants, { giving: giving.notWithMan, receiving: receiving.notWithMan }) : null;
    const refines = actlets.some((x) => !x.isSide && !x.isPartner);
    if (forceCard || (sided && !fixed) || refines || row.via) {
      setCard({ hand: handKey, actId: row.actId, start: startFor(row.actId, row.via?.actletId) });
      return;
    }
    const partner = actlets.find((x) => x.isPartner && x.name === partnerNameFor(participants));
    const many = participants.women.length + participants.men >= 2;
    const sideIds = fixed && giving && receiving ? sideActletIds(fixed, { giving: giving.id, receiving: receiving.id }) : [];
    const entries: StateEntry[] = participants.women.map((w) => ({ personId: w, actId: act.id, actletIds: [...sideIds, ...(partner && many ? [partner.id] : [])], men: menNow }));
    const names = participants.women.map((w) => nameOf(leads.find((l) => l.personId === w)?.label ?? w)).join(", ");
    const who = fixed === "receiving" ? `Man → ${names}` : fixed === "giving" ? `${names} → Man` : names + (participants.men ? " + Man" : "");
    intensity.commit(items, entries, `${who} ${act.name}`);
    setQuery("");
  }

  function commitCard(entries: StateEntry[], signs: { personId: string; on: string[]; off: string[] }[], label: string) {
    intensity.commit(items, entries.map((e) => ({ ...e, men: menNow })), label, () => {
      for (const s of signs) {
        for (const id of s.off) intensity.setSign(items, [s.personId], id, false);
        for (const id of s.on) intensity.setSign(items, [s.personId], id, true, true);
      }
    });
    setCard(null);
    setQuery("");
    setActive(0);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function openState(s: FinalState) {
    unpeek();
    const man = s.parts.some((p) => p.actletIds.some((id) => intensity.actletById.get(id)?.isPartner && intensity.actletById.get(id)?.name === "Man"));
    const p: Participants = { women: s.parts.map((x) => x.personId), men: man ? Math.max(1, participants.men) : 0 };
    setParticipants(p);
    setCard({ hand: handKey, actId: s.actId, start: startFor(s.actId, undefined, p) });
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = Math.min(at + 1, rows.length - 1);
      setActive(next);
      if (rows[next]) peekAt(next, rows[next]!.actId, peek ? 150 : 600);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (at === 0 && !q) {
        unpeek();
        whoRef.current?.focus();
      } else {
        const next = Math.max(at - 1, 0);
        setActive(next);
        if (rows[next]) peekAt(next, rows[next]!.actId, peek ? 150 : 600);
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      const row = rows[at];
      if (row) choose(row, e.shiftKey);
    } else if (!query && /^[1-9]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      // 1–9 with the search empty: what was set on another photo of the session
      e.preventDefault();
      const s = quick[Number(e.key) - 1];
      if (s) applyQuick(s);
    } else if (e.key === "Escape" && query) {
      // Esc clears the search first; empty, it is the host's (the gallery panel closes)
      e.preventDefault();
      e.stopPropagation();
      setQuery("");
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
        {on?.others.length ? "Only people appearing are on this photo — they carry no intensity." : "Nobody of this session's models is on this photo."}
      </p>
    );
  }

  return (
    <div className="space-y-2" data-testid="photo-act-picker">
      {items.length > 1 && !hideTarget && (
        <p className={cn("text-[11px]", muted)} data-testid="picker-target">
          {items.length} photos · {participants.women.map((w) => nameOf(leads.find((l) => l.personId === w)?.label ?? w)).join(", ") || "nobody chosen"}
        </p>
      )}
      <PickerParticipants
        ref={whoRef}
        leads={leads}
        others={on?.others ?? []}
        men={men}
        manNotes={Object.fromEntries(intensity.menInfoOf(sessionId).map((m) => [m.position, m.note]))}
        value={participants}
        onChange={setParticipants}
        onAddMan={
          sessionId
            ? () => {
                intensity.setMen(sessionId, 1);
                setParticipants({ ...participants, men: 1 });
              }
            : undefined
        }
        avatarOf={(id) => intensity.castById.get(id)?.avatarUrl}
        onDone={() => inputRef.current?.focus()}
        focusTarget={needWho}
        dark={dark}
      />

      {participants.women.length > 0 && (
        <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]", muted)} data-testid="picker-peaks">
          Peak
          {participants.women.map((w) => (
            <span key={w} className="inline-flex items-center gap-1">
              {nameOf(leads.find((l) => l.personId === w)?.label ?? w)}
              <IntensityValue value={peaks.get(w) ?? null} max={intensity.catalog.max} className="text-[10px] leading-4" />
              {first && peakPhotos.get(w) === first.id && <Star size={10} aria-label="this photo is her peak" className="fill-current text-amber-400" />}
            </span>
          ))}
        </p>
      )}

      {openCard ? (
        <ActDetailCard
          key={`${openCard.actId}:${participants.women.join(",")}:${participants.men}`}
          intensity={intensity}
          items={items}
          participants={participants}
          actId={openCard.actId}
          start={openCard.start}
          peaks={peaks}
          leads={leads}
          onCommit={commitCard}
          onBack={() => {
            setCard(null);
            requestAnimationFrame(() => inputRef.current?.focus());
          }}
          dark={dark}
        />
      ) : (
        <>
          <label className={cn("flex items-center gap-1.5 rounded-md border px-2", dark ? "border-white/15 bg-white/5" : "border-border bg-background")}>
            <Search size={13} aria-hidden className={muted} />
            <input
              ref={inputRef}
              data-picker-focus={needWho ? undefined : true}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
                unpeek();
              }}
              onBlur={unpeek}
              onKeyDown={onKey}
              placeholder={needWho ? "Who takes part? (letters above)" : "Find an act…"}
              aria-label="Find an act"
              aria-controls="photo-act-rows"
              aria-activedescendant={rows[at] ? `photo-act-${rows[at]!.key}` : undefined}
              className="h-8 w-full bg-transparent text-sm outline-none placeholder:text-current placeholder:opacity-50"
            />
          </label>

          {!q && quick.length > 0 && (
            <section aria-labelledby="quick-states-title" data-testid="quick-acts">
              <h3 id="quick-states-title" className={cn("mb-1 text-[10px] font-semibold uppercase tracking-wide", muted)}>
                In this session
              </h3>
              <ul className="flex flex-wrap gap-1">
                {quick.map((s, i) => {
                  const label = labelOf(s);
                  const done = onPhoto.has(finalStateKey(s));
                  return (
                    <li key={finalStateKey(s)} className="min-w-0 max-w-full">
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => {
                          applyQuick(s);
                          inputRef.current?.focus();
                        }}
                        aria-label={`${i < 9 ? `${i + 1}: ` : ""}${label}${done ? ", on this photo" : ""}`}
                        aria-pressed={done}
                        className={cn(
                          "flex max-w-full items-center gap-1.5 rounded-md border py-0.5 pl-1 pr-1.5 text-left text-xs transition-colors duration-150",
                          done ? "border-primary/60 bg-primary/20" : dark ? "border-white/15 bg-white/5 hover:border-white/35 hover:bg-white/10" : "border-border bg-background hover:bg-muted",
                        )}
                      >
                        {i < 9 && <kbd className={cn("w-3 shrink-0 text-center font-mono text-[10px]", muted)}>{i + 1}</kbd>}
                        <IntensityValue value={stateValue(s)} max={intensity.catalog.max} className="text-[10px] leading-4" />
                        <span className="min-w-0 truncate">{label}</span>
                        {done && <Check size={12} aria-hidden className="shrink-0 text-primary" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <ul id="photo-act-rows" ref={listRef} role="listbox" aria-label="Acts" className="max-h-80 space-y-px overflow-y-auto" onMouseLeave={unpeek} onScroll={unpeek}>
            {q && rows.length === 0 && <li className={cn("px-1 py-2 text-xs", muted)}>No act matches “{query}”.</li>}
            {!q && needWho && <li className={cn("px-1 py-2 text-xs", muted)}>Choose who takes part — the column follows.</li>}
            {rows.map((row, i) => {
              const act = intensity.actById.get(row.actId);
              if (!act) return null;
              const ladder = act.ladderId ? ladderById.get(act.ladderId) : undefined;
              const prev = rows[i - 1] ? intensity.actById.get(rows[i - 1]!.actId) : undefined;
              const newLadder = !q && (i === 0 || row.heading || prev?.ladderId !== act.ladderId);
              const groups = [...new Set((act.actlets ?? []).filter((x) => !x.isSide && !x.isPartner).map((x) => x.groupName ?? x.name))];
              const sided = (act.actlets ?? []).some((x) => x.isSide);
              const raises = lowestPeak === null || act.level > lowestPeak;
              return (
                <li key={row.key} id={`photo-act-${row.key}`} role="option" aria-selected={i === at} data-row={i}>
                  {row.heading && <p className={cn("mt-1 px-1 text-[10px] font-semibold uppercase tracking-wide", muted)}>{row.heading}</p>}
                  {newLadder && (
                    <p className={cn("mt-1 flex items-center gap-1 px-1 text-[10px]", muted)}>
                      <span aria-hidden className={cn("h-2 w-2 rounded-full", ladder ? ladderColor(ladder.color).dot : "bg-slate-400/40")} />
                      {ladder?.name ?? "Other"}
                    </p>
                  )}
                  <button
                    type="button"
                    tabIndex={-1}
                    onMouseMove={() => setActive(i)}
                    onMouseEnter={() => peekAt(i, row.actId, peek ? 150 : 400)}
                    onClick={() => choose(row)}
                    aria-label={`${act.name}${row.via ? ` · ${row.via.label}` : ""}`}
                    title={act.description ?? undefined}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md border-l-2 px-1.5 py-1 text-left text-sm transition-colors",
                      ladder ? ladderColor(ladder.color).edge : "border-transparent",
                      i === at ? (dark ? "bg-white/15" : "bg-muted") : dark ? "hover:bg-white/10" : "hover:bg-muted/60",
                    )}
                  >
                    <IntensityValue value={act.level} max={intensity.catalog.max} className="text-[10px] leading-4" />
                    <span className="min-w-0 flex-1 truncate">
                      {act.name}
                      {row.via && <span className={cn("ml-1.5 text-[10px]", muted)} data-testid="actlet-via">· {row.via.label}</span>}
                    </span>
                    {q && <span className={cn("shrink-0 text-[10px]", muted)}>{act.scenarioName}</span>}
                    {(groups.length > 0 || sided) && (
                      <span className={cn("max-w-[7rem] shrink-0 truncate text-[10px]", muted)} title="Opens its card">
                        ◇ {[...(sided ? ["direction"] : []), ...groups].join(" · ")}
                      </span>
                    )}
                    {!row.via && raises && participants.women.length > 0 && (
                      <ArrowUp size={11} aria-label={`above her peak ${lowestPeak === null ? "" : formatIntensity(lowestPeak)}`} className="shrink-0 text-emerald-400" />
                    )}
                    <ChevronRight size={12} aria-hidden className={cn("shrink-0", muted, i === at ? "opacity-100" : "opacity-0")} />
                  </button>
                </li>
              );
            })}
          </ul>
          <p className={cn("px-1 text-[10px]", muted)}>
            {quick.length ? "1–9 as before · " : ""}⏎ set · ⇧⏎ card · ↑ who · ← → photo · Esc
          </p>
        </>
      )}

      {peek && !openCard && intensity.actById.get(peek.actId) && (
        <ActAnchorPreview actId={peek.actId} actName={intensity.actById.get(peek.actId)!.name} rect={peek.rect} max={intensity.catalog.max} />
      )}

      {first && items.length === 1 && <PhotoActStates intensity={intensity} item={first} onOpen={openState} dark={dark} />}
    </div>
  );
}
