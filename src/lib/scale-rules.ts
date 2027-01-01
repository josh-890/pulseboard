// Scale calibration v2.1 — sort by axis (2026-12-28, agreed with the user). Every chosen photo must have every axis set
// on purpose before its value is comparable; "not set" and "0" differ (a level of 0 is stored when the user sets it).
// A few levels follow from rules already decided — they are set by the rule, marked "by rule" and shown apart, and the
// user can override any of them. A rule value goes again when its condition goes (the axis becomes a gap). Pure.

import { beyondRange, PORT_STRAIN } from "@/lib/scale-strain";

type Levels = Record<string, number>;

/** the axes a solo calibration photo needs (I, S, G, X, W, A, D come in later rounds) — and Details beside them */
export const SOLO_AXES = ["E", "Z", "VP", "UP", "VA", "UA", "M", "U", "F", "R", "O"] as const;
/** the pseudo-axis key of the Details (closeness of the lens) in the sort view — stored on the profile, not a level */
export const DETAILS_AXIS = "Details";
/** the default target count of a level's bucket */
export const DEFAULT_TARGET = 5;

/**
 * The levels a photo has with the rules applied to the user's own: the rule fills an axis only where the user set none.
 * - Z ≤ 2 (seen by the way) and no strain there → VP 0 / VA 0 (not relevant)
 * - VP 0 → UP 0, VA 0 → UA 0 (no strain where the opening is not in view)
 * - E 0 (dressed) and Z 0 (covered) → O 0 (publicity counts only when something is exposed)
 * A rule sets only an axis in `present` (the version's attributes), when given.
 */
export function applyRules(user: Levels, present?: ReadonlySet<string>): { levels: Levels; rule: string[] } {
  const levels: Levels = { ...user };
  const rule: string[] = [];
  // only axes the version has (`present`, when given)
  const byRule = (key: string, value: number) => {
    if (levels[key] !== undefined || (present && !present.has(key))) return;
    levels[key] = value;
    rule.push(key);
  };
  for (const port of ["VP", "VA"] as const) {
    const z = levels.Z;
    if (z !== undefined && z <= 2 && !((levels[PORT_STRAIN[port]] ?? 0) > 0)) byRule(port, 0);
  }
  for (const port of ["VP", "VA"] as const) if (levels[port] === 0) byRule(PORT_STRAIN[port], 0);
  if (levels.E === 0 && levels.Z === 0) byRule("O", 0);
  return { levels, rule };
}

/** the user's own levels: the stored ones without those a rule set */
export function userLevels(levels: Levels, rule: readonly string[]): Levels {
  return Object.fromEntries(Object.entries(levels).filter(([k]) => !rule.includes(k)));
}

/** a photo is chosen once the user set anything on it — a level of their own or its Details */
export function isChosen(levels: Levels, rule: readonly string[], details: number | null): boolean {
  return details != null || Object.keys(levels).some((k) => !rule.includes(k));
}

/** the axes still missing on a photo (Details last) — empty when it is complete; an axis beyond its range is not
 * missing (2027-01-01) */
export function missingAxes(levels: Levels, details: number | null, axes: readonly string[] = SOLO_AXES): string[] {
  return [...axes.filter((k) => levels[k] === undefined && !beyondRange(k, levels)), ...(details == null ? [DETAILS_AXIS] : [])];
}
