// Scale calibration (2026-12-20): which pair to judge next. Pure — shared by the stage, the service and the tests.
// Round 1 compares the boundaries' profiles directly (neighbours in the present order plus a few long ranges, so the
// judgments connect); round 2 asks PAPRIKA-style trade-offs between the version's synthetic profiles — one attribute
// at a level, or a combination judged only as a whole (where × what is taken in), all else equal — and skips a pair
// whose order already follows from earlier answers or from dominance; round 3 places the zero anchor and repeats a sample of earlier judgments, mirrored, for test-retest.

export type ScaleAttributeView = {
  id: string; key: string; name: string; levels: { id: string; ordinal: number; name: string; target?: number | null }[];
  /** categories without an order (H attitude, 2026-12-21): no level dominates another */
  nominal?: boolean;
};
export type ScaleProfileView = {
  id: string;
  kind: "BOUNDARY" | "ANCHOR" | "SYNTHETIC" | "PLACED";
  label: string;
  vignette: string | null;
  sortOrder: number;
  /** attribute key → ordinal; a missing key = "–" (not applicable, counts as 0) */
  levels: Record<string, number>;
};
export type ScaleJudgmentView = {
  id: string;
  round: number;
  leftProfileId: string;
  rightProfileId: string;
  /** −1 left heavier · 0 equal · 1 right heavier */
  choice: number;
  strength: number | null;
  repeatOfId: string | null;
};
export type ScalePair = { round: number; leftId: string; rightId: string; repeatOfId?: string };

/** The seven answers of the bar: key 1 … 7 → choice and strength */
export const ANSWERS = [
  { key: "1", label: "much", choice: -1, strength: 2 },
  { key: "2", label: "clearly", choice: -1, strength: 1 },
  { key: "3", label: "barely", choice: -1, strength: 0 },
  { key: "4", label: "equal", choice: 0, strength: null },
  { key: "5", label: "barely", choice: 1, strength: 0 },
  { key: "6", label: "clearly", choice: 1, strength: 1 },
  { key: "7", label: "much", choice: 1, strength: 2 },
] as const;

/** The recommendation shown on the bar (2026-12-20): from the two literature-based priors — the difference of the left
 * over the right mapped onto the seven answers: under 0.4 equal · under 1.0 barely · under 2.5 clearly · else much.
 * Returns the index into ANSWERS, or null when a prior is missing */
export const RECOMMEND_STEPS = [0.4, 1.0, 2.5] as const;
export function recommend(priorLeft: number | null | undefined, priorRight: number | null | undefined): number | null {
  if (priorLeft == null || priorRight == null) return null;
  const d = priorLeft - priorRight, a = Math.abs(d);
  if (a < RECOMMEND_STEPS[0]) return 3;
  const strength = a < RECOMMEND_STEPS[1] ? 0 : a < RECOMMEND_STEPS[2] ? 1 : 2;
  return ANSWERS.findIndex((x) => x.choice === (d > 0 ? -1 : 1) && x.strength === strength);
}

/** A stable 32-bit hash — the same plan and sides on every load */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const sided = (round: number, a: string, b: string, salt: string): ScalePair =>
  hash(`${salt}:${pairKey(a, b)}`) % 2 ? { round, leftId: a, rightId: b } : { round, leftId: b, rightId: a };

// ── round 1 ──

/** The planned pairs of round 1: each boundary with its 3 nearest in the present order, plus long ranges (i, i + 6)
 * and the ends — for 14 boundaries 45 pairs; shuffled stably, sides drawn per pair */
export function round1Plan(profiles: ScaleProfileView[], salt: string): ScalePair[] {
  const b = profiles.filter((p) => p.kind === "BOUNDARY").sort((x, y) => x.sortOrder - y.sortOrder);
  const keys = new Set<string>();
  const pairs: [string, string][] = [];
  const add = (i: number, j: number) => {
    if (i === j || !b[i] || !b[j]) return;
    const k = pairKey(b[i]!.id, b[j]!.id);
    if (keys.has(k)) return;
    keys.add(k);
    pairs.push([b[i]!.id, b[j]!.id]);
  };
  for (let i = 0; i < b.length; i++) for (let d = 1; d <= 3; d++) add(i, i + d);
  for (let i = 0; i + 6 < b.length; i++) add(i, i + 6);
  add(0, b.length - 1);
  return pairs
    .map(([x, y]) => sided(1, x, y, salt))
    .sort((p, q) => hash(`${salt}:o:${pairKey(p.leftId, p.rightId)}`) - hash(`${salt}:o:${pairKey(q.leftId, q.rightId)}`));
}

const judgedKeys = (judgments: ScaleJudgmentView[], round: number) =>
  new Set(judgments.filter((j) => j.round === round && !j.repeatOfId).map((j) => pairKey(j.leftProfileId, j.rightProfileId)));

/** The next pair of round 1 not yet judged, or null when the round is done */
export function nextRound1(plan: ScalePair[], judgments: ScaleJudgmentView[]): ScalePair | null {
  const done = judgedKeys(judgments, 1);
  return plan.find((p) => !done.has(pairKey(p.leftId, p.rightId))) ?? null;
}

// ── round 2 (PAPRIKA) ──

/** An item of round 2: a synthetic profile — one attribute at one level ("S clear") or a combination that is only
 * judged as a whole (Taking in: where × what, "urine in the mouth"); everything else 0 */
export type TradeItem = { key: string; levels: Record<string, number> };

/** The item key of a set of levels: "S:2", "G:3+X:3" — null when nothing is above 0 */
export function itemKey(levels: Record<string, number>): string | null {
  const set = Object.entries(levels).filter(([, o]) => o > 0).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return set.length ? set.map(([k, o]) => `${k}:${o}`).join("+") : null;
}

/** The items of round 2 from the version's synthetic profiles, keyed by profile id */
export function tradeItemsOf(profiles: ScaleProfileView[]): { items: TradeItem[]; itemOf: Map<string, string> } {
  const items = new Map<string, TradeItem>();
  const itemOf = new Map<string, string>();
  for (const p of profiles) {
    if (p.kind !== "SYNTHETIC") continue;
    const key = itemKey(p.levels);
    if (!key) continue;
    itemOf.set(p.id, key);
    if (!items.has(key)) items.set(key, { key, levels: Object.fromEntries(Object.entries(p.levels).filter(([, o]) => o > 0)) });
  }
  return { items: [...items.values()], itemOf };
}

/** a dominates b: the same attributes, every level at least as high, one higher — its order follows without asking;
 * never across the categories of a nominal attribute (no order among them) */
function dominates(a: TradeItem, b: TradeItem, nominal: ReadonlySet<string>): boolean {
  const ka = Object.keys(a.levels), kb = Object.keys(b.levels);
  if (ka.length !== kb.length || !ka.every((k) => k in b.levels)) return false;
  if (ka.some((k) => nominal.has(k))) return false;
  return ka.every((k) => a.levels[k]! >= b.levels[k]!) && ka.some((k) => a.levels[k]! > b.levels[k]!);
}

/** "a weighs at least as much as b" edges: dominance within an attribute (or a combination), the judged trade-offs
 * (equal: both ways) */
function atLeast(items: TradeItem[], judged: { heavier: string; lighter: string; equal: boolean }[], nominal: ReadonlySet<string>): Map<string, Set<string>> {
  const g = new Map<string, Set<string>>(items.map((i) => [i.key, new Set<string>()]));
  for (const i of items) for (const j of items) if (dominates(i, j, nominal)) g.get(i.key)!.add(j.key);
  for (const j of judged) {
    g.get(j.heavier)?.add(j.lighter);
    if (j.equal) g.get(j.lighter)?.add(j.heavier);
  }
  return g;
}

function reach(g: Map<string, Set<string>>): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const k of g.keys()) {
    const seen = new Set<string>();
    const stack = [...(g.get(k) ?? [])];
    while (stack.length) {
      const x = stack.pop()!;
      if (seen.has(x) || x === k) continue;
      seen.add(x);
      for (const y of g.get(x) ?? []) stack.push(y);
    }
    out.set(k, seen);
  }
  return out;
}

export type Round2State = { next: { a: TradeItem; b: TradeItem } | null; open: number; resolved: number };

/** The next trade-off whose order does not yet follow from earlier answers or from dominance: of the open pairs the
 * one whose items stand closest in the order known so far (it settles the most); `open` = pairs still open */
export function nextRound2(items: TradeItem[], judged: { heavier: string; lighter: string; equal: boolean }[], salt: string, nominal: ReadonlySet<string> = new Set()): Round2State {
  const r = reach(atLeast(items, judged, nominal));
  const rank = new Map(items.map((i) => [i.key, (r.get(i.key)?.size ?? 0) - items.filter((j) => r.get(j.key)?.has(i.key)).length]));
  let best: { a: TradeItem; b: TradeItem; d: number; h: number } | null = null;
  let open = 0, resolved = 0;
  for (let x = 0; x < items.length; x++) for (let y = x + 1; y < items.length; y++) {
    const a = items[x]!, b = items[y]!;
    if (r.get(a.key)?.has(b.key) || r.get(b.key)?.has(a.key)) { resolved++; continue; }
    open++;
    const d = Math.abs((rank.get(a.key) ?? 0) - (rank.get(b.key) ?? 0));
    const h = hash(`${salt}:${a.key}|${b.key}`);
    if (!best || d < best.d || (d === best.d && h < best.h)) best = { a, b, d, h };
  }
  return { next: best ? { a: best.a, b: best.b } : null, open, resolved };
}

/** Round-2 judgments as trade-off relations, by the synthetic profiles' item keys */
export function tradeRelations(judgments: ScaleJudgmentView[], itemOf: Map<string, string>): { heavier: string; lighter: string; equal: boolean }[] {
  return judgments.flatMap((j) => {
    if (j.round !== 2 || j.repeatOfId) return [];
    const l = itemOf.get(j.leftProfileId), r = itemOf.get(j.rightProfileId);
    if (!l || !r) return [];
    return j.choice > 0 ? [{ heavier: r, lighter: l, equal: false }] : [{ heavier: l, lighter: r, equal: j.choice === 0 }];
  });
}

export const sideOf = (a: string, b: string, salt: string): [string, string] => (hash(`${salt}:${pairKey(a, b)}`) % 2 ? [a, b] : [b, a]);

// ── round 3 ──

/** Round 3: the zero anchor against the three lowest boundaries, then up to 6 judgments of round 1 and 6 of round 2
 * repeated with the sides swapped. A repeat once answered stays in the plan (2026-12-21) — the plan no longer moves when
 * judgments are added later or carried into a new version with new ids; only free places are drawn */
export function round3Plan(profiles: ScaleProfileView[], judgments: ScaleJudgmentView[], salt: string): ScalePair[] {
  const zero = profiles.find((p) => p.kind === "ANCHOR");
  const low = profiles.filter((p) => p.kind === "BOUNDARY").sort((x, y) => x.sortOrder - y.sortOrder).slice(0, 3);
  const anchors = zero ? low.map((b) => sided(3, zero.id, b.id, salt)) : [];
  const repeated = new Set(judgments.filter((j) => j.round === 3 && j.repeatOfId).map((j) => j.repeatOfId!));
  const pick = (round: number) => {
    const firsts = judgments.filter((j) => j.round === round && !j.repeatOfId);
    const kept = firsts.filter((j) => repeated.has(j.id));
    const drawn = firsts.filter((j) => !repeated.has(j.id)).sort((a, b) => hash(`${salt}:r:${a.id}`) - hash(`${salt}:r:${b.id}`)).slice(0, Math.max(0, 6 - kept.length));
    return [...kept, ...drawn].map((j): ScalePair => ({ round: 3, leftId: j.rightProfileId, rightId: j.leftProfileId, repeatOfId: j.id }));
  };
  return [...anchors, ...pick(1), ...pick(2)];
}

/** The next pair of round 3 not yet answered */
export function nextRound3(plan: ScalePair[], judgments: ScaleJudgmentView[]): ScalePair | null {
  const r3 = judgments.filter((j) => j.round === 3);
  const repeated = new Set(r3.map((j) => j.repeatOfId).filter(Boolean));
  const anchored = new Set(r3.filter((j) => !j.repeatOfId).map((j) => pairKey(j.leftProfileId, j.rightProfileId)));
  return plan.find((p) => (p.repeatOfId ? !repeated.has(p.repeatOfId) : !anchored.has(pairKey(p.leftId, p.rightId)))) ?? null;
}

// ── round 4: placing on the ruler (v2, 2026-12-21) ──
// Real photos (and a few vignettes) are placed directly on the 0 … 10 ruler, the boundaries as landmarks — the display
// space E × M × Z × V × U is measured on the photos themselves, not on abstract single levels. Each placed profile once,
// in a stable shuffled order; then up to 6 of them again (test-retest), a repeat once answered staying in the plan.

export type ScaleRatingView = {
  id: string; profileId: string; value: number; repeatOfId: string | null;
  /** the category this placement valued, seen through the photo (null = the photo alone; repeats null) — 2026-12-21 */
  categoryId: string | null;
};
export type PlacementStep = { profileId: string; repeatOfId: string | null };

/** Each placed profile's current value: its latest first placement (a correction replaces the value for the fit, the
 * earlier one stays as history) — ratings in the order they were made */
export function currentPlacements(ratings: ScaleRatingView[]): Map<string, ScaleRatingView> {
  const out = new Map<string, ScaleRatingView>();
  for (const r of ratings) if (!r.repeatOfId) out.set(r.profileId, r);
  return out;
}

/** What round 4 counts as placed (2026-12-21, the value belongs to the category): `placed` = the photos that have a
 * value (their own or their category's); `units` = one current placement per placed category / single photo — the
 * judgment a repeat takes up again. Default: every photo by its own latest placement. */
export type Round4State = { placed: Set<string>; units: ScaleRatingView[] };
const ownState = (ratings: ScaleRatingView[]): Round4State => {
  const c = currentPlacements(ratings);
  return { placed: new Set(c.keys()), units: [...c.values()] };
};

export function round4Plan(profiles: ScaleProfileView[], ratings: ScaleRatingView[], salt: string, state: Round4State = ownState(ratings)): PlacementStep[] {
  const placed = profiles.filter((p) => p.kind === "PLACED").sort((a, b) => hash(`${salt}:p:${a.id}`) - hash(`${salt}:p:${b.id}`));
  const repeated = new Set(ratings.filter((r) => r.repeatOfId).map((r) => r.repeatOfId!));
  const kept = ratings.filter((r) => !r.repeatOfId && repeated.has(r.id));
  const keptIds = new Set(kept.map((r) => r.id));
  const keptProfiles = new Set(kept.map((r) => r.profileId));
  const drawn = state.units.filter((r) => !keptIds.has(r.id) && !keptProfiles.has(r.profileId)).sort((a, b) => hash(`${salt}:pr:${a.id}`) - hash(`${salt}:pr:${b.id}`)).slice(0, Math.max(0, 6 - kept.length));
  const all = placed.every((p) => state.placed.has(p.id));
  const repeats = all ? [...kept, ...drawn].map((r) => ({ profileId: r.profileId, repeatOfId: r.id })) : [];
  return [...placed.map((p) => ({ profileId: p.id, repeatOfId: null })), ...repeats];
}

/** The next placement not yet made, or null */
export function nextRound4(plan: PlacementStep[], ratings: ScaleRatingView[], placed: Set<string> = ownState(ratings).placed): PlacementStep | null {
  const repeated = new Set(ratings.filter((r) => r.repeatOfId).map((r) => r.repeatOfId!));
  return plan.find((s) => (s.repeatOfId ? !repeated.has(s.repeatOfId) : !placed.has(s.profileId))) ?? null;
}
