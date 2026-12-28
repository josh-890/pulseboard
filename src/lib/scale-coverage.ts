// Scale calibration v2.1 — what round 4 asks for (2026-12-21, agreed with the user): the photos of the collection
// "Kalibrierung" should span the display space so the fit can tell the axes apart. Pure — the stage counts the placed
// profiles' levels as the user sets them.
//
// Core: each opening's stage (VP pussy 1–8, VA anus 1–9; re-cut 2026-12-22 — src/lib/scale-anchors.ts) × Z (Address since 2026-12-28 — her intention to show: low 0–2 · high 3–5), two
// photos per cell, and within each cell one with little commitment (M 0–1) and one with much (M 2–3) — the "unfitting"
// combinations separate the axes. Beside it: exposure, body function, strain per opening (UP / UA), arousal signs and
// publicity. Solo photos first; the other axes come in later rounds. (T and H left on 2026-12-21: only the visible is
// valued.)
// Re-cut 2026-12-24 (with the user): the Z columns are 3 shown · 4 presented · 5 maximal display, each asked only up to the
// stage that pose can reach — a posture the body takes on its own (Z3) opens at most to the vestibule / a free rosette;
// from an open entrance / ring on the body is arranged for it (Z4+). Z ≤ 2 leaves the core: there VP / VA are 0 unless
// something happens at the opening (src/lib/scale-strain.ts openingRelevant), and those photos count in the strain targets.

export const CALIBRATION_COLLECTION = "Kalibrierung";
/** the Details sizes (closeness of the lens), index = stored value; not an axis — the fit normalises it */
export const DETAILS = ["XXS", "XS", "S", "M", "L", "XL", "XXL"] as const;
/** the key under which a photo's Details join its levels for the coverage only (never saved as a level) */
export const DETAILS_KEY = "_details";

type Levels = Record<string, number>;
export type CoverageTarget = { id: string; group: string; label: string; want: number; test: (l: Levels) => boolean };
export type Port = "VP" | "VA";

const mLow = (l: Levels) => (l.M ?? 0) <= 1;
/** short names of the stages (index = level) */
export const PORT_NAMES: Record<Port, string[]> = {
  VP: ["not in view / not relevant", "closed", "apart", "free", "vestibule open", "entrance open", "inside", "depth", "cervix"],
  VA: ["not in view / not relevant", "closed", "apart", "free", "rosette relaxed", "rim stretched", "ring open", "canal", "deep", "far end"],
};
export const PORT_LABEL: Record<Port, string> = { VP: "Pussy", VA: "Anus" };
/** the core rows per opening */
export const CORE_LEVELS: Record<Port, number[]> = { VP: [1, 2, 3, 4, 5, 6, 7, 8], VA: [1, 2, 3, 4, 5, 6, 7, 8, 9] };

/** the Z columns of the core */
export const CORE_Z = [3, 4, 5] as const;
export type CoreZ = (typeof CORE_Z)[number];
export const Z_NAMES: Record<CoreZ, string> = { 3: "shown", 4: "presented", 5: "flaunted" };
/** the highest stage a Z level can reach — beyond it the cell does not occur and is not asked for */
export const CORE_MAX: Record<Port, Record<CoreZ, number>> = { VP: { 3: 4, 4: 8, 5: 8 }, VA: { 3: 3, 4: 9, 5: 9 } };
export const cellAsked = (port: Port, v: number, z: CoreZ) => v <= CORE_MAX[port][z];

/** a core cell: the opening at level v, at Z z */
export const coreCell = (port: Port, v: number, z: CoreZ) => (l: Levels) => (l[port] ?? 0) === v && (l.Z ?? 0) === z;
/** an opening graded outside the core: beyond what its Z can reach, or seen only by the way (Z ≤ 2, no strain) */
export const outsideCore = (port: Port) => (l: Levels) => {
  const v = l[port] ?? 0, z = l.Z ?? 0;
  if (!v) return false;
  if (z >= 3) return !cellAsked(port, v, Math.min(z, 5) as CoreZ);
  return !(l[port === "VP" ? "UP" : "UA"] ?? 0);
};

const one = (id: string, group: string, label: string, want: number, test: (l: Levels) => boolean): CoverageTarget => ({ id, group, label, want, test });

export const TARGETS: CoverageTarget[] = [
  one("E1", "Exposure", "partially uncovered", 2, (l) => l.E === 1),
  one("E2", "Exposure", "naked, private parts not in view or only by the way", 2, (l) => l.E === 2 && !l.VP && !l.VA),
  one("F1", "Body function", "she urinates / squirts", 2, (l) => (l.F ?? 0) >= 1),
  ...(["light", "clear", "stretched", "at the limit", "harmed"] as const).flatMap((name, i) => [
    one(`UP${i + 1}`, "Strain at the pussy", name, i < 3 ? 2 : 1, (l) => l.UP === i + 1),
    one(`UA${i + 1}`, "Strain at the anus", name, i < 3 ? 2 : 1, (l) => l.UA === i + 1),
  ]),
  one("R1", "Arousal signs", "signs", 3, (l) => l.R === 1),
  one("R2", "Arousal signs", "unmistakable", 2, (l) => l.R === 2),
  // the closeness of the lens, spread so the fit can measure its effect (pairs: same pose, far and near, show it best)
  one("Dt-far", "Details", "XXS–S (far)", 3, (l) => l[DETAILS_KEY] != null && l[DETAILS_KEY]! <= 2),
  one("Dt-M", "Details", "M", 3, (l) => l[DETAILS_KEY] === 3),
  one("Dt-L", "Details", "L", 3, (l) => l[DETAILS_KEY] === 4),
  one("Dt-XL", "Details", "XL", 3, (l) => l[DETAILS_KEY] === 5),
  one("Dt-XXL", "Details", "XXL", 3, (l) => l[DETAILS_KEY] === 6),
  one("O1", "Publicity", "at the window", 1, (l) => l.O === 1),
  one("O2", "Publicity", "secluded", 1, (l) => l.O === 2),
  one("O3", "Publicity", "could be seen", 2, (l) => l.O === 3),
  one("O4", "Publicity", "people in view", 1, (l) => l.O === 4),
  one("O5", "Publicity", "seen on purpose", 1, (l) => l.O === 5),
];

export type CoreCount = { port: Port; v: number; z: CoreZ; n: number; mLow: number; mHigh: number };
export type Coverage = { core: CoreCount[]; outside: Record<Port, number>; targets: (CoverageTarget & { have: number })[]; photos: number; withLevels: number };

/** Counts the placed photos' levels against the targets — a photo counts in every target it meets */
export function coverage(placed: Levels[]): Coverage {
  const core: CoreCount[] = [];
  for (const port of ["VP", "VA"] as const) for (const v of CORE_LEVELS[port]) for (const z of CORE_Z) {
    if (!cellAsked(port, v, z)) continue;
    const hit = placed.filter(coreCell(port, v, z));
    core.push({ port, v, z, n: hit.length, mLow: hit.filter(mLow).length, mHigh: hit.filter((l) => !mLow(l)).length });
  }
  return {
    core,
    outside: { VP: placed.filter(outsideCore("VP")).length, VA: placed.filter(outsideCore("VA")).length },
    targets: TARGETS.map((t) => ({ ...t, have: placed.filter(t.test).length })),
    photos: placed.length,
    withLevels: placed.filter((l) => Object.entries(l).some(([k, o]) => k !== DETAILS_KEY && o > 0)).length,
  };
}

/** a core cell is complete with two photos, one of little and one of much commitment */
export const cellDone = (c: CoreCount) => c.n >= 2 && c.mLow >= 1 && c.mHigh >= 1;
