// Scale calibration v2 — what round 4 asks for (2026-12-21, agreed with the user): the photos of the collection
// "Kalibrierung" should span the display space so the fit can tell the axes apart. Pure — the stage counts the placed
// profiles' levels as the user sets them.
//
// Core: V (opening, 0–6) × Z (putting on display: low 0–1 · high 2–3), two photos per cell, and within each cell one with
// little commitment (M 0–1) and one with much (M 2–3) — the "unfitting" combinations separate the axes. Beside it: the
// transitions of E, a body function, the body (U), the anus spread over V 1/3/5/6, the real reaction, and optional
// levels outside display.

export const CALIBRATION_COLLECTION = "Kalibrierung";

type Levels = Record<string, number>;
export type CoverageTarget = { id: string; group: string; label: string; want: number; test: (l: Levels) => boolean };

const zLow = (l: Levels) => (l.Z ?? 0) <= 1;
const mLow = (l: Levels) => (l.M ?? 0) <= 1;
export const V_NAMES = ["closed", "parted", "pink", "entrance open", "inside", "depth", "to the cervix"];

/** a core cell: V = v, Z low or high */
export const coreCell = (v: number, high: boolean) => (l: Levels) => (l.V ?? 0) === v && (l.E ?? 0) >= 3 && zLow(l) === !high;

export const TARGETS: CoverageTarget[] = [
  { id: "E1", group: "Exposure", label: "partially uncovered", want: 2, test: (l) => l.E === 1 },
  { id: "E2", group: "Exposure", label: "naked, no focus on the intimate area", want: 2, test: (l) => l.E === 2 },
  { id: "F1", group: "Body function", label: "she urinates / squirts", want: 2, test: (l) => (l.F ?? 0) >= 1 },
  { id: "U2", group: "Body", label: "stretched, reddened", want: 2, test: (l) => l.U === 2 },
  { id: "U3", group: "Body", label: "at the limit (gaping)", want: 2, test: (l) => l.U === 3 },
  { id: "U4", group: "Body", label: "prolapse, marks", want: 1, test: (l) => l.U === 4 },
  ...[1, 3, 5, 6].map((v): CoverageTarget => ({ id: `T-V${v}`, group: "At her anus", label: `V ${v} ${V_NAMES[v]}`, want: 2, test: (l) => l.T === 1 && (l.V ?? 0) === v })),
  { id: "R1", group: "Real reaction", label: "visibly aroused", want: 3, test: (l) => l.R === 1 },
  { id: "R2", group: "Real reaction", label: "orgasm", want: 2, test: (l) => l.R === 2 },
  { id: "I", group: "Optional", label: "with partners", want: 2, test: (l) => (l.I ?? 0) >= 2 },
  { id: "O", group: "Optional", label: "outdoors / seen", want: 1, test: (l) => (l.O ?? 0) >= 1 },
  { id: "GX", group: "Optional", label: "facial, urine, ATM", want: 2, test: (l) => (l.G ?? 0) >= 2 },
  { id: "H", group: "Optional", label: "a marked mood", want: 1, test: (l) => (l.H ?? 0) >= 1 },
];

export type CoreCount = { v: number; high: boolean; n: number; mLow: number; mHigh: number };
export type Coverage = { core: CoreCount[]; targets: (CoverageTarget & { have: number })[]; photos: number; withLevels: number };

/** Counts the placed photos' levels against the targets — a photo counts in every target it meets */
export function coverage(placed: Levels[]): Coverage {
  const core: CoreCount[] = [];
  for (let v = 0; v <= 6; v++) for (const high of [false, true]) {
    const hit = placed.filter(coreCell(v, high));
    core.push({ v, high, n: hit.length, mLow: hit.filter(mLow).length, mHigh: hit.filter((l) => !mLow(l)).length });
  }
  return {
    core,
    targets: TARGETS.map((t) => ({ ...t, have: placed.filter(t.test).length })),
    photos: placed.length,
    withLevels: placed.filter((l) => Object.values(l).some((o) => o > 0)).length,
  };
}

/** a core cell is complete with two photos, one of little and one of much commitment */
export const cellDone = (c: CoreCount) => c.n >= 2 && c.mLow >= 1 && c.mHigh >= 1;
