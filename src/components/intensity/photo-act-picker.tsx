"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, Camera, Check, ChevronDown, ChevronRight, Minus, Search, Users } from "lucide-react";
import { formatIntensity } from "@/lib/intensity";
import type { GalleryItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { ActRole, ActState, PhotoIntensity } from "./use-photo-intensity";
import type { PhotoLead } from "./photo-intensity";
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
export type ArmedAct = { label: string; parts: { actId: string; personIds: string[] }[] };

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
};

const PAIR = /^(.*) \((giving|receiving)\)$/;

/** A column's acts as rows — a giving/receiving pair folds into one */
function rowsOf(s: { id: string; name: string; acts: { id: string; name: string; description: string | null; level: number }[] }, scenarioName: string): Row[] {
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
    out.push({ key: `${s.id}:${a.id}`, name: a.name, description: a.description, scenarioId: s.id, scenarioName, act: { id: a.id, level: a.level } });
  }
  return out;
}

const ROLES: ActRole[] = ["giving", "receiving", "both"];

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
  const suggested = first ? intensity.suggestedScenarioId(first, chosen[0]) : null;
  const scenarios = intensity.catalog.scenarios.filter((s) => s.acts.length > 0);

  const [query, setQuery] = useState("");
  // A tab picked by hand holds while the photos suggest the same column
  const [tabPick, setTabPick] = useState<{ suggested: string | null; tab: string } | null>(null);
  const tab = (tabPick && tabPick.suggested === suggested ? tabPick.tab : null) ?? suggested ?? scenarios[0]?.id ?? null;
  const [active, setActive] = useState(0);
  // The act whose own extras are unfolded (one person chosen, the act ticked)
  const [expanded, setExpanded] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const q = query.trim().toLowerCase();
  const rows: Row[] = q
    ? scenarios.flatMap((s) => rowsOf(s, s.name).filter((r) => r.name.toLowerCase().includes(q) || (r.description ?? "").toLowerCase().includes(q)))
    : rowsOf(scenarios.find((s) => s.id === tab) ?? { id: "", name: "", acts: [] }, "");
  const at = Math.min(active, Math.max(0, rows.length - 1));
  // The highlighted row is a giving/receiving pair: the people show their side
  const activePair = !!rows[at]?.pair;

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-row="${at}"]`)?.scrollIntoView({ block: "nearest" });
  }, [at]);

  /** Who gets which act for a row: a pair splits the chosen people by their role */
  function partsOf(row: Row): { actId: string; personIds: string[] }[] {
    if (row.act) return [{ actId: row.act.id, personIds: chosen }];
    const p = row.pair!;
    const givers = chosen.filter((id) => intensity.roleOf(id) !== "receiving");
    const receivers = chosen.filter((id) => intensity.roleOf(id) !== "giving");
    return [
      ...(givers.length ? [{ actId: p.giving.id, personIds: givers }] : []),
      ...(receivers.length ? [{ actId: p.receiving.id, personIds: receivers }] : []),
    ];
  }

  function stateOf(row: Row): { ticked: ActState; linked: ActState } {
    const states = partsOf(row).map((part) => intensity.stateAt(items, part.personIds, part.actId));
    const all = (k: "ticked" | "linked"): ActState =>
      states.length === 0 ? "none" : states.every((x) => x[k] === "all") ? "all" : states.every((x) => x[k] === "none") ? "none" : "some";
    return { ticked: all("ticked"), linked: all("linked") };
  }

  const nameOf = (id: string) => (leads.find((l) => l.personId === id)?.label ?? id).replace(/ \(.*\)$/, "");

  function pick(row: Row) {
    if (chosen.length === 0) return;
    const parts = partsOf(row);
    if (onArm) {
      const label = row.pair ? `${row.name} · ${chosen.map((id) => `${nameOf(id)} ${intensity.roleOf(id)}`).join(", ")}` : row.name;
      onArm({ label, parts });
      return;
    }
    if (stateOf(row).linked === "all") for (const part of parts) intensity.unlink(items, part.personIds, part.actId);
    else for (const part of parts) if (intensity.stateAt(items, part.personIds, part.actId).linked !== "all") intensity.apply(items, part.personIds, part.actId);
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
                title={s.id === suggested ? "Suggested by who is on the photo" : undefined}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors duration-150",
                  on ? "bg-primary text-primary-foreground" : dark ? "bg-white/10 text-white/70 hover:bg-white/15" : "bg-muted hover:bg-muted/70",
                )}
              >
                {s.name}
                {s.id === suggested && <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", on ? "bg-primary-foreground" : "bg-primary")} />}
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
                  {formatIntensity(row.act ? row.act.level : Math.min(row.pair!.giving.level, row.pair!.receiving.level))}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {row.name}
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
        {onArm ? "⏎ arms the act — then P links it on each photo, ⇧P takes it off" : "⏎ tick and link · again: unlink · ⇧⏎ extras · ↑↓ · ← → photo · Esc"}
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
