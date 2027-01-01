// Scale calibration v2.1 — strain (2026-12-21 with the user). VP / VA only say what is seen; how the sight is reached
// (fingers helping, pull, something inside) is the strain. Split like V: UP at the pussy, UA at the anus — the fit weighs
// each opening on its own, so no taboo premium is needed — and U for the rest of the body (mouth, throat, nipples, skin:
// a general load rather than stretching). Same ladder everywhere; each level names the way from outside and from inside.

/** the port-neutral first cut of the same day (kept for scripts/scale-calibration-v2-1-2026-12.ts and
 * scripts/scale-calibration-v2-1-strain-2026-12.ts; superseded by the split below) */
export const U_LEVELS = [
  "none: the pose alone, no hand pulls, nothing enters",
  "light: fingers hold open or help, a light pull, the tissue stays relaxed — or a finger / toy at or just in the opening",
  "clear: pulled clearly, the skin visibly taut — or something of normal size in her (the mouth too)",
  "stretched: strong pull, clamps, weight; stretch marks, reddened — or large, deep, several fingers, a closed instrument",
  "at the limit: pulled to the limit — or a fist, very large, two in one opening, deepthroat, an opened speculum",
  "harmed: prolapse, injury, lasting marks",
];

export const UP_LEVELS = [
  "none: the pose alone, no hand pulls, nothing in it",
  "light: fingers hold the labia open or help, a light pull — or a finger / toy at or just in the entrance",
  "clear: the labia pulled clearly, visibly taut — or something of normal size in her",
  "stretched: strong pull, clamps, weight; stretch marks, swollen — or large, deep, several fingers, a closed speculum",
  "at the limit: pulled as far as it goes — or a fist, very large, two at once, an opened speculum",
  "harmed: prolapse, injury, lasting marks",
];

export const UA_LEVELS = [
  "none: the pose alone, no hand pulls, nothing in it",
  "light: hands spread the cheeks or fingers pull at the rim lightly — or a finger / toy at or just in the rosette",
  "clear: the rim pulled clearly, visibly taut — or something of normal size in her anus",
  "stretched: strong pull, hooks, clamps; stretch marks, swollen — or large, deep, several fingers, a closed instrument",
  "at the limit: pulled as far as it goes — or a fist, very large, two at once, an opened speculum",
  "harmed: prolapse, injury, lasting marks",
];

export const BODY_LOAD_LEVELS = [
  "none: nothing loads her body beyond the pose",
  "light: light clamps or pegs, something playfully in her mouth, a light slap",
  "clear: something of normal size in her mouth, clamps that visibly pull, the skin reddened",
  "stretched: heavy clamps or weight, deep in the throat, gagging, choked, slapped hard",
  "at the limit: deepthroat to the limit, choked hard, weight to the limit",
  "harmed: welts, wax burns, injury, lasting marks",
];

/** the strain at an opening only counts when the opening is in view */
export const STRAIN_PORT: Record<string, "VP" | "VA"> = { UP: "VP", UA: "VA" };

/** whether a level of `key` can be set with these levels — UP needs VP > 0, UA needs VA > 0 */
export const strainAllowed = (key: string, levels: Record<string, number>) => {
  const port = STRAIN_PORT[key];
  return !port || (levels[port] ?? 0) > 0;
};

/** sets one level and clears a strain whose opening went out of view. Since 2026-12-28 a 0 is kept — set on purpose,
 * it differs from "not set" (src/lib/scale-rules.ts); `withoutLevel` takes a level away */
export function withLevel(levels: Record<string, number>, key: string, ordinal: number): Record<string, number> {
  const next = { ...levels, [key]: ordinal };
  for (const k of Object.keys(STRAIN_PORT)) if (next[k] && !strainAllowed(k, next)) delete next[k];
  return next;
}

/** takes one level away (back to "not set") and clears a strain whose opening went out of view */
export function withoutLevel(levels: Record<string, number>, key: string): Record<string, number> {
  const next = { ...levels };
  delete next[key];
  for (const k of Object.keys(STRAIN_PORT)) if (next[k] && !strainAllowed(k, next)) delete next[k];
  return next;
}

/** the strain axis at each opening */
export const PORT_STRAIN: Record<"VP" | "VA", "UP" | "UA"> = { VP: "UP", VA: "UA" };

/** VP / VA count only where the region matters (2026-12-24): the pose is there to show it (Z ≥ 3) or something
 * happens at it (strain). Seen only by the way (Z ≤ 2, nothing there) they stay 0 — Z and E carry that sight. */
export const openingRelevant = (key: "VP" | "VA", levels: Record<string, number>) =>
  (levels.Z ?? 0) >= 3 || (levels[PORT_STRAIN[key]] ?? 0) > 0;

/** an opening graded although it only shows by the way — worth a second look (a hint, never a lock) */
export const openingByTheWay = (key: string, levels: Record<string, number>) =>
  (key === "VP" || key === "VA") && (levels[key] ?? 0) > 0 && !openingRelevant(key, levels);

/**
 * Axes with a range (2027-01-01, agreed with the user): the phases showing → flaunting → opening → insert → partner →
 * abuse are one direction, each axis tells apart one stretch of it. Z (Address) is graded up to the transition into
 * opening — strain 1 at an opening (the first tension meant to open) is the transition, where Z still counts; from
 * strain 2 (clearly taut, or something in her) the act carries the load and Z is beyond its range: not graded, not
 * counted by the fit or the suggestion, not asked for. A value set before stays stored (the range is reversible).
 * Returns the reason, null when the axis is within its range.
 */
export function beyondRange(key: string, levels: Record<string, number>): string | null {
  if (key !== "Z") return null;
  const why = [(levels.UP ?? 0) >= 2 && `UP ${levels.UP}`, (levels.UA ?? 0) >= 2 && `UA ${levels.UA}`].filter(Boolean);
  return why.length ? `Z is beyond its range here (${why.join(", ")}): the photo has left showing, the act carries the load — Z is not graded or counted.` : null;
}

/** the levels the value is built from — without the axes beyond their range */
export function valuedLevels(levels: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(levels).filter(([k]) => !beyondRange(k, levels)));
}

/**
 * Address worth a second look (2026-12-31, agreed with the user — a hint, never a floor): the opening is open (VP from 5
 * "entrance open", VA from 6 "ring open") while Z is 2 or less. Usually such photos address the viewer, but the pose
 * does not raise Z by itself — a self-absorbed moment stays low. Since 2027-01-01 strain 2 or more no longer asks: Z
 * is beyond its range there (`beyondRange`). Returns the reason, null when there is nothing to check.
 */
export function addressToCheck(levels: Record<string, number>): string | null {
  const z = levels.Z;
  if (z === undefined || z > 2 || beyondRange("Z", levels)) return null;
  const why = [
    (levels.VP ?? 0) >= 5 && `VP ${levels.VP}`,
    (levels.VA ?? 0) >= 6 && `VA ${levels.VA}`,
  ].filter(Boolean);
  return why.length ? `Z ${z} with ${why.join(", ")} — is it really not done for the viewer? The pose does not raise Z by itself; check her signs.` : null;
}
