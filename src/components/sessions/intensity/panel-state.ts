import {
  actletBonus,
  actValue,
  sessionExtraIds,
  signPoints,
  effectiveExtras,
  explainActValue,
  sessionIntensity,
  type ActExtraOverride,
  extrasForScenario,
} from "@/lib/intensity";
import type { SessionIntensity } from "@/lib/services/intensity-service";
import type { SessionIntensityCatalog } from "./types";

// The intensity panel's state (ADR-0036): per contribution its extras and its
// acts. Changes apply optimistically and are saved behind them; the same
// reducer mirrors what the server does, so the screen and the store agree.

export type PanelAct = {
  id: string | null;
  actId: string;
  /** Ticked by this preset (2026-10-24) — null: by hand */
  presetId: string | null;
  notes: string | null;
  overrides: ActExtraOverride[];
  mediaIds: string[];
  /** Actlets ticked on it, and those marked per evidence photo (2026-11-29) */
  actletIds?: string[];
  marks?: Record<string, string[]>;
};
export type PersonState = {
  /** The extras set on the session */
  extraIds: string[];
  acts: PanelAct[];
  /** The person's standing extras that apply here (2026-11-30) — inherited, not set on the session */
  standingIds?: string[];
  /** Signs marked on photos for the person (2026-11-30): photo id → sign ids */
  signs?: Record<string, string[]>;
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
  | { kind: "restore"; items: RestoreItem[] }
  | { kind: "copy"; fromId: string; toId: string }
  | { kind: "preset"; presetId: string; entries: { contributionId: string; actIds: string[]; extraIds: string[] }[] }
  | { kind: "lastTime"; entries: { contributionId: string; acts: { actId: string; overrides: ActExtraOverride[] }[]; extraIds: string[] }[] }
  | { kind: "unpreset"; presetId: string | null; entries: { contributionId: string; actIds: string[]; extraIds: string[] }[] };

export function initialPanelState(contributions: SessionIntensity): PanelState {
  return Object.fromEntries(
    contributions.map((c) => [
      c.id,
      {
        extraIds: c.extraIds,
        acts: c.acts.map((a) => ({ ...a })),
        standingIds: c.standing.filter((x) => !x.off).map((x) => x.extraId),
        signs: c.signs,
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
            if (change.ticked) return has ? p : { ...p, acts: [...p.acts, { id: null, actId: change.actId, presetId: null, notes: null, overrides: [], mediaIds: [] }] };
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
              { id: null, actId: it.actId, presetId: null, notes: it.notes, overrides: it.overrides, mediaIds: it.mediaIds },
            ],
          })),
        state,
      );
    case "copy": {
      const from = state[change.fromId];
      if (!from) return state;
      return withPerson(state, change.toId, (p) => {
        const has = new Set(p.acts.map((a) => a.actId));
        const added = from.acts
          .filter((a) => !has.has(a.actId))
          .map((a) => ({ id: null, actId: a.actId, presetId: null, notes: null, overrides: a.overrides, mediaIds: [] }));
        return { ...p, extraIds: from.extraIds, acts: [...p.acts, ...added] };
      });
    }
    case "preset":
      return change.entries.reduce(
        (s, e) =>
          withPerson(s, e.contributionId, (p) => {
            const has = new Set(p.acts.map((a) => a.actId));
            const added = e.actIds
              .filter((id) => !has.has(id))
              .map((actId) => ({ id: null, actId, presetId: change.presetId, notes: null, overrides: [], mediaIds: [] }));
            return { ...p, extraIds: e.extraIds, acts: [...p.acts, ...added] };
          }),
        state,
      );
    case "lastTime":
      return change.entries.reduce(
        (s, e) =>
          withPerson(s, e.contributionId, (p) => {
            const has = new Set(p.acts.map((a) => a.actId));
            const added = e.acts
              .filter((a) => !has.has(a.actId))
              .map((a) => ({ id: null, actId: a.actId, presetId: null, notes: null, overrides: a.overrides, mediaIds: [] }));
            return { ...p, extraIds: e.extraIds, acts: [...p.acts, ...added] };
          }),
        state,
      );
    case "unpreset":
      return change.entries.reduce(
        (s, e) =>
          withPerson(s, e.contributionId, (p) => ({
            ...p,
            extraIds: e.extraIds,
            acts: p.acts.filter((a) => !(a.presetId === change.presetId && e.actIds.includes(a.actId))),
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
        a.mediaIds.map((m) => signPoints(p.signs?.[m] ?? [], signPointsOf)),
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
