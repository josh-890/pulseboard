// Scale calibration — the fit (S4, 2026-12-20). Pure. Two models on the same judgments:
// - direct (Scheffé's paired comparisons on a graded scale): each judgment says by how much the heavier side outweighs
//   the other (barely 1 · clearly 2 · much 3 · equal 0); least squares gives every profile a position on an interval
//   scale — the boundaries as judged directly;
// - profiles: a profile's value is the sum of its levels' weights; each attribute level adds a non-negative increment
//   over the level below (so a higher level never weighs less); least squares with non-negativity over all judgments
//   (rounds 1–3) gives the increments. A G × X combination is one item; a profile's (G, X) pair takes the heaviest
//   combination it dominates (none: 0).
// Both are anchored on the scale: Anchor 0 (all levels 0) = 0, Control = 10. Consistency: circular triads among the
// directly judged boundaries, agreement of the mirrored repeats. Rarity (Rasch-style) comes from the crossings.

import type { ScaleJudgmentView, ScaleProfileView } from "@/lib/scale-calibration";

/** The answer as a signed score: positive = the left weighs heavier */
export function scoreOf(j: Pick<ScaleJudgmentView, "choice" | "strength">): number {
  if (j.choice === 0) return 0;
  return -j.choice * ((j.strength ?? 0) + 1);
}

/** Least squares with bounds: x ≥ 0 where `nonNeg`, by projected coordinate descent (small problems, a few dozen
 * unknowns); `ridge` keeps unidentified unknowns at 0 */
export function boundedLeastSquares(rows: number[][], y: number[], nonNeg: boolean[], ridge = 1e-6, sweeps = 4000): number[] {
  const n = nonNeg.length;
  const x = new Array<number>(n).fill(0);
  const ata = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const aty = new Array<number>(n).fill(0);
  for (const [r, row] of rows.entries()) for (let i = 0; i < n; i++) {
    if (!row[i]) continue;
    aty[i]! += row[i]! * y[r]!;
    for (let k = 0; k < n; k++) if (row[k]) ata[i]![k]! += row[i]! * row[k]!;
  }
  for (let s = 0; s < sweeps; s++) {
    let moved = 0;
    for (let i = 0; i < n; i++) {
      const d = ata[i]![i]! + ridge;
      let g = aty[i]!;
      for (let k = 0; k < n; k++) if (k !== i) g -= ata[i]![k]! * x[k]!;
      let v = g / d;
      if (nonNeg[i] && v < 0) v = 0;
      moved = Math.max(moved, Math.abs(v - x[i]!));
      x[i] = v;
    }
    if (moved < 1e-10) break;
  }
  return x;
}

export type DirectFit = { position: Map<string, number>; judged: Set<string> };

/** Scheffé: θ_left − θ_right ≈ score, the mean of the positions fixed at 0 */
export function fitDirect(judgments: ScaleJudgmentView[], include: (profileId: string) => boolean): DirectFit {
  const js = judgments.filter((j) => include(j.leftProfileId) && include(j.rightProfileId));
  const ids = [...new Set(js.flatMap((j) => [j.leftProfileId, j.rightProfileId]))];
  const at = new Map(ids.map((id, i) => [id, i]));
  const rows = js.map((j) => { const r = new Array<number>(ids.length + 1).fill(0); r[at.get(j.leftProfileId)!] = 1; r[at.get(j.rightProfileId)!] = -1; return r; });
  // sum-to-zero as one more row
  rows.push([...new Array<number>(ids.length).fill(1), 0]);
  const y = [...js.map(scoreOf), 0];
  const theta = boundedLeastSquares(rows.map((r) => r.slice(0, ids.length)), y, ids.map(() => false));
  return { position: new Map(ids.map((id, i) => [id, theta[i]!])), judged: new Set(ids) };
}

export type ProfileModel = {
  /** parameter names: "S:2" = the increment from S level 1 to level 2; "G:3+X:3" = a combination's weight */
  params: string[];
  /** a profile's design row */
  rowOf: (p: ScaleProfileView) => number[];
};

/** The parameters of a version: an increment per attribute level above 0, a weight per G × X combination; a nominal
 * attribute (2026-12-21, H attitude) has one weight per category, counted alone (no category builds on another) */
export function profileModel(levelsOf: Map<string, number>, combos: [number, number][], combined: [string, string] = ["G", "X"], nominal: ReadonlySet<string> = new Set()): ProfileModel {
  const params: string[] = [];
  for (const [key, max] of levelsOf) {
    if (combined.includes(key)) continue;
    for (let o = 1; o <= max; o++) params.push(`${key}:${o}`);
  }
  for (const [g, x] of combos) params.push(`${combined[0]}:${g}+${combined[1]}:${x}`);
  const at = new Map(params.map((p, i) => [p, i]));
  const rowOf = (p: ScaleProfileView) => {
    const r = new Array<number>(params.length).fill(0);
    for (const [key, o] of Object.entries(p.levels)) {
      if (combined.includes(key)) continue;
      if (nominal.has(key)) { const i = at.get(`${key}:${o}`); if (i != null) r[i] = 1; continue; }
      for (let k = 1; k <= o; k++) { const i = at.get(`${key}:${k}`); if (i != null) r[i] = 1; }
    }
    const g = p.levels[combined[0]] ?? 0, x = p.levels[combined[1]] ?? 0;
    if (g || x) {
      // the heaviest combination it dominates is chosen after the fit; in the design: every dominated combination
      // counts its share — the profile takes the dominated combination with the highest (g, x)
      const dominated = combos.filter(([cg, cx]) => cg <= g && cx <= x).sort((a, b) => b[0] + b[1] - (a[0] + a[1]));
      const best = dominated[0];
      if (best) r[at.get(`${combined[0]}:${best[0]}+${combined[1]}:${best[1]}`)!] = 1;
    }
    return r;
  };
  return { params, rowOf };
}

/** An expert anchor (2026-12-20): this profile is held at `value` on the 0 … 10 scale whose 10 is `top` (Control) */
export type ProfilePin = { profile: ScaleProfileView; value: number; /** default PIN_WEIGHT; a placement on the ruler counts less (PLACEMENT_WEIGHT) */ weight?: number };
/** A value the user set on the ruler (v2, 2026-12-21) binds like about two judgments — a direct value, but one of many */
export const PLACEMENT_WEIGHT = 2;
/** How strongly a pin binds against one judgment — high enough to hold it within ~0.05 */
export const PIN_WEIGHT = 40;

/** Least squares over all judgments: row(left) − row(right) ≈ score, every parameter ≥ 0; with pins, each pinned
 * profile is held at its value relative to `top` (row(p) − value / 10 · row(top) ≈ 0, weighted) — the judgments
 * then place everything else around the anchors */
export function fitProfiles(model: ProfileModel, profiles: Map<string, ScaleProfileView>, judgments: ScaleJudgmentView[], pins: ProfilePin[] = [], top?: ScaleProfileView): Map<string, number> {
  const rows: number[][] = [], y: number[] = [];
  if (pins.length && top) {
    const t = model.rowOf(top);
    for (const { profile, value, weight } of pins) {
      const r = model.rowOf(profile);
      rows.push(r.map((v, i) => (weight ?? PIN_WEIGHT) * (v - (value / 10) * t[i]!)));
      y.push(0);
    }
  }
  for (const j of judgments) {
    const l = profiles.get(j.leftProfileId), r = profiles.get(j.rightProfileId);
    if (!l || !r) continue;
    const a = model.rowOf(l), b = model.rowOf(r);
    rows.push(a.map((v, i) => v - b[i]!));
    y.push(scoreOf(j));
  }
  const w = boundedLeastSquares(rows, y, model.params.map(() => true));
  return new Map(model.params.map((p, i) => [p, w[i]!]));
}

export const profileValue = (model: ProfileModel, weights: Map<string, number>, p: ScaleProfileView) =>
  model.rowOf(p).reduce((s, v, i) => s + v * (weights.get(model.params[i]!) ?? 0), 0);

/** A linear map that puts `zero` on 0 and `top` on `max` */
export function anchorMap(zero: number, top: number, max = 10): (v: number) => number {
  const span = top - zero;
  return (v) => (span > 0 ? ((v - zero) / span) * max : NaN);
}

/** Circular triads among items judged pairwise (equal counts as no win): A > B > C > A */
export function circularTriads(judgments: ScaleJudgmentView[], include: (profileId: string) => boolean): { triads: number; triples: number } {
  const beats = new Map<string, number>();
  const key = (a: string, b: string) => `${a}|${b}`;
  for (const j of judgments) {
    if (!include(j.leftProfileId) || !include(j.rightProfileId)) continue;
    const s = scoreOf(j);
    if (s > 0) beats.set(key(j.leftProfileId, j.rightProfileId), (beats.get(key(j.leftProfileId, j.rightProfileId)) ?? 0) + 1);
    if (s < 0) beats.set(key(j.rightProfileId, j.leftProfileId), (beats.get(key(j.rightProfileId, j.leftProfileId)) ?? 0) + 1);
  }
  const wins = (a: string, b: string) => (beats.get(key(a, b)) ?? 0) > (beats.get(key(b, a)) ?? 0);
  const judged = (a: string, b: string) => beats.has(key(a, b)) || beats.has(key(b, a));
  const ids = [...new Set([...beats.keys()].flatMap((k) => k.split("|")))];
  let triads = 0, triples = 0;
  for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) for (let c = b + 1; c < ids.length; c++) {
    const [x, y, z] = [ids[a]!, ids[b]!, ids[c]!];
    if (!judged(x, y) || !judged(y, z) || !judged(x, z)) continue;
    triples++;
    if ((wins(x, y) && wins(y, z) && wins(z, x)) || (wins(y, x) && wins(z, y) && wins(x, z))) triads++;
  }
  return { triads, triples };
}

/** Mirrored repeats: the same direction as the first answer, and the mean absolute difference of the scores */
export function repeatAgreement(judgments: ScaleJudgmentView[]): { pairs: number; sameDirection: number; meanAbsDiff: number } {
  const byId = new Map(judgments.map((j) => [j.id, j]));
  let pairs = 0, same = 0, diff = 0;
  for (const r of judgments) {
    const o = r.repeatOfId ? byId.get(r.repeatOfId) : undefined;
    if (!o) continue;
    // the score of the repeat from the first answer's left side
    const first = scoreOf(o);
    const again = o.leftProfileId === r.leftProfileId ? scoreOf(r) : -scoreOf(r);
    pairs++;
    if (Math.sign(first) === Math.sign(again)) same++;
    diff += Math.abs(first - again);
  }
  return { pairs, sameDirection: same, meanAbsDiff: pairs ? diff / pairs : 0 };
}

/** Spearman's rank correlation of two equally long lists */
export function spearman(a: number[], b: number[]): number {
  const rank = (v: number[]) => { const o = v.map((x, i) => [x, i] as const).sort((p, q) => p[0] - q[0]); const r = new Array<number>(v.length); o.forEach(([, i], k) => { r[i] = k; }); return r; };
  const ra = rank(a), rb = rank(b), n = a.length;
  if (n < 2) return NaN;
  const d = ra.reduce((s, x, i) => s + (x - rb[i]!) ** 2, 0);
  return 1 - (6 * d) / (n * (n * n - 1));
}

/** Rarity on a logit scale: the share of people who did not cross, ln((N − n) / n); crossed by nobody / everybody → ±∞ clipped */
export function rarityLogit(crossed: number, people: number): number {
  const n = Math.min(Math.max(crossed, 0.5), people - 0.5);
  return Math.log((people - n) / n);
}

// ── saturation (2026-12-21) ──
// The judgments placed the upper range denser than a sum allows (fit 2 study): two "clearly" steps between the Pain
// group and Control within ~3 points. The saturating model keeps the profile as a sum of non-negative level weights s,
// but its value is c · (1 − e^(−s)): small loads add almost linearly, heavy ones approach the asymptote c. Anchored as
// before (0 → 0, Control → 10), so a combination above Control stays below 10 · c / v(Control).

export type SaturationFit = { weights: Map<string, number>; c: number };

/** Least squares on the answer scores: score ≈ v(left) − v(right), v = c · (1 − e^(−row · w)), w ≥ 0, c > 0; pins hold
 * v(p) at value / 10 · v(top). Projected Adam on the analytic gradient, started from the additive fit */
export function fitProfilesSaturating(model: ProfileModel, profiles: Map<string, ScaleProfileView>, judgments: ScaleJudgmentView[], pins: ProfilePin[] = [], top?: ScaleProfileView, iterations = 6000): SaturationFit {
  const n = model.params.length;
  const pairs: { a: number[]; b: number[]; y: number }[] = [];
  for (const j of judgments) {
    const l = profiles.get(j.leftProfileId), r = profiles.get(j.rightProfileId);
    if (l && r) pairs.push({ a: model.rowOf(l), b: model.rowOf(r), y: scoreOf(j) });
  }
  const pinRows = pins.length && top ? pins.map((p) => ({ a: model.rowOf(p.profile), ratio: p.value / 10, k: p.weight ?? PIN_WEIGHT })) : [];
  const t = top ? model.rowOf(top) : null;
  // start: the additive weights scaled so that the heaviest profile sits at s ≈ 2
  const add = fitProfiles(model, profiles, judgments, pins, top);
  const w0 = model.params.map((p) => add.get(p) ?? 0);
  const sums = pairs.flatMap((p) => [p.a, p.b]).map((row) => row.reduce((s, v, i) => s + v * w0[i]!, 0));
  const big = Math.max(1e-6, ...sums);
  const w = w0.map((x) => (x * 2) / big);
  let c = big / (1 - Math.exp(-2));
  const dot = (row: number[], x: number[]) => row.reduce((s, v, i) => s + v * x[i]!, 0);
  const m = new Array<number>(n + 1).fill(0), v = new Array<number>(n + 1).fill(0);
  const lr = 0.01, b1 = 0.9, b2 = 0.999;
  for (let it = 1; it <= iterations; it++) {
    const g = new Array<number>(n + 1).fill(0);
    for (const p of pairs) {
      const ea = Math.exp(-dot(p.a, w)), eb = Math.exp(-dot(p.b, w));
      const res = p.y - c * (eb - ea);
      for (let i = 0; i < n; i++) if (p.a[i] || p.b[i]) g[i]! += -2 * res * c * ((p.a[i] ?? 0) * ea - (p.b[i] ?? 0) * eb);
      g[n]! += -2 * res * (eb - ea);
    }
    if (t) for (const p of pinRows) {
      const ep = Math.exp(-dot(p.a, w)), et = Math.exp(-dot(t, w));
      const q = p.k * c * ((1 - ep) - p.ratio * (1 - et));
      for (let i = 0; i < n; i++) if (p.a[i] || t[i]) g[i]! += 2 * q * p.k * c * ((p.a[i] ?? 0) * ep - p.ratio * (t[i] ?? 0) * et);
      g[n]! += 2 * q * p.k * ((1 - ep) - p.ratio * (1 - et));
    }
    for (let i = 0; i <= n; i++) {
      m[i] = b1 * m[i]! + (1 - b1) * g[i]!;
      v[i] = b2 * v[i]! + (1 - b2) * g[i]! ** 2;
      const step = (lr * (m[i]! / (1 - b1 ** it))) / (Math.sqrt(v[i]! / (1 - b2 ** it)) + 1e-8);
      if (i < n) w[i] = Math.max(0, w[i]! - step);
      else c = Math.max(1e-3, c - step * Math.max(1, c));
    }
  }
  return { weights: new Map(model.params.map((p, i) => [p, w[i]!])), c };
}

/** A profile's value under a saturating fit (raw, before anchoring) */
export const saturatedValue = (model: ProfileModel, fit: SaturationFit, p: ScaleProfileView) =>
  fit.c * (1 - Math.exp(-model.rowOf(p).reduce((s, v, i) => s + v * (fit.weights.get(model.params[i]!) ?? 0), 0)));
