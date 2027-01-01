// Scale calibration — the suggested value on the card (2026-12-27, agreed with the user: "approach it from two sides").
// Pure. The model side: the saturating profile fit of the current version (as `scripts/scale-calibration-fit.ts --model
// saturation`, no pins, nothing saved) over every judgment and the placed categories' values; the card evaluates it for
// the levels set at the moment. The neighbour side (the nearest placed categories) comes from `categoryFit`.
// A suggestion pulls the user's value towards it (anchoring, as the round-1 recommendation did) — it is shown as a band
// (± the model's typical miss on the user's values) and can be switched off; axes the fit cannot yet tell apart
// (a level alone worth ~0) are marked "open" rather than counted as nothing.

import { fitProfilesSaturating, PLACEMENT_WEIGHT, profileModel, type SaturationFit } from "@/lib/scale-fit";
import { fitPoints, placementState, type UnitPhoto } from "@/lib/scale-categories";
import { valuedLevels } from "@/lib/scale-strain";
import type { ScaleJudgmentView, ScaleProfileView, ScaleRatingView } from "@/lib/scale-calibration";

/** the fit as the client gets it (plain JSON) */
export type SuggestionFit = {
  weights: Record<string, number>;
  c: number;
  /** the raw value of Control (= 10 on the scale) */
  top: number;
  levelsMax: Record<string, number>;
  nominal: string[];
  combos: [number, number][];
  /** the model's typical miss on the user's values (RMS over the photos with a value), null = none yet */
  rms: number | null;
  points: number;
  judgments: number;
};

export type SuggestionPart = { key: string; ordinal: number; /** this level alone, on 0 … 10 */ alone: number; /** the fit cannot weigh it yet */ open: boolean };
export type Suggestion = { value: number; low: number; high: number; parts: SuggestionPart[] };

/** a level alone below this counts as "not yet weighed" */
export const OPEN_BELOW = 0.05;
const COMBINED = ["G", "X"] as const;

type Attr = { key: string; nominal: boolean; levels: { ordinal: number }[] };

/** The model behind the suggestion — null without judgments or without the Control boundary as the top */
export function buildSuggestionFit(input: { attributes: Attr[]; profiles: ScaleProfileView[]; judgments: ScaleJudgmentView[]; units: UnitPhoto[]; ratings: ScaleRatingView[]; iterations?: number }): SuggestionFit | null {
  const { attributes, profiles, judgments, units, ratings } = input;
  if (!judgments.length) return null;
  const byId = new Map(profiles.map((p) => [p.id, p]));
  const boundaries = profiles.filter((p) => p.kind === "BOUNDARY");
  const maxA = Math.max(...boundaries.map((b) => b.levels.A ?? 0));
  const control = boundaries.find((p) => (p.levels.A ?? 0) === maxA && p.label.startsWith("Control"));
  if (!control) return null;
  const levelsMax = Object.fromEntries(attributes.map((a) => [a.key, Math.max(0, ...a.levels.map((l) => l.ordinal))]));
  const combos = profiles.filter((p) => p.kind === "SYNTHETIC" && "G" in p.levels && "X" in p.levels).map((p) => [p.levels.G!, p.levels.X!] as [number, number]);
  const nominal = attributes.filter((a) => a.nominal).map((a) => a.key);
  const model = profileModel(new Map(Object.entries(levelsMax)), combos, [...COMBINED], new Set(nominal));

  // one data point per placed category / single photo (its reference photo) + the repeats — as the fit script
  const state = placementState(units, ratings);
  const counted = [...fitPoints(state).map((x) => ({ profileId: x.profileId, value: x.value })), ...ratings.filter((r) => r.repeatOfId)];
  const anchors = counted.flatMap((r) => { const p = byId.get(r.profileId); return p ? [{ profile: p, value: r.value, weight: PLACEMENT_WEIGHT }] : []; });
  const sat = fitProfilesSaturating(model, byId, judgments, anchors, control, input.iterations);
  const fit: SuggestionFit = { weights: Object.fromEntries(sat.weights), c: sat.c, top: rawValue(model, sat, control.levels), levelsMax, nominal, combos, rms: null, points: counted.length, judgments: judgments.length };
  if (!(fit.top > 0)) return null;

  const misses = [...state.photos].flatMap(([id, x]) => { const p = byId.get(id); return p && x.value != null ? [(x.value - scaled(fit, p.levels)) ** 2] : []; });
  fit.rms = misses.length ? Math.sqrt(misses.reduce((s, x) => s + x, 0) / misses.length) : null;
  return fit;
}

function rawValue(model: ReturnType<typeof profileModel>, sat: SaturationFit, levels: Record<string, number>) {
  const row = model.rowOf({ id: "", kind: "PLACED", label: "", vignette: null, sortOrder: 0, levels });
  return sat.c * (1 - Math.exp(-row.reduce((s, v, i) => s + v * (sat.weights.get(model.params[i]!) ?? 0), 0)));
}

/** a set of levels on 0 … 10 under the fit (Control = 10; may pass 10 above Control) */
function scaled(fit: SuggestionFit, levels: Record<string, number>): number {
  const model = profileModel(new Map(Object.entries(fit.levelsMax)), fit.combos, [...COMBINED], new Set(fit.nominal));
  return (rawValue(model, { weights: new Map(Object.entries(fit.weights)), c: fit.c }, levels) / fit.top) * 10;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** The suggestion for the levels set now — null when none is set */
export function suggest(fit: SuggestionFit, all: Record<string, number>): Suggestion | null {
  // an axis beyond its range adds nothing (2027-01-01)
  const levels = valuedLevels(all);
  const set = Object.entries(levels).filter(([k, o]) => o > 0 && k in fit.levelsMax);
  if (!set.length) return null;
  const value = scaled(fit, Object.fromEntries(set));
  const parts: SuggestionPart[] = [];
  for (const [key, ordinal] of set) {
    if ((COMBINED as readonly string[]).includes(key)) continue;
    const alone = scaled(fit, { [key]: ordinal });
    parts.push({ key, ordinal, alone: round1(alone), open: alone < OPEN_BELOW });
  }
  if (set.some(([k]) => (COMBINED as readonly string[]).includes(k))) {
    const gx = { G: levels.G ?? 0, X: levels.X ?? 0 };
    const alone = scaled(fit, gx);
    parts.push({ key: "G×X", ordinal: gx.G * 10 + gx.X, alone: round1(alone), open: alone < OPEN_BELOW });
  }
  parts.sort((a, b) => b.alone - a.alone || a.key.localeCompare(b.key));
  const miss = fit.rms ?? 0;
  return { value: round1(value), low: round1(Math.max(0, value - miss)), high: round1(Math.min(10, value + miss)), parts };
}
