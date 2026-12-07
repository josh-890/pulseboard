// Objects and their load index (ADR-0036 amendment 2026-12-07). Pure — the value, the card and the editor share it.
// An object carries two axes: physical (BI from diameter per opening, form and texture) and mental (weird). The BI
// becomes points through a class table; weird adds its own points. Every number lives in the scale (a Setting), so
// the catalogue editor can calibrate it.
import type { Opening } from "@/lib/intensity-spheres";

export const OBJECT_KINDS = ["TOY", "EVERYDAY", "ABSURD", "BODY"] as const;
export type ObjectKind = (typeof OBJECT_KINDS)[number];
export const OBJECT_KIND_LABEL: Record<ObjectKind, string> = { TOY: "Toy", EVERYDAY: "Everyday", ABSURD: "Absurd", BODY: "Body" };

export type IntensityObjectLike = { diameterCm: number; form: number; texture: number; weird: number };

export type ObjectScale = {
  /** Per opening the upper bounds (cm, inclusive) of D 1…9; above the last is D 10 */
  dTables: Record<Opening, number[]>;
  formWeight: number;
  textureWeight: number;
  /** BI classes, rising: up to (inclusive) → label, points */
  classes: { upTo: number; label: string; points: number }[];
  /** Weird 0–3 → points */
  weirdPoints: number[];
  formGrades: string[];
  textureGrades: string[];
  weirdGrades: string[];
};

export const OBJECT_SCALE_KEY = "intensity-object-scale";

export const DEFAULT_OBJECT_SCALE: ObjectScale = {
  dTables: {
    PUSSY: [2.5, 3.2, 3.8, 4.4, 5.0, 5.5, 6.0, 6.6, 7.2],
    ANUS: [2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0],
    MOUTH: [2.0, 2.5, 3.0, 3.4, 3.8, 4.2, 4.6, 5.0, 5.4],
  },
  formWeight: 0.2,
  textureWeight: 0.1,
  classes: [
    { upTo: 2.5, label: "Very low", points: 0 },
    { upTo: 4.0, label: "Low", points: 0 },
    { upTo: 5.5, label: "Medium", points: 0.5 },
    { upTo: 7.0, label: "High", points: 1 },
    { upTo: 8.5, label: "Very high", points: 1.5 },
    { upTo: 10, label: "Extreme", points: 2 },
  ],
  weirdPoints: [0, 0.5, 1, 1.5],
  formGrades: ["Smooth / cylindrical", "Realistic (glans, veins)", "Bulbs / moderate knots", "Fantasy, marked knots", "Extreme / abrupt changes"],
  textureGrades: ["Smooth", "Fine veins / light nubs", "Clear ribs / nubs", "Aggressive ribs / knots", "Extreme (spikes, sharp edges)"],
  weirdGrades: ["normal", "strange", "absurd", "ridiculing"],
};

const isNums = (x: unknown, n?: number): x is number[] => Array.isArray(x) && (n == null || x.length === n) && x.every((v) => typeof v === "number" && Number.isFinite(v));
const isStrs = (x: unknown, n: number): x is string[] => Array.isArray(x) && x.length === n && x.every((v) => typeof v === "string");

/** The stored scale, each part falling back to the default when missing or malformed */
export function parseObjectScale(raw: string | null | undefined): ObjectScale {
  let p: Partial<ObjectScale> = {};
  try { p = raw ? (JSON.parse(raw) as Partial<ObjectScale>) : {}; } catch { p = {}; }
  const d = DEFAULT_OBJECT_SCALE;
  const t = (p.dTables ?? {}) as Partial<Record<Opening, unknown>>;
  const classes = Array.isArray(p.classes) && p.classes.length && p.classes.every((c) => c && typeof c.upTo === "number" && typeof c.label === "string" && typeof c.points === "number") ? p.classes : d.classes;
  return {
    dTables: { PUSSY: isNums(t.PUSSY, 9) ? t.PUSSY : d.dTables.PUSSY, ANUS: isNums(t.ANUS, 9) ? t.ANUS : d.dTables.ANUS, MOUTH: isNums(t.MOUTH, 9) ? t.MOUTH : d.dTables.MOUTH },
    formWeight: typeof p.formWeight === "number" ? p.formWeight : d.formWeight,
    textureWeight: typeof p.textureWeight === "number" ? p.textureWeight : d.textureWeight,
    classes,
    weirdPoints: isNums(p.weirdPoints, 4) ? p.weirdPoints : d.weirdPoints,
    formGrades: isStrs(p.formGrades, 5) ? p.formGrades : d.formGrades,
    textureGrades: isStrs(p.textureGrades, 5) ? p.textureGrades : d.textureGrades,
    weirdGrades: isStrs(p.weirdGrades, 4) ? p.weirdGrades : d.weirdGrades,
  };
}

/** A form/texture grade 1–5 on the 1–10 scale of the index: 1/3/5/7/9 */
export const gradeValue = (g: number) => 2 * Math.min(5, Math.max(1, Math.round(g))) - 1;

/** D 1–10: the diameter against the opening's table */
export function diameterGrade(cm: number, opening: Opening, scale: ObjectScale = DEFAULT_OBJECT_SCALE): number {
  const t = scale.dTables[opening];
  for (let i = 0; i < t.length; i++) if (cm <= t[i]! + 1e-9) return i + 1;
  return 10;
}

const tenth = (v: number) => Math.round(v * 10) / 10;

/** BI = D + wF·(F−1) + wT·(T−1), at most 10 */
export function loadIndex(o: IntensityObjectLike, opening: Opening, scale: ObjectScale = DEFAULT_OBJECT_SCALE): { d: number; bi: number } {
  const d = diameterGrade(o.diameterCm, opening, scale);
  const bi = Math.min(10, d + scale.formWeight * (gradeValue(o.form) - 1) + scale.textureWeight * (gradeValue(o.texture) - 1));
  return { d, bi: tenth(bi) };
}

export function loadClass(bi: number, scale: ObjectScale = DEFAULT_OBJECT_SCALE): number {
  const i = scale.classes.findIndex((c) => bi <= c.upTo + 1e-9);
  return i >= 0 ? i : scale.classes.length - 1;
}

export type ObjectLoad = { d: number; bi: number; cls: number; label: string; classPoints: number; weirdPoints: number; points: number };

/** What an object in an opening adds: its BI class and its weird */
export function objectLoad(o: IntensityObjectLike, opening: Opening, scale: ObjectScale = DEFAULT_OBJECT_SCALE): ObjectLoad {
  const { d, bi } = loadIndex(o, opening, scale);
  const cls = loadClass(bi, scale);
  const c = scale.classes[cls]!;
  const weirdPoints = scale.weirdPoints[Math.min(3, Math.max(0, o.weird))] ?? 0;
  return { d, bi, cls, label: c.label, classPoints: c.points, weirdPoints, points: tenth(c.points + weirdPoints) };
}

/** Weird alone — an object on the body, where nothing enters */
export function weirdLoad(o: IntensityObjectLike, scale: ObjectScale = DEFAULT_OBJECT_SCALE): number {
  return scale.weirdPoints[Math.min(3, Math.max(0, o.weird))] ?? 0;
}

const REGION_OPENING: Record<string, Opening> = { pussy: "PUSSY", anus: "ANUS", mouth: "MOUTH" };
/** The openings named by the chosen Region options (other regions — nipples — name none) */
export function openingsOfRegion(optionNames: string[]): Opening[] {
  return [...new Set(optionNames.flatMap((n) => (REGION_OPENING[n.toLowerCase()] ? [REGION_OPENING[n.toLowerCase()]!] : [])))];
}

/** The load of an object by the act's region: the highest of the openings named; none named and no region chosen →
 * the pussy; only regions without an opening → weird alone */
export function objectLoadForRegion(o: IntensityObjectLike, regionNames: string[], scale: ObjectScale = DEFAULT_OBJECT_SCALE): { opening: Opening | null; load: ObjectLoad | null; points: number } {
  const openings = openingsOfRegion(regionNames);
  if (!openings.length && regionNames.length) return { opening: null, load: null, points: weirdLoad(o, scale) };
  const list = openings.length ? openings : (["PUSSY"] as Opening[]);
  let best: { opening: Opening; load: ObjectLoad } | null = null;
  for (const op of list) { const l = objectLoad(o, op, scale); if (!best || l.points > best.load.points) best = { opening: op, load: l }; }
  return { opening: best!.opening, load: best!.load, points: best!.load.points };
}

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
const OPENING_LABEL: Record<Opening, string> = { PUSSY: "pussy", ANUS: "anus", MOUTH: "mouth" };
/** "Ø 5.8 · BI 9.5 anus · Extreme +2 · weird +0.5" */
export function describeLoad(o: IntensityObjectLike, opening: Opening | null, load: ObjectLoad | null, scale: ObjectScale = DEFAULT_OBJECT_SCALE): string {
  const w = weirdLoad(o, scale);
  const base = load && opening ? `Ø ${fmt(o.diameterCm)} · BI ${fmt(load.bi)} ${OPENING_LABEL[opening]} · ${load.label} +${fmt(load.classPoints)}` : `Ø ${fmt(o.diameterCm)}`;
  return w ? `${base} · weird +${fmt(w)}` : base;
}
