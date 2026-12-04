import {
  actletBonus,
  actValue,
  sessionExtraIds,
  signPoints,
  menRelationCandidates,
  relationPoints,
  effectiveExtras,
  explainActValue,
  sessionIntensity,
  type ActExtraOverride,
  extrasForScenario,
} from "@/lib/intensity";
import { presentationPoints, type Presentation } from "@/lib/intensity-presentation";
import type { SessionIntensity } from "@/lib/services/intensity-service";
import type { SessionIntensityCatalog } from "./types";

// The intensity panel's state (ADR-0036): per contribution its extras and its
// acts. Changes apply optimistically and are saved behind them; the same
// reducer mirrors what the server does, so the screen and the store agree.

export type PanelAct = {
  id: string | null;
  actId: string;
  notes: string | null;
  overrides: ActExtraOverride[];
  mediaIds: string[];
  /** Actlets ticked on it, and those marked per evidence photo (2026-11-29) */
  actletIds?: string[];
  marks?: Record<string, string[]>;
  /** The men named per photo (2026-12-03) — absent: all of the session's */
  men?: Record<string, number[]>;
  /** Per photo, the relations to the women doing it with her there (2026-12-03): extra ids, from the Connections */
  withWomen?: Record<string, string[]>;
  /** The same, named — "Twin with Jana" (2026-12-03) */
  withWomenNamed?: Record<string, { extraId: string; label: string }[]>;
  /** Presentation per photo (2026-12-04): Exposure grade and Details size, where said */
  shown?: Record<string, Presentation>;
};
export type PersonState = {
  /** The extras set on the session */
  extraIds: string[];
  acts: PanelAct[];
  /** The person's standing extras that apply here (2026-11-30) — inherited, not set on the session */
  standingIds?: string[];
  /** Signs marked on photos for the person (2026-11-30): photo id → sign ids */
  signs?: Record<string, string[]>;
  /** The session's men on camera and each one's relation (2026-12-03) */
  menCount?: number;
  sessionMen?: { position: number; relationExtraId: string | null; note?: string | null }[];
};
export type PanelState = Record<string, PersonState>;

export type RestoreItem = { contributionId: string; actId: string; notes: string | null; overrides: ActExtraOverride[]; mediaIds: string[] };

export type PanelChange =
  | { kind: "extras"; entries: { contributionId: string; extraIds: string[] }[] }
  | { kind: "tick"; contributionIds: string[]; actId: string; ticked: boolean }
  | { kind: "actExtras"; contributionId: string; actId: string; overrides: ActExtraOverride[] }
  | { kind: "note"; contributionId: string; actId: string; notes: string | null }
  | { kind: "evidence"; contributionId: string; actId: string; mediaIds: string[] }
  | { kind: "actlet"; contributionId: string; actId: string; actletId: string; ticked: boolean }
  | { kind: "restore"; items: RestoreItem[] };

export function initialPanelState(contributions: SessionIntensity): PanelState {
  const byPerson = new Map(contributions.map((c) => [c.person.id, c]));
  return Object.fromEntries(
    contributions.map((c) => [
      c.id,
      {
        extraIds: c.extraIds,
        // A relation counts only in an act they do together: the other woman linked to the same act on the same photo
        acts: c.acts.map((a) => ({
          ...a,
          withWomen: Object.fromEntries(
            a.mediaIds.map((m) => [
              m,
              (c.related ?? [])
                .filter((r) => byPerson.get(r.personId)?.acts.some((o) => o.actId === a.actId && o.mediaIds.includes(m)))
                .map((r) => r.extraId),
            ]),
          ),
          withWomenNamed: Object.fromEntries(
            a.mediaIds.map((m) => [
              m,
              (c.related ?? [])
                .filter((r) => byPerson.get(r.personId)?.acts.some((o) => o.actId === a.actId && o.mediaIds.includes(m)))
                .map((r) => ({ extraId: r.extraId, label: `${r.role} with ${byPerson.get(r.personId)!.person.name}` })),
            ]),
          ),
        })),
        standingIds: c.standing.filter((x) => !x.off).map((x) => x.extraId),
        signs: c.signs,
        menCount: c.menOnCamera ?? 0,
        sessionMen: c.men,
      },
    ]),
  );
}

function withPerson(state: PanelState, id: string, fn: (p: PersonState) => PersonState): PanelState {
  const p = state[id];
  return p ? { ...state, [id]: fn(p) } : state;
}

export function reducePanel(state: PanelState, change: PanelChange): PanelState {
  switch (change.kind) {
    case "extras":
      return change.entries.reduce((s, e) => withPerson(s, e.contributionId, (p) => ({ ...p, extraIds: e.extraIds })), state);
    case "tick":
      return change.contributionIds.reduce(
        (s, id) =>
          withPerson(s, id, (p) => {
            const has = p.acts.some((a) => a.actId === change.actId);
            if (change.ticked) return has ? p : { ...p, acts: [...p.acts, { id: null, actId: change.actId, notes: null, overrides: [], mediaIds: [] }] };
            return { ...p, acts: p.acts.filter((a) => a.actId !== change.actId) };
          }),
        state,
      );
    case "actExtras":
      return withPerson(state, change.contributionId, (p) => ({
        ...p,
        acts: p.acts.map((a) => (a.actId === change.actId ? { ...a, overrides: change.overrides } : a)),
      }));
    case "note":
      return withPerson(state, change.contributionId, (p) => ({
        ...p,
        acts: p.acts.map((a) => (a.actId === change.actId ? { ...a, notes: change.notes } : a)),
      }));
    case "evidence":
      return withPerson(state, change.contributionId, (p) => ({
        ...p,
        acts: p.acts.map((a) => (a.actId === change.actId ? { ...a, mediaIds: change.mediaIds } : a)),
      }));
    case "actlet":
      // Unticking an actlet takes its marks off the photos too (2026-11-29)
      return withPerson(state, change.contributionId, (p) => ({
        ...p,
        acts: p.acts.map((a) => {
          if (a.actId !== change.actId) return a;
          const ids = (a.actletIds ?? []).filter((id) => id !== change.actletId);
          const marks = change.ticked
            ? a.marks
            : Object.fromEntries(Object.entries(a.marks ?? {}).map(([m, xs]) => [m, xs.filter((x) => x !== change.actletId)]));
          return { ...a, actletIds: change.ticked ? [...ids, change.actletId] : ids, marks };
        }),
      }));
    case "restore":
      return change.items.reduce(
        (s, it) =>
          withPerson(s, it.contributionId, (p) => ({
            ...p,
            acts: [
              ...p.acts.filter((a) => a.actId !== it.actId),
              { id: null, actId: it.actId, notes: it.notes, overrides: it.overrides, mediaIds: it.mediaIds },
            ],
          })),
        state,
      );
  }
}

export type ActInfo = { level: number; name: string; scenarioId: string; scenario: string };

/** One person's computed view: each ticked act with its extras, value and explanation; the session's value */
export function personView(p: PersonState, catalog: SessionIntensityCatalog, acts: Map<string, ActInfo>) {
  const byId = new Map(catalog.extras.map((e) => [e.id, e]));
  const actletPoints = new Map(catalog.scenarios.flatMap((s) => s.acts.flatMap((a) => (a.actlets ?? []).map((x) => [x.id, x.points] as const))));
  const signPointsOf = new Map((catalog.signs ?? []).map((x) => [x.id, x.points] as const));
  const manActlets = new Set(catalog.scenarios.flatMap((s) => s.acts.flatMap((a) => (a.actlets ?? []).filter((x) => x.isPartner && x.name === "Man").map((x) => x.id))));
  // The Region's actlets (2026-12-04): of those marked together on a photo the highest counts
  const regionIds = new Set(catalog.scenarios.flatMap((s) => s.acts.flatMap((a) => (a.actlets ?? []).filter((x) => x.isRegion).map((x) => x.id))));
  const presentationOf = new Map(catalog.scenarios.flatMap((s) => s.acts.map((a) => [a.id, a.presentation?.matrix ?? null] as const)));
  const inherited = sessionExtraIds(p.extraIds, p.standingIds ?? [], [])
    .map((id) => byId.get(id))
    .filter((e) => e !== undefined);
  const ticked = new Map(
    p.acts.map((a) => {
      const info = acts.get(a.actId) ?? { level: 0, name: "?", scenarioId: "", scenario: "?" };
      const effective = effectiveExtras(inherited, a.overrides, byId);
      // Only the extras that count in the act's scenario (2026-10-23); the others are named in the explanation
      const { counted, skipped } = extrasForScenario(effective, info.scenarioId);
      // Its actlets lift the level at its best occurrence (2026-11-29)
      // … and the signs marked on each photo for the person (2026-11-30)
      const bonus = actletBonus(
        a.actletIds ?? [],
        a.mediaIds.map((m) => a.marks?.[m] ?? []),
        actletPoints,
        // … and the men's relation where a man takes part (2026-12-03)
        a.mediaIds.map(
          (m) =>
            signPoints(p.signs?.[m] ?? [], signPointsOf) +
            // … the relation: of the men in it, or of the women doing it with her (2026-12-03) — the most points
            relationPoints([
              ...menRelationCandidates((a.marks?.[m] ?? []).some((id) => manActlets.has(id)), a.men?.[m], p.sessionMen ?? [], p.menCount ?? 0, (id) => byId.get(id)?.points),
              ...(a.withWomen?.[m] ?? []).map((id) => byId.get(id)?.points).filter((x): x is number => x !== undefined),
            ]) +
            // … and its presentation there, through the ladder's matrix (2026-12-04)
            presentationPoints(presentationOf.get(a.actId), a.shown?.[m]?.exposure, a.shown?.[m]?.details),
        ),
        regionIds,
      );
      return [
        a.actId,
        {
          ...a,
          effective: effective.map((e) => e.id),
          value: actValue(info.level + bonus, counted, catalog.max),
          explain: explainActValue(info.name, info.level + bonus, counted, catalog.max, {
            names: skipped.map((e) => e.name),
            scenario: info.scenario,
          }),
        },
      ] as const;
    }),
  );
  const values = [...ticked.values()];
  const total = sessionIntensity(
    values.map((t) => t.value),
    inherited,
    catalog.max,
  );
  const top = values.reduce<(typeof values)[number] | null>((best, t) => (best === null || t.value > best.value ? t : best), null);
  const maxExtra = inherited.find((e) => e.isMax);
  const totalExplain = maxExtra
    ? `${maxExtra.name} in this session → ${catalog.max}`
    : top
      ? `Highest act: ${top.explain}`
      : "No acts ticked";
  return { ticked, total, totalExplain };
}

/**
 * The relation that lifts an act of hers, named (2026-12-03) — the most points
 * on any of its photos: of the men in it or the women doing it with her. Null:
 * none. For the hovers where the value is explained.
 */
export function relationLabelOf(p: PersonState, act: PanelAct, catalog: SessionIntensityCatalog): { label: string; points: number } | null {
  const byId = new Map(catalog.extras.map((e) => [e.id, e]));
  const manActlets = new Set(catalog.scenarios.flatMap((s) => s.acts.flatMap((a) => (a.actlets ?? []).filter((x) => x.isPartner && x.name === "Man").map((x) => x.id))));
  let best: { label: string; points: number } | null = null;
  const consider = (label: string, extraId: string | null | undefined) => {
    const x = extraId ? byId.get(extraId) : undefined;
    if (x && (best === null || x.points > best.points)) best = { label, points: x.points };
  };
  for (const m of act.mediaIds) {
    const named = act.men?.[m];
    if ((act.marks?.[m] ?? []).some((id) => manActlets.has(id)) || named?.length) {
      const inIt = new Set(named?.length ? named : Array.from({ length: p.menCount ?? 0 }, (_, i) => i + 1));
      for (const man of p.sessionMen ?? []) {
        if (inIt.has(man.position)) consider(`${byId.get(man.relationExtraId ?? "")?.name ?? ""} · M${man.position}${man.note ? ` ${man.note}` : ""}`, man.relationExtraId);
      }
    }
    for (const w of act.withWomenNamed?.[m] ?? []) consider(w.label, w.extraId);
  }
  return best;
}
