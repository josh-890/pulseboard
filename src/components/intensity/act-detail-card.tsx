"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { IntensityValue } from "./intensity-value";
import { DetailsSizeIcon } from "./details-size-icon";
import { DETAILS_HINTS, DETAILS_SIZES, EXPOSURE_CLEAR, EXPOSURE_GRADES, presentationLabel, presentationPoints } from "@/lib/intensity-presentation";
import { actValue, effectiveExtras, extrasForScenario, formatPoints, markedPoints } from "@/lib/intensity";
import {
  directionMode,
  fixedSide,
  labelActlets,
  menOf,
  partnerNameFor,
  sentenceOfSide,
  sideActletIds,
  sidesOfSentence,
  sidesOpen,
  type Participants,
  type Sentence,
  type Side,
} from "@/lib/intensity-participants";
import type { GalleryItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { PhotoIntensity, StateEntry } from "./use-photo-intensity";
import type { PhotoLead } from "./photo-intensity";

/** What the card opens with: the actlets already chosen (from the photo, or the search) and the direction */
export type CardStart = { actletIds: string[]; sentence?: Sentence; sides?: Record<string, Side>; cndActId?: string | null };

export type ActDetailCardProps = {
  intensity: PhotoIntensity;
  items: GalleryItem[];
  participants: Participants;
  actId: string;
  start: CardStart;
  /** Their current peaks, by person */
  peaks: Map<string, number | null>;
  leads: PhotoLead[];
  onCommit: (entries: StateEntry[], signs: { personId: string; on: string[]; off: string[] }[], label: string) => void;
  onBack: () => void;
  dark?: boolean;
};

type Option = { id: string | null; label: string; points?: number; suggested?: boolean; icon?: ReactNode; title?: string };
type Line =
  | { key: string; kind: "radio"; label: string; options: Option[]; value: string | null; required?: boolean; hint?: string; set: (v: string | null) => void }
  | { key: string; kind: "multi"; label: string; options: Option[]; value: Set<string>; set: (v: Set<string>) => void; toggle?: (id: string) => void };

const nameOf = (label: string) => label.replace(/ \(.*\)$/, "");

/** A Composer camera tag on the photo suggests a Details size (2026-12-04) */
const DETAILS_BY_TAG: Record<string, number> = { "full-body": 1, "close-up": 5, macro: 6 };

// ③ The act's detail card (2026-12-02, grilling round 3): in place of the list,
// one fixed line per dimension — the direction first (when the act has sides),
// then each actlet group with an explicit "—", the actlets of their own, Control
// & Dignity, and the signs per woman — and the sum with the peak it reaches.
// ↑↓ line · ←→ or a digit chooses · ⏎ sets it all · Esc back to the list.
export function ActDetailCard({ intensity, items, participants, actId, start, peaks, leads, onCommit, onBack, dark }: ActDetailCardProps) {
  const act = intensity.actById.get(actId)!;
  const actlets = (act.actlets ?? []).map((x) => ({ ...x, actId }));
  const side = { giving: actlets.find((x) => x.isSide && x.name.toLowerCase() === "giving"), receiving: actlets.find((x) => x.isSide && x.name.toLowerCase() === "receiving") };
  const sided = !!side.giving && !!side.receiving;
  const partner = actlets.find((x) => x.isPartner && x.name === partnerNameFor(participants));
  const mode = directionMode(participants, sided);
  // A side no woman takes with a man (giving Cunnilingus) drops out; one left is set, not asked
  const notWithMan = { giving: side.giving?.notWithMan, receiving: side.receiving?.notWithMan };
  const open = sidesOpen(participants, notWithMan);
  const fixed = sided ? fixedSide(participants, notWithMan) : null;
  const women = participants.women;
  const nameById = new Map(leads.map((l) => [l.personId, nameOf(l.label)]));
  const first = items[0];

  // The refinements: groups (one each) and actlets of their own (each a line)
  const groupMap = new Map<string, { name: string; actlets: typeof actlets }>();
  for (const x of actlets) {
    if (x.isSide || x.isPartner || !x.groupId) continue;
    const g = groupMap.get(x.groupId) ?? { name: x.groupName ?? "Choice", actlets: [] };
    g.actlets.push(x);
    groupMap.set(x.groupId, g);
  }
  const groups = [...groupMap.entries()];
  const loose = actlets.filter((x) => !x.isSide && !x.isPartner && !x.groupId);
  const cndActs = act.scenarioId === intensity.scenarioIds.cnd ? [] : (intensity.catalog.scenarios.find((s) => s.id === intensity.scenarioIds.cnd)?.acts ?? []);
  const signs = intensity.catalog.signs ?? [];

  // The Region (2026-12-04): checkboxes, Pussy chosen where nothing of it is
  const regionActlets = actlets.filter((x) => x.isRegion);
  const [chosen, setChosen] = useState<Set<string>>(() => {
    const ids = new Set(start.actletIds);
    const pussy = regionActlets.find((x) => x.name === "Pussy");
    if (pussy && !regionActlets.some((x) => ids.has(x.id))) ids.add(pussy.id);
    return ids;
  });
  const [sentence, setSentence] = useState<Sentence | null>(() => (fixed && mode === "sentence" ? sentenceOfSide(fixed) : (start.sentence ?? null)));
  const [sides, setSides] = useState<Record<string, Side>>(() => (fixed && mode === "perWoman" ? { [women[0]!]: fixed } : (start.sides ?? {})));
  const [cnd, setCnd] = useState<string | null>(start.cndActId ?? null);
  // Signs per woman as on the photo now
  const signsNow = new Map<string, Set<string>>();
  for (const w of women) {
    const lead = leads.find((l) => l.personId === w);
    signsNow.set(w, new Set(first && lead ? intensity.signsOn(first, lead.contributionId).map((x) => x.id) : []));
  }
  const [signPick, setSignPick] = useState<Map<string, Set<string>>>(() => new Map(signsNow));
  // Presentation (2026-12-04): Exposure and Details, as on the first photo for the first woman
  const shown = act.presentation ?? null;
  const firstLead = leads.find((l) => l.personId === women[0]);
  const shownNow = first && firstLead ? intensity.shownOn(first.id, firstLead.contributionId, actId) : null;
  const [exposure, setExposure] = useState<number>(shownNow?.exposure ?? EXPOSURE_CLEAR);
  const [details, setDetails] = useState<number | null>(shownNow?.details ?? null);
  const detailsSuggested = (() => {
    const sizes = items.map((it) => Math.max(-1, ...(it.tags ?? []).map((t) => DETAILS_BY_TAG[t.name] ?? -1)));
    return sizes.length > 0 && sizes.every((x) => x === sizes[0]) && sizes[0]! >= 0 ? sizes[0]! : null;
  })();
  const [at, setAt] = useState(0);
  const [missing, setMissing] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);

  const suggestedOf = (x: (typeof actlets)[number]) => {
    const sets = x.tagSets ?? (x.tagIds ?? []).map((t) => [t]);
    return sets.length > 0 && items.every((it) => sets.every((set) => it.tags?.some((tag) => set.includes(tag.id))));
  };

  const lines: Line[] = [];
  if (mode === "sentence") {
    const [a, b] = women;
    const left = nameById.get(a!) ?? "?";
    const right = b ? (nameById.get(b) ?? "?") : "Man";
    lines.push({
      key: "direction",
      kind: "radio",
      label: "Direction",
      required: true,
      options: [
        { id: "forward", label: `${left} → ${right}` },
        { id: "back", label: `${right} → ${left}` },
        { id: "mutual", label: "both ways" },
      ].filter((o) => b !== undefined || open.includes(o.id === "forward" ? "giving" : o.id === "back" ? "receiving" : "both")),
      value: sentence,
      set: (v) => setSentence(v as Sentence | null),
    });
  } else if (mode === "perWoman") {
    for (const w of women) {
      lines.push({
        key: `side:${w}`,
        kind: "radio",
        label: nameById.get(w) ?? "?",
        required: true,
        options: [
          { id: "giving", label: "giving" },
          { id: "receiving", label: "receiving" },
          { id: "both", label: "both" },
        ].filter((o) => open.includes(o.id as Side)),
        value: sides[w] ?? null,
        set: (v) => setSides((prev) => (v ? { ...prev, [w]: v as Side } : Object.fromEntries(Object.entries(prev).filter(([k]) => k !== w)))),
      });
    }
  }
  const presentationLines = (): Line[] =>
    shown
      ? [
          {
            key: "exposure",
            kind: "radio",
            label: "Exposure",
            options: EXPOSURE_GRADES.map((g, i) => ({ id: `e${i}`, label: g, title: shown.anchors?.[i] })),
            value: `e${exposure}`,
            hint: shown.anchors?.[exposure],
            set: (v) => setExposure(v ? Number(v.slice(1)) : EXPOSURE_CLEAR),
          },
          {
            key: "details",
            kind: "radio",
            label: "Details",
            options: [
              { id: null, label: "—", title: "Not said — counts as M" },
              ...DETAILS_SIZES.map((d, i) => ({ id: `d${i}`, label: d, icon: <DetailsSizeIcon size={i} />, suggested: detailsSuggested === i && details === null, title: `${d} — ${DETAILS_HINTS[i]}` })),
            ],
            value: details === null ? null : `d${details}`,
            set: (v) => setDetails(v ? Number(v.slice(1)) : null),
          },
        ]
      : [];
  // Exposure and Details follow the Region, or come first among the refinements
  if (!groups.some(([, g]) => g.name === "Region" || g.actlets.some((x) => x.isRegion))) lines.push(...presentationLines());
  for (const [gid, g] of groups) {
    const region = g.name === "Region";
    if (g.actlets.some((x) => x.isRegion)) {
      // Checkboxes (2026-12-04): several regions, the highest counts; Delta is Pussy and Anus as one view — it ticks both
      const byName = (n: string) => g.actlets.find((x) => x.name === n);
      const delta = byName("Delta");
      const both = [byName("Pussy"), byName("Anus")].filter((x) => x !== undefined);
      lines.push({
        key: `region:${gid}`,
        kind: "multi",
        label: g.name,
        options: g.actlets.map((x) => ({
          id: x.id,
          label: x === delta ? "as one view (Delta)" : x.name,
          points: x.points,
          suggested: suggestedOf(x),
          title: x === delta ? "Pussy, perineum and anus as one view — ticks both" : undefined,
        })),
        value: new Set(g.actlets.filter((x) => chosen.has(x.id)).map((x) => x.id)),
        set: () => {},
        toggle: (id) =>
          setChosen((prev) => {
            const next = new Set(prev);
            if (next.has(id)) {
              next.delete(id);
              if (delta && both.some((x) => x.id === id)) next.delete(delta.id);
            } else {
              next.add(id);
              if (delta && id === delta.id) both.forEach((x) => next.add(x.id));
            }
            return next;
          }),
      });
      lines.push(...presentationLines());
      continue;
    }
    lines.push({
      key: `group:${gid}`,
      kind: "radio",
      label: g.name,
      // The Region's unmarked default is Pussy (2026-12-04)
      options: [{ id: null, label: region ? "Pussy" : "—" }, ...g.actlets.map((x) => ({ id: x.id, label: x.name, points: x.points, suggested: suggestedOf(x) }))],
      value: g.actlets.find((x) => chosen.has(x.id))?.id ?? null,
      set: (v) =>
        setChosen((prev) => {
          const next = new Set([...prev].filter((id) => !g.actlets.some((x) => x.id === id)));
          if (v) next.add(v);
          return next;
        }),
    });
    if (region) lines.push(...presentationLines());
  }
  for (const x of loose) {
    lines.push({
      key: `actlet:${x.id}`,
      kind: "radio",
      label: x.name,
      options: [{ id: null, label: "—" }, { id: x.id, label: "✓", points: x.points, suggested: suggestedOf(x) }],
      value: chosen.has(x.id) ? x.id : null,
      set: (v) =>
        setChosen((prev) => {
          const next = new Set(prev);
          if (v) next.add(x.id);
          else next.delete(x.id);
          return next;
        }),
    });
  }
  if (cndActs.length) {
    lines.push({
      key: "cnd",
      kind: "radio",
      label: "Control & Dignity",
      options: [{ id: null, label: "—" }, ...cndActs.map((a) => ({ id: a.id, label: a.name }))],
      value: cnd,
      set: setCnd,
    });
  }
  if (signs.length) {
    for (const w of women) {
      const picked = signPick.get(w) ?? new Set<string>();
      lines.push({
        key: `signs:${w}`,
        kind: "multi",
        label: women.length > 1 ? `Signs ${nameById.get(w)}` : "Signs",
        // Several at once with three or more in a partner act (2026-12-02): its sign is suggested
        options: signs.map((x) => ({
          id: x.id,
          label: x.name,
          points: x.points,
          suggested: act.scenarioId === intensity.scenarioIds.partner && participants.women.length + participants.men >= 3 && /several/i.test(x.name),
        })),
        value: picked,
        set: (v) => setSignPick((prev) => new Map(prev).set(w, v)),
      });
    }
  }

  const toggleSign = (line: Extract<Line, { kind: "multi" }>, id: string) => {
    const sign = signs.find((x) => x.id === id);
    const next = new Set(line.value);
    if (next.has(id)) next.delete(id);
    else {
      // One of a group per person and photo
      if (sign?.groupId) for (const o of signs) if (o.groupId === sign.groupId) next.delete(o.id);
      next.add(id);
    }
    line.set(next);
  };

  // Each woman's side, from the sentence or her own line
  const sideOf = (w: string): Side | null => (mode === "sentence" ? (sentence ? (sidesOfSentence(participants, sentence)[w] ?? null) : null) : mode === "perWoman" ? (sides[w] ?? null) : null);
  const ready = mode === "none" || women.every((w) => sideOf(w) !== null);

  const actletIdsOf = (w: string) => [
    ...(sided && sideOf(w) ? sideActletIds(sideOf(w)!, { giving: side.giving!.id, receiving: side.receiving!.id }) : []),
    ...(partner && participants.women.length + participants.men >= 2 ? [partner.id] : []),
    ...chosen,
  ];

  // The value each woman reaches here — her extras counted as the act's column takes them
  const valueOf = (w: string) => {
    const lead = leads.find((l) => l.personId === w);
    if (!lead) return null;
    const pts = markedPoints(actletIdsOf(w), (id) => intensity.actletById.get(id)?.points, (id) => !!intensity.actletById.get(id)?.isRegion);
    const signPts =
      [...(signPick.get(w) ?? [])].reduce((s, id) => s + (intensity.signById.get(id)?.points ?? 0), 0) +
      // The chosen men's relation (2026-12-03)
      (participants.men > 0 ? intensity.menRelation(first ? intensity.peopleOn(first).sessionId : null, menOf(participants)) : 0);
    const byId = new Map(intensity.catalog.extras.map((e) => [e.id, e]));
    const inherited = lead.extraIds.map((id) => byId.get(id)).filter((e) => e !== undefined);
    const ex = intensity.extrasOf(lead, actId);
    const own = ex.selected.filter((id) => !lead.extraIds.includes(id)).map((extraId) => ({ extraId, mode: "ADD" as const }));
    const drop = lead.extraIds.filter((id) => !ex.selected.includes(id)).map((extraId) => ({ extraId, mode: "DROP" as const }));
    const { counted } = extrasForScenario(effectiveExtras(inherited, [...own, ...drop], byId), act.scenarioId);
    // … and the presentation through the ladder's matrix (2026-12-04)
    const shownPts = presentationPoints(shown?.matrix, exposure, details);
    return actValue(act.level + pts + signPts + shownPts, counted, intensity.catalog.max);
  };

  function commit() {
    if (!ready) {
      setMissing(true);
      setAt(0);
      return;
    }
    const said = shown ? { exposure: exposure === EXPOSURE_CLEAR ? null : exposure, details } : {};
    const entries: StateEntry[] = women.map((w) => ({ personId: w, actId, actletIds: actletIdsOf(w), ...said }));
    if (cnd) {
      const to = women.filter((w) => sideOf(w) !== "giving");
      for (const w of to.length ? to : women) entries.push({ personId: w, actId: cnd, actletIds: [] });
    }
    const signChanges = women.map((w) => {
      const now = signsNow.get(w) ?? new Set<string>();
      const want = signPick.get(w) ?? new Set<string>();
      return { personId: w, on: [...want].filter((id) => !now.has(id)), off: [...now].filter((id) => !want.has(id)) };
    });
    const who = mode === "sentence" && sentence ? lines[0]!.options.find((o) => o.id === sentence)!.label : women.map((w) => nameById.get(w)).join(", ") + (participants.men ? " + Man" : "");
    const extras = labelActlets([...chosen].map((id) => intensity.actletById.get(id)).filter((x) => x !== undefined)).map((x) => x.name);
    const presented = shown ? presentationLabel({ exposure, details }) : "";
    if (presented) extras.push(presented);
    onCommit(entries, signChanges, `${who} ${act.name}${extras.length ? ` · ${extras.join(" · ")}` : ""}`);
  }

  function onKey(e: React.KeyboardEvent<HTMLDivElement>) {
    const line = lines[at];
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onBack();
    } else if (e.key === "Enter") {
      e.preventDefault();
      commit();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setAt((i) => Math.max(0, Math.min(lines.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (line?.kind === "radio" && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
      e.preventDefault();
      const i = line.options.findIndex((o) => o.id === line.value);
      const n = line.options.length;
      const next = line.options[(Math.max(i, 0) + (e.key === "ArrowRight" ? 1 : n - 1)) % n]!;
      line.set(next.id);
      setMissing(false);
    } else if (line && /^[0-9]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      const d = Number(e.key);
      if (line.kind === "radio") {
        // A line with "—" first counts it as 0; the direction counts from 1
        const o = line.options[0]?.id === null ? line.options[d] : line.options[d - 1];
        if (o) line.set(o.id);
      } else {
        const o = line.options[d - 1];
        if (o?.id) (line.toggle ?? ((id: string) => toggleSign(line, id)))(o.id);
      }
      setMissing(false);
    }
  }

  const muted = dark ? "text-white/55" : "text-muted-foreground";
  const optionClass = (on: boolean, suggested?: boolean) =>
    cn(
      "inline-flex items-center gap-1 rounded-full border px-2 py-px text-[11px] transition-colors duration-150",
      on ? "border-primary/60 bg-primary/25" : dark ? "border-white/15 text-white/70 hover:border-white/40 hover:text-white" : "border-border text-muted-foreground hover:text-foreground",
      suggested && !on && "border-dashed border-primary/60",
    );

  return (
    <div
      ref={ref}
      tabIndex={0}
      data-picker-focus
      onKeyDown={onKey}
      aria-label={`${act.name} — details`}
      data-testid="act-detail-card"
      className={cn("space-y-1.5 rounded-md border p-2 focus-visible:outline-none", dark ? "border-white/15 bg-white/5" : "border-border bg-background")}
    >
      <div className="flex items-center gap-1.5">
        <button type="button" tabIndex={-1} onClick={onBack} aria-label="Back to the acts" title="Back (Esc)" className={cn("rounded p-0.5", dark ? "hover:bg-white/10" : "hover:bg-muted")}>
          <ArrowLeft size={13} aria-hidden />
        </button>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{act.name}</span>
        <IntensityValue value={act.level} max={intensity.catalog.max} className="text-[10px] leading-4" />
      </div>
      <ul className="space-y-1" aria-label="Details">
        {lines.map((line, i) => (
          <li
            key={line.key}
            data-testid={`card-line-${line.key.split(":")[0]}`}
            onMouseDown={() => setAt(i)}
            className={cn("flex flex-wrap items-center gap-1 rounded px-1 py-0.5", i === at && (dark ? "bg-white/10" : "bg-muted/70"))}
          >
            <span className={cn("w-24 shrink-0 truncate text-[11px]", muted, line.kind === "radio" && line.required && missing && line.value === null && "text-amber-400")}>
              {line.label}
              {line.kind === "radio" && line.required && <span aria-hidden> *</span>}
            </span>
            {line.options.map((o, k) => {
              const on = line.kind === "radio" ? line.value === o.id : !!o.id && line.value.has(o.id);
              const digit = line.kind === "radio" ? (line.options[0]?.id === null ? k : k + 1) : k + 1;
              return (
                <button
                  key={o.id ?? "none"}
                  type="button"
                  tabIndex={-1}
                  role={line.kind === "radio" ? "radio" : "checkbox"}
                  aria-checked={on}
                  aria-label={`${line.label} ${o.label}`}
                  onClick={() => {
                    setAt(i);
                    setMissing(false);
                    if (line.kind === "radio") line.set(o.id);
                    else if (o.id) (line.toggle ?? ((id: string) => toggleSign(line, id)))(o.id);
                    ref.current?.focus();
                  }}
                  title={o.suggested ? `${o.title ? `${o.title} · ` : ""}suggested — the photo carries its tags` : o.title}
                  className={optionClass(on, o.suggested)}
                  data-suggested={o.suggested || undefined}
                >
                  {/* Always laid out, shown on the active line only — a digit appearing on mousedown shifted the options, so the first click missed (2026-12-04) */}
                  {digit <= 9 && <kbd aria-hidden className={cn("font-mono text-[9px]", muted, i !== at && "invisible")}>{digit}</kbd>}
                  {o.icon}
                  {o.label}
                  {o.points !== undefined && o.points !== 0 && <span className={cn("text-[10px] tabular-nums", muted)}>{formatPoints(o.points)}</span>}
                  {on && o.id !== null && <Check size={10} aria-hidden className="text-primary" />}
                </button>
              );
            })}
            {line.kind === "radio" && line.hint && (
              <span data-testid="card-hint" className={cn("w-full pl-24 text-[10px] italic", muted)}>
                {line.hint}
              </span>
            )}
          </li>
        ))}
      </ul>
      <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-1.5 text-[11px]", dark ? "border-white/10" : "border-border")} data-testid="card-sum">
        {women.map((w) => {
          const v = valueOf(w);
          const peak = peaks.get(w) ?? null;
          const raises = v !== null && (peak === null || v > peak);
          return (
            <span key={w} className="inline-flex items-center gap-1">
              <span className={muted}>{nameById.get(w)}</span>
              <IntensityValue value={v} max={intensity.catalog.max} className="text-[10px] leading-4" />
              <span className={cn("text-[10px]", muted)}>
                peak {peak === null ? "—" : peak}
                {raises && <span className="text-emerald-400"> → {v} ↑</span>}
              </span>
            </span>
          );
        })}
        <button
          type="button"
          tabIndex={-1}
          onClick={commit}
          className={cn("ml-auto rounded-md px-2 py-0.5 text-[11px] font-medium", ready ? "bg-primary text-primary-foreground" : dark ? "bg-white/10 text-white/50" : "bg-muted text-muted-foreground")}
        >
          Set ⏎
        </button>
      </div>
      {missing && !ready && <p className="text-[10px] text-amber-400">Choose the direction first.</p>}
      <p className={cn("text-[10px]", muted)}>↑↓ line · ←→ or digit choose · ⏎ set · Esc back</p>
    </div>
  );
}
