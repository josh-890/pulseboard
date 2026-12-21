// Scale calibration v2.1 — what round 4 asks for (2026-12-21, agreed with the user): the photos of the collection
// "Kalibrierung" should span the display space so the fit can tell the axes apart. Pure — the stage counts the placed
// profiles' levels as the user sets them.
//
// Core: each opening's detail grade (VP pussy, VA anus, 1–9) × Z (display of the private parts: low 0–2 · high 3–5), two
// photos per cell, and within each cell one with little commitment (M 0–1) and one with much (M 2–3) — the "unfitting"
// combinations separate the axes. Beside it: exposure, body function, strain, taboo, the real reaction, publicity and
// attitude. Solo photos first; the other axes come in later rounds.

export const CALIBRATION_COLLECTION = "Kalibrierung";

type Levels = Record<string, number>;
export type CoverageTarget = { id: string; group: string; label: string; want: number; test: (l: Levels) => boolean };
export type Port = "VP" | "VA";

const zLow = (l: Levels) => (l.Z ?? 0) <= 2;
const mLow = (l: Levels) => (l.M ?? 0) <= 1;
/** short names of the detail grades 1–9 (index = level) */
export const PORT_NAMES: Record<Port, string[]> = {
  VP: ["not in view", "natural", "apart", "gaping", "parted", "pink", "entrance open", "inside", "depth", "cervix"],
  VA: ["not in view", "natural", "apart", "spread", "rosette relaxed", "rim stretched", "ring open", "canal", "deep", "far end"],
};
export const PORT_LABEL: Record<Port, string> = { VP: "Pussy", VA: "Anus" };
export const CORE_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** a core cell: the opening at level v, Z low or high */
export const coreCell = (port: Port, v: number, high: boolean) => (l: Levels) => (l[port] ?? 0) === v && zLow(l) === !high;

const one = (id: string, group: string, label: string, want: number, test: (l: Levels) => boolean): CoverageTarget => ({ id, group, label, want, test });
const ATTITUDES = ["seductive", "playful", "experimenting", "naughty", "nasty", "innocent", "sensual"];

export const TARGETS: CoverageTarget[] = [
  one("E1", "Exposure", "partially uncovered", 2, (l) => l.E === 1),
  one("E2", "Exposure", "naked, private parts not in view", 2, (l) => l.E === 2 && !l.VP && !l.VA),
  one("F1", "Body function", "she urinates / squirts", 2, (l) => (l.F ?? 0) >= 1),
  one("U1", "Strain", "at the entrance", 2, (l) => l.U === 1),
  one("U2", "Strain", "penetrated", 2, (l) => l.U === 2),
  one("U3", "Strain", "stretched", 2, (l) => l.U === 3),
  one("U4", "Strain", "at the limit", 1, (l) => l.U === 4),
  one("U5", "Strain", "harmed", 1, (l) => l.U === 5),
  one("T1", "Taboo", "taboo at her anus", 3, (l) => l.T === 1),
  one("R1", "Real reaction", "real feeling", 2, (l) => l.R === 1),
  one("R2", "Real reaction", "visibly aroused", 3, (l) => l.R === 2),
  one("R3", "Real reaction", "orgasm", 2, (l) => l.R === 3),
  one("O1", "Publicity", "at the window", 1, (l) => l.O === 1),
  one("O2", "Publicity", "secluded", 1, (l) => l.O === 2),
  one("O3", "Publicity", "could be seen", 2, (l) => l.O === 3),
  one("O4", "Publicity", "people in view", 1, (l) => l.O === 4),
  one("O5", "Publicity", "seen on purpose", 1, (l) => l.O === 5),
  ...ATTITUDES.map((name, i) => one(`H${i + 1}`, "Attitude", name, 1, (l) => l.H === i + 1)),
];

export type CoreCount = { port: Port; v: number; high: boolean; n: number; mLow: number; mHigh: number };
export type Coverage = { core: CoreCount[]; targets: (CoverageTarget & { have: number })[]; photos: number; withLevels: number };

/** Counts the placed photos' levels against the targets — a photo counts in every target it meets */
export function coverage(placed: Levels[]): Coverage {
  const core: CoreCount[] = [];
  for (const port of ["VP", "VA"] as const) for (const v of CORE_LEVELS) for (const high of [false, true]) {
    const hit = placed.filter(coreCell(port, v, high));
    core.push({ port, v, high, n: hit.length, mLow: hit.filter(mLow).length, mHigh: hit.filter((l) => !mLow(l)).length });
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
