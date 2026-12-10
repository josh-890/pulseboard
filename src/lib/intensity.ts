// Intensity (ADR-0036): how an act's value is reached. Pure — no database.
//
// A person's session extras are inherited by each of their acts there; an act
// may ADD an extra (a grouped one replaces the inherited choice in its group)
// or DROP an inherited one. The value is the act's level plus the points of its
// extras, never above the cap — unless Max is among them, which sets Max.
//
// Max is the top of the scale, set per tenant (a whole number, 10 unless
// changed, 2026-10-23); the cap is 0.2 below it (9.8 — was half a step, 2026-12-09). Values are computed
// on read, so a new Max re-rates everything at once — no act's level changes.
// The scale's levels and boundaries go in tenths since 2026-12-09 — the 0.5 grid was only set by eye;
// INTENSITY_STEP stays the spacing of the rows a board or wall draws.

export const INTENSITY_STEP = 0.5;
/** The top of the scale until a tenant sets its own */
export const DEFAULT_INTENSITY_MAX = 10;
/** Max as a whole number within these bounds */
export const INTENSITY_MAX_RANGE = { min: 3, max: 20 } as const;

/** How far below Max the cap sits (2026-12-09: 0.2 — was half a step) */
export const INTENSITY_CAP_GAP = 0.2;

/** Where level + extras stop: just below Max */
export function intensityCap(max: number): number {
  return Math.round((max - INTENSITY_CAP_GAP) * 10) / 10;
}

export type IntensityExtraRef = {
  id: string;
  points: number;
  groupId: string | null;
  isMax: boolean;
  /** Scenarios it does not count in — its group's, or its own without a group (2026-10-23); none = everywhere */
  offIn?: string[];
};

/** Whether an extra counts for an act in this scenario — Max always does */
export function countsIn(extra: IntensityExtraRef, scenarioId: string): boolean {
  return extra.isMax || !extra.offIn?.includes(scenarioId);
}

/** An act's extras split by its scenario: those that count, and those set but not for this scenario */
export function extrasForScenario<E extends IntensityExtraRef>(extras: E[], scenarioId: string): { counted: E[]; skipped: E[] } {
  return {
    counted: extras.filter((e) => countsIn(e, scenarioId)),
    skipped: extras.filter((e) => !countsIn(e, scenarioId)),
  };
}

export type ActExtraOverride = {
  extraId: string;
  mode: "ADD" | "DROP";
};

/** True for a value on the scale: 0 or more, in tenths (2026-12-09 — 0.5 steps before) */
export function isIntensityStep(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && Math.abs(Math.round(value * 10) - value * 10) < 1e-9;
}

/**
 * True for the points of an extra, a sign or a relation: tenths since 2026-12-07 (0.5 steps before), below zero
 * too — a circumstance that makes an act easier takes points off (2026-10-23)
 */
export function isPointsStep(value: number): boolean {
  return Number.isFinite(value) && Math.abs(value) <= INTENSITY_MAX_RANGE.max && Math.abs(Math.round(value * 10) - value * 10) < 1e-9;
}

/** The extras an act carries: the inherited ones with its own departures applied */
export function effectiveExtras<E extends IntensityExtraRef>(
  inherited: E[],
  overrides: ActExtraOverride[],
  byId: Map<string, E>,
): E[] {
  const result = new Map(inherited.map((e) => [e.id, e]));
  for (const o of overrides) {
    if (o.mode === "DROP") {
      result.delete(o.extraId);
      continue;
    }
    const extra = byId.get(o.extraId);
    if (!extra) continue;
    if (extra.groupId) {
      for (const e of [...result.values()]) if (e.groupId === extra.groupId) result.delete(e.id);
    }
    result.set(extra.id, extra);
  }
  return [...result.values()];
}

/**
 * An act's value: the Max extra → Max, otherwise level + points (which may be
 * negative), capped half a step below Max and never below 0
 */
export function actValue(level: number, extras: IntensityExtraRef[], max: number): number {
  if (extras.some((e) => e.isMax)) return max;
  const sum = level + extras.reduce((acc, e) => acc + e.points, 0);
  return Math.max(0, Math.min(intensityCap(max), sum));
}

/**
 * What the actlets marked together on one photo add (2026-12-04): their points
 * summed — except the Region's, of which the highest counts (Pussy and Anus
 * together are the Anus boundary, not both)
 */
export function markedPoints(ids: string[], pointsOf: (id: string) => number | undefined, isRegion: (id: string) => boolean): number {
  let sum = 0;
  let region: number | null = null;
  for (const id of new Set(ids)) {
    const p = pointsOf(id) ?? 0;
    if (isRegion(id)) region = region === null ? p : Math.max(region, p);
    else sum += p;
  }
  return sum + (region ?? 0);
}

/**
 * What an act's actlets add to its level (2026-11-29, ADR-0036 amendment): the
 * occurrences of a ticked act are each evidence photo (the sum of the actlets
 * marked on it) and each actlet ticked but marked on no photo (its points);
 * with neither, the level alone (0). The act counts at its best occurrence.
 */
export function actletBonus(
  ticked: string[],
  photos: string[][],
  pointsOf: Map<string, number>,
  /** What the signs marked on each photo for this person add (2026-11-30), by the index of `photos` */
  photoSigns?: number[],
  /** The actlets of Region groups (2026-12-04): of those marked together the highest counts */
  regionIds?: Set<string>,
): number {
  const marked = new Set(photos.flat());
  const occurrences = [
    ...photos.map((ids, i) => markedPoints(ids, (id) => pointsOf.get(id), (id) => regionIds?.has(id) ?? false) + (photoSigns?.[i] ?? 0)),
    ...ticked.filter((id) => !marked.has(id) && pointsOf.has(id)).map((id) => pointsOf.get(id)!),
  ];
  return occurrences.length ? Math.max(...occurrences) : 0;
}

/**
 * The men's relation candidates on one act occurrence (2026-12-03, Relation
 * round): only where a man takes part — the act marked *Man* there, or men
 * named — the relation points of the men in it (named ones, else all of the
 * session's); men without a relation add nothing.
 */
export function menRelationCandidates(
  withMan: boolean,
  named: number[] | undefined,
  sessionMen: { position: number; relationExtraId: string | null }[],
  menCount: number,
  pointsOf: (extraId: string) => number | undefined,
): number[] {
  if (!withMan && !named?.length) return [];
  const inIt = new Set(named?.length ? named : Array.from({ length: Math.max(menCount, 0) }, (_, i) => i + 1));
  return sessionMen
    .filter((m) => inIt.has(m.position) && m.relationExtraId)
    .map((m) => pointsOf(m.relationExtraId!))
    .filter((p): p is number => p !== undefined);
}

/**
 * The relation on one act occurrence (2026-12-03): of the men in it and of the
 * women doing it with her (from the Connections) — the one with the most points;
 * none: nothing. One relation per occurrence, as one extra per group.
 */
export function relationPoints(candidates: number[]): number {
  return candidates.length ? Math.max(...candidates) : 0;
}

/** The men's relation alone on an occurrence — `relationPoints` of `menRelationCandidates` */
export function menRelationPoints(
  withMan: boolean,
  named: number[] | undefined,
  sessionMen: { position: number; relationExtraId: string | null }[],
  menCount: number,
  pointsOf: (extraId: string) => number | undefined,
): number {
  return relationPoints(menRelationCandidates(withMan, named, sessionMen, menCount, pointsOf));
}

/**
 * What the signs marked on a photo for one person add (2026-11-30): their
 * points summed — they lift every act of the person on that photo
 */
export function signPoints(signIds: string[], pointsOf: Map<string, number>): number {
  return signIds.reduce((sum, id) => sum + (pointsOf.get(id) ?? 0), 0);
}

/**
 * A person's session extras (2026-11-30): those set on the session, and their
 * standing extras (a cultural taboo …) unless switched off there — inherited on
 * read, never copied, so changing the person changes every session at once.
 */
export function sessionExtraIds(own: string[], standing: string[], off: string[]): string[] {
  const no = new Set(off);
  return [...new Set([...own, ...standing.filter((id) => !no.has(id))])];
}

/**
 * A session's intensity for a person: their highest act, or null without acts.
 * Max among their session extras makes the whole session Max — acts or not.
 */
export function sessionIntensity(actValues: number[], sessionExtras: IntensityExtraRef[], max: number): number | null {
  if (sessionExtras.some((e) => e.isMax)) return max;
  return actValues.length ? Math.max(...actValues) : null;
}

/** "7", "6.5", "6.3", "10" — one decimal where there is one (values go in tenths since 2026-12-07) */
export function formatIntensity(value: number): string {
  const v = Math.round(value * 10) / 10;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

/** An extra's points with their sign: "+1", "+0.3", "−1", "±0" */
export function formatPoints(points: number): string {
  if (points === 0) return "±0";
  return `${points < 0 ? "−" : "+"}${formatIntensity(Math.abs(points))}`;
}

/**
 * The rows of the catalog, lowest first: every whole value below Max, then the
 * cap and Max; a half step when it is described or an act sits on it, or all
 * half steps when asked.
 */
export function intensityRows(described: number[], actLevels: number[], showHalfSteps: boolean, max: number): number[] {
  const cap = intensityCap(max);
  const rows = new Set<number>([cap, max, ...described.filter((v) => v <= max), ...actLevels]);
  for (let v = 0; v <= cap; v += INTENSITY_STEP) {
    if (showHalfSteps || Number.isInteger(v)) rows.add(v);
  }
  return [...rows].sort((a, b) => a - b);
}

/** The seeded scenarios the cast suggests (ADR-0036) — by id, so renaming keeps the rule; Partner was G-G (2026-12-01) */
export const SCENARIO_IDS = {
  solo: "dsit-solo",
  partner: "dsit-gg",
  group: "dsit-group",
  /** Control & Dignity (was Special) — ticked in addition to the act (2026-12-02: a line of the picker's card) */
  cnd: "dsit-special",
} as const;

/**
 * Which columns a person's cast suggests (2026-12-01), the first to open: alone
 * → Solo; with others → Partner; with two or more men → Group first, then
 * Partner; one man and another woman → Partner, then Group. Men are not
 * recorded as people — `men` is the session's men on camera (a man in the cast
 * counts too).
 */
export function suggestScenarioIds(self: string | null, others: (string | null)[], men = 0): string[] {
  const castMen = others.filter((s) => s === "male").length + (self === "male" ? 1 : 0);
  const allMen = Math.max(men, castMen);
  const otherWomen = others.filter((s) => s !== "male").length;
  if (otherWomen === 0 && allMen === 0) return [SCENARIO_IDS.solo];
  if (allMen >= 2) return [SCENARIO_IDS.group, SCENARIO_IDS.partner];
  if (allMen === 1 && otherWomen >= 1) return [SCENARIO_IDS.partner, SCENARIO_IDS.group];
  return [SCENARIO_IDS.partner];
}

/** An act's departures from the inherited extras, so that it carries exactly `wanted` */
export function overridesFor(inherited: string[], wanted: string[]): ActExtraOverride[] {
  const has = new Set(inherited);
  const want = new Set(wanted);
  return [
    ...[...want].filter((id) => !has.has(id)).map((extraId) => ({ extraId, mode: "ADD" as const })),
    ...[...has].filter((id) => !want.has(id)).map((extraId) => ({ extraId, mode: "DROP" as const })),
  ];
}

/**
 * How an act's value comes about, for a tooltip: "Topless 5 + Semi-public 1 = 6",
 * "… = 10.5 → capped at 9.5", or "Max → 10".
 */
export function explainActValue(
  actName: string,
  level: number,
  extras: (IntensityExtraRef & { name: string })[],
  max: number,
  /** Extras set for the person that do not count in this act's scenario — named, so the value is not a riddle */
  skipped?: { names: string[]; scenario: string },
): string {
  const note = skipped && skipped.names.length ? ` (${skipped.names.join(", ")} — not in ${skipped.scenario})` : "";
  return explainCore(actName, level, extras, max) + note;
}

function explainCore(actName: string, level: number, extras: (IntensityExtraRef & { name: string })[], max: number): string {
  const maxExtra = extras.find((e) => e.isMax);
  if (maxExtra) return `${maxExtra.name} → ${formatIntensity(max)}`;
  const cap = intensityCap(max);
  const counted = extras.filter((e) => e.points !== 0);
  const sum = level + counted.reduce((acc, e) => acc + e.points, 0);
  const steps = counted.map((e) => `${e.points < 0 ? "−" : "+"} ${e.name} ${formatIntensity(Math.abs(e.points))}`);
  const shown = steps.length === 0 ? `${actName} ${formatIntensity(level)}` : `${actName} ${formatIntensity(level)} ${steps.join(" ")} = ${formatIntensity(sum)}`;
  if (sum > cap) return `${shown} → capped at ${formatIntensity(cap)}`;
  return sum < 0 ? `${shown} → at least 0` : shown;
}

/**
 * Applies one change made to several people at once to one person's extras.
 * `common` is what all of them had, `next` what the controls now show: what
 * left `common` goes, what joined it comes — and a grouped extra that comes
 * replaces the person's other choice in its group.
 */
export function applySharedExtras(
  personExtras: string[],
  common: string[],
  next: string[],
  groupOf: (extraId: string) => string | null,
): string[] {
  const removed = new Set(common.filter((id) => !next.includes(id)));
  const added = next.filter((id) => !common.includes(id));
  const addedGroups = new Set(added.map(groupOf).filter((g): g is string => g !== null));
  const kept = personExtras.filter((id) => !removed.has(id) && !(groupOf(id) !== null && addedGroups.has(groupOf(id)!)));
  return [...new Set([...kept, ...added])];
}

/**
 * The browsers' Intensity filter (slice 4): at least this value — 0 = anything
 * recorded; four thresholds spread below Max, then Max itself.
 */
export function intensityFilterOptions(max: number): { value: string; label: string }[] {
  const steps = [0.3, 0.5, 0.7, 0.9].map((f) => Math.round(max * f)).filter((v, i, a) => v > 0 && v < max && a.indexOf(v) === i);
  return [
    { value: "0", label: "Anything recorded" },
    ...steps.map((v) => ({ value: String(v), label: `≥ ${v}` })),
    { value: String(max), label: `${max} · Max` },
  ];
}

/** The `intensity=` URL parameter added to the `tags=` query text — one query answers both */
export function withIntensityFilter(tags: string | undefined, intensity: string | undefined, max: number): string | undefined {
  if (!intensity || !intensityFilterOptions(max).some((o) => o.value === intensity)) return tags;
  return [tags?.trim(), `intensity>=${intensity}`].filter(Boolean).join(" ");
}

/**
 * The heat of a value: green → yellow → orange → red → violet from 0 to Max,
 * continuous, so half steps sit between their neighbours (the PGRADE ramp).
 */
const HEAT: [number, number, number][] = [
  [162, 214, 176],
  [177, 214, 160],
  [196, 214, 140],
  [213, 200, 125],
  [230, 176, 110],
  [224, 155, 110],
  [219, 133, 110],
  [214, 110, 110],
  [171, 103, 143],
  [128, 96, 176],
];

function heat(value: number, max: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, max > 0 ? value / max : 0)) * (HEAT.length - 1);
  const i = Math.min(HEAT.length - 2, Math.floor(t));
  const f = t - i;
  const [a, b] = [HEAT[i]!, HEAT[i + 1]!];
  const mix = (k: number) => Math.round(a[k]! + (b[k]! - a[k]!) * f);
  return [mix(0), mix(1), mix(2)];
}

export function intensityColor(value: number, max: number): string {
  const [r, g, b] = heat(value, max);
  return `rgb(${r}, ${g}, ${b})`;
}

/** Dark text on the light end of the ramp, white on the dark end — whichever reads better */
export function intensityTextColor(value: number, max: number): string {
  const [r, g, b] = heat(value, max).map((c) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.3 ? "rgb(17, 24, 39)" : "rgb(255, 255, 255)";
}

/**
 * Where a person's intensity in a session stands (2026-11-28): rated once an
 * act is ticked — or the Max extra set, which is a value on its own. Extras
 * alone are surcharges without an act and do not rate. Intensity is never
 * "finished": every tick is the confirmation, refining goes on (ADR-0036).
 */
export type IntensityReview = "unrated" | "rated";

export function intensityReview(p: { acts: number; max: boolean }): IntensityReview {
  return p.acts > 0 || p.max ? "rated" : "unrated";
}

/** A session's state from its models': rated as soon as one of them is */
export function sessionReview(people: IntensityReview[]): IntensityReview {
  return people.some((r) => r === "rated") ? "rated" : "unrated";
}

/** The browsers' Rated filter (2026-10-25): where the models' intensity stands */
export const RATED_FILTER_OPTIONS = [
  { value: "unrated", label: "Not rated yet" },
  { value: "rated", label: "Rated" },
] as const;

/** The `rated=` URL parameter added to the `tags=` query text, as `withIntensityFilter` */
export function withRatedFilter(tags: string | undefined, rated: string | undefined): string | undefined {
  if (!rated || !RATED_FILTER_OPTIONS.some((o) => o.value === rated)) return tags;
  return [tags?.trim(), `rated:${rated}`].filter(Boolean).join(" ");
}
