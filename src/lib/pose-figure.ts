import { z } from "zod";

// Pose figures (2026-12-05, ADR-0043 amendments): a pose traced on a photo, drawn as a
// standard pictogram — head circle, filled capsule limbs, a torso of fixed thickness.
// Proportions come from the head (it hardly foreshortens), never from the photo, so every
// figure has the same build whatever the model, the picture size or a torso turned into
// depth. Depth per segment on four levels around the torso: in front cuts a gap into what
// lies under it, behind is lighter. Details (hands, feet, pussy, anus) are switched on one
// by one. Stored as data (pose_sketch.figure) and drawn as SVG.

// ─── The data ────────────────────────────────────────────────────────────────

export const BODY_JOINTS = [
  "head",
  "lShoulder",
  "rShoulder",
  "lElbow",
  "rElbow",
  "lWrist",
  "rWrist",
  "lHip",
  "rHip",
  "lKnee",
  "rKnee",
  "lAnkle",
  "rAnkle",
] as const;
/** Points that belong to a detail — placed when the detail is switched on */
export const DETAIL_JOINTS = ["lHand", "rHand", "lToe", "rToe", "pussy", "anus"] as const;
export const JOINTS = [...BODY_JOINTS, "spine", ...DETAIL_JOINTS] as const;
export type JointName = (typeof JOINTS)[number];

export const DETAILS = ["hands", "feet", "pussy", "anus"] as const;
export type Detail = (typeof DETAILS)[number];
/** Which points a detail shows */
export const DETAIL_POINTS: Record<Detail, JointName[]> = { hands: ["lHand", "rHand"], feet: ["lToe", "rToe"], pussy: ["pussy"], anus: ["anus"] };

/** Depth relative to the torso: ++ in front of everything, + in front, − behind, −− far behind */
export const LEVELS = [2, 1, -1, -2] as const;
export type Level = (typeof LEVELS)[number];

export const LIMB_SEGMENTS = { arm: ["UpperArm", "Forearm", "Hand"], leg: ["Thigh", "Shin", "Foot"] } as const;
export type Side = "l" | "r";
export type Segment = "head" | `${Side}${(typeof LIMB_SEGMENTS)["arm"][number] | (typeof LIMB_SEGMENTS)["leg"][number]}`;
export const SEGMENTS: Segment[] = [
  "head",
  ...(["l", "r"] as const).flatMap((s) => [...LIMB_SEGMENTS.arm, ...LIMB_SEGMENTS.leg].map((g) => `${s}${g}` as Segment)),
];

export type Pt = [number, number];

const pt = z.tuple([z.number().min(-0.5).max(1.5), z.number().min(-0.5).max(1.5)]);
const level = z.union([z.literal(2), z.literal(1), z.literal(-1), z.literal(-2)]);
/** A prop drawn by hand: a Block (axis-aligned rectangle from two corners — seat, bed, step) or a Line (floor, wall, slope) */
const prop = z.object({ kind: z.enum(["block", "line"]), a: pt, b: pt });
export type Prop = z.infer<typeof prop>;

const body = {
  head: pt,
  lShoulder: pt,
  rShoulder: pt,
  lElbow: pt,
  rElbow: pt,
  lWrist: pt,
  rWrist: pt,
  lHip: pt,
  rHip: pt,
  lKnee: pt,
  rKnee: pt,
  lAnkle: pt,
  rAnkle: pt,
};

export const poseFigureSchema = z.object({
  v: z.literal(2),
  /** The photo's width / height — points are 0–1 of each side */
  aspect: z.number().positive().max(10),
  joints: z.object({
    ...body,
    /** Mid-back: the torso bends through it (straight when it lies between shoulders and hips) */
    spine: pt,
    lHand: pt.optional(),
    rHand: pt.optional(),
    lToe: pt.optional(),
    rToe: pt.optional(),
    pussy: pt.optional(),
    anus: pt.optional(),
  }),
  /** The head's radius in photo heights — the scale, when `scaleManual`; otherwise the scale comes from the limbs */
  headR: z.number().positive().max(1),
  /** The scale set by hand (the head ring) instead of from the limb lengths — for poses where every limb is foreshortened */
  scaleManual: z.boolean().optional(),
  /** Every segment drawn at its standard length, only its direction traced (the ISO "unit system") — no foreshortening */
  normLengths: z.boolean().optional(),
  details: z.object({ hands: z.boolean(), feet: z.boolean(), pussy: z.boolean(), anus: z.boolean() }),
  depth: z.record(z.string(), level),
  /** Arms / legs kept mirrored while tracing */
  sym: z.object({ arms: z.boolean(), legs: z.boolean() }).optional(),
  /** The symmetry line, set by hand (two points); absent = the body's own axis */
  axis: z.object({ a: pt, b: pt }).optional(),
  /** Segments not drawn — guesswork behind the body (their joints still place what hangs from them) */
  hidden: z.array(z.string()).max(13).optional(),
  props: z.array(prop).max(8).optional(),
});
export type PoseFigure = z.infer<typeof poseFigureSchema>;

/** The first version (arm / leg in front, scale from the torso) — read and upgraded */
const front = z.enum(["left", "right", "none"]);
const poseFigureV1 = z.object({
  v: z.literal(1),
  aspect: z.number().positive().max(10),
  joints: z.object({ ...body, lToe: pt.optional(), rToe: pt.optional() }),
  front: z.object({ arms: front, legs: front }),
  props: z.array(prop).max(8).optional(),
});
type PoseFigureV1 = z.infer<typeof poseFigureV1>;

/** Build ratios, all × the torso length of the standard build (head radius ÷ BUILD.head) */
export const BUILD = {
  head: 0.3,
  /** Torso hull thickness (diameter around the shoulder–spine–hip quads) */
  torso: 0.34,
  arm: 0.19,
  hand: 0.13,
  leg: 0.26,
  foot: 0.16,
  gap: 0.06,
  /** An upright head floats this far off the shoulders at least (Aicher) */
  headClear: 0.12,
  /** A Line prop's thickness; a Block's corner rounding */
  prop: 0.1,
  propCorner: 0.05,
  /** Props are cut at the figure's extent plus this share of its larger side, on every side */
  propMargin: 0.2,
  propOpacity: 0.22,
  pussyLength: 0.22,
  pussyWidth: 0.05,
  anus: 0.045,
} as const;

export const LEVEL_OPACITY: Record<Level, number> = { 2: 1, 1: 1, [-1]: 0.42, [-2]: 0.25 };

const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const clampPt = (p: Pt): Pt => [Math.min(1.5, Math.max(-0.5, p[0])), Math.min(1.5, Math.max(-0.5, p[1]))];

/** A level for every segment: what the figure says, else in front */
export function levelOf(fig: PoseFigure, seg: Segment): Level {
  const l = fig.depth[seg];
  return l === 2 || l === 1 || l === -1 || l === -2 ? l : 1;
}

/** Whether a segment is left out of the drawing */
export function isHidden(fig: PoseFigure, seg: Segment): boolean {
  return fig.hidden?.includes(seg) ?? false;
}

/** A segment's limb: "lArm", "rLeg" …, or "head" */
export function limbOf(seg: Segment): "head" | `${Side}${"Arm" | "Leg"}` {
  if (seg === "head") return "head";
  const side = seg[0] as Side;
  return (LIMB_SEGMENTS.arm as readonly string[]).includes(seg.slice(1)) ? `${side}Arm` : `${side}Leg`;
}

/** The segments of a limb */
export function segmentsOf(limb: `${Side}${"Arm" | "Leg"}`): Segment[] {
  const side = limb[0] as Side;
  return (limb.endsWith("Arm") ? LIMB_SEGMENTS.arm : LIMB_SEGMENTS.leg).map((g) => `${side}${g}` as Segment);
}

/**
 * Standard lengths of the segments, × the torso (mid-shoulders → mid-hips), after the
 * usual anthropometric tables (Drillis & Contini): every sketch gets the same build.
 */
export const STANDARD_LENGTH = { torso: 1, thigh: 0.85, shin: 0.85, upperArm: 0.64, forearm: 0.5, shoulders: 0.69 } as const;

/**
 * The figure's torso length from its limbs: each visible segment tells how big the body
 * is (its length ÷ its standard length). Foreshortening only ever shortens a segment, so
 * the largest estimates are the truest — the second largest is taken, so one stray point
 * cannot blow the figure up.
 */
export function torsoFromLimbs(fig: PoseFigure): number {
  const real = (p: Pt): Pt => [p[0] * fig.aspect, p[1]];
  const j = fig.joints;
  const hidden = new Set(fig.hidden ?? []);
  const est: number[] = [];
  const add = (len: number, std: number) => len > 1e-6 && est.push(len / std);
  const sh = mid(real(j.lShoulder), real(j.rShoulder));
  const hp = mid(real(j.lHip), real(j.rHip));
  add(dist(sh, real(j.spine)) + dist(real(j.spine), hp), STANDARD_LENGTH.torso);
  add(dist(real(j.lShoulder), real(j.rShoulder)), STANDARD_LENGTH.shoulders);
  for (const s of ["l", "r"] as const) {
    if (!hidden.has(`${s}Thigh`)) add(dist(real(j[`${s}Hip`]), real(j[`${s}Knee`])), STANDARD_LENGTH.thigh);
    if (!hidden.has(`${s}Shin`)) add(dist(real(j[`${s}Knee`]), real(j[`${s}Ankle`])), STANDARD_LENGTH.shin);
    if (!hidden.has(`${s}UpperArm`)) add(dist(real(j[`${s}Shoulder`]), real(j[`${s}Elbow`])), STANDARD_LENGTH.upperArm);
    if (!hidden.has(`${s}Forearm`)) add(dist(real(j[`${s}Elbow`]), real(j[`${s}Wrist`])), STANDARD_LENGTH.forearm);
  }
  est.sort((a, b) => b - a);
  return est[1] ?? est[0] ?? 0.25;
}

/** Standard lengths of the end segments and the widths' caps, × the torso */
const STANDARD_END = { hand: 0.25, foot: 0.3, shouldersHalf: 0.345, hipsHalf: 0.225 } as const;

/**
 * Norm lengths (the ISO "unit system"): every segment at its standard length, only its
 * direction taken from the trace — a foreshortened arm, thigh or torso is drawn at full
 * length. A segment traced to almost nothing (pointing straight at the camera) has no
 * direction to keep and stays as traced. Widths (shoulders, hips) keep their traced share,
 * capped at the standard: a profile stays narrow. Head, pussy and anus keep their offsets
 * from shoulders / hips; props are shifted (never bent) with the joints nearest to them.
 */
export function normalizeFigure(fig: PoseFigure): PoseFigure {
  const real = (p: Pt): Pt => [p[0] * fig.aspect, p[1]];
  const back = (p: Pt): Pt => clampPt([p[0] / fig.aspect, p[1]]);
  const T = torsoFromLimbs(fig);
  const R = {} as Record<string, Pt | undefined>;
  for (const k of JOINTS) R[k] = fig.joints[k] ? real(fig.joints[k] as Pt) : undefined;
  const r = (k: JointName) => R[k] as Pt;
  const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
  const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
  const len = (v: Pt) => Math.hypot(v[0], v[1]);
  const scaled = (v: Pt, l: number): Pt => [(v[0] / len(v)) * l, (v[1] / len(v)) * l];
  /** A segment at its standard length — unless it was traced to almost nothing */
  const seg = (v: Pt, std: number): Pt => (len(v) < 0.1 * std * T ? v : scaled(v, std * T));
  const capped = (v: Pt, max: number): Pt => (len(v) > max * T ? scaled(v, max * T) : v);

  const out = { ...R } as Record<string, Pt | undefined>;
  const S = mid(r("lShoulder"), r("rShoulder"));
  const H = mid(r("lHip"), r("rHip"));
  let v1 = sub(r("spine"), S);
  let v2 = sub(H, r("spine"));
  let spine = r("spine");
  let H2 = H;
  if (len(v1) + len(v2) >= 0.15 * T) {
    // A half traced to nothing takes the other half's direction
    const whole = sub(H, S);
    const fallback: Pt = len(whole) > 1e-9 ? whole : [0, 1];
    if (len(v1) < 0.05 * T) v1 = len(v2) >= 0.05 * T ? v2 : fallback;
    if (len(v2) < 0.05 * T) v2 = v1;
    spine = add(S, scaled(v1, 0.5 * T));
    H2 = add(spine, scaled(v2, 0.5 * T));
  }
  out.spine = spine;
  const hs = capped([(r("lShoulder")[0] - r("rShoulder")[0]) / 2, (r("lShoulder")[1] - r("rShoulder")[1]) / 2], STANDARD_END.shouldersHalf);
  out.lShoulder = add(S, hs);
  out.rShoulder = sub(S, hs);
  const hh = capped([(r("lHip")[0] - r("rHip")[0]) / 2, (r("lHip")[1] - r("rHip")[1]) / 2], STANDARD_END.hipsHalf);
  out.lHip = add(H2, hh);
  out.rHip = sub(H2, hh);
  const chain = (names: JointName[], stds: number[]) => {
    for (let i = 1; i < names.length; i++) {
      const a = names[i - 1], b = names[i];
      if (!R[a] || !R[b] || !out[a]) continue;
      out[b] = add(out[a] as Pt, seg(sub(R[b] as Pt, R[a] as Pt), stds[i - 1]));
    }
  };
  for (const sd of ["l", "r"] as const) {
    chain([`${sd}Shoulder`, `${sd}Elbow`, `${sd}Wrist`, `${sd}Hand`], [STANDARD_LENGTH.upperArm, STANDARD_LENGTH.forearm, STANDARD_END.hand]);
    chain([`${sd}Hip`, `${sd}Knee`, `${sd}Ankle`, `${sd}Toe`], [STANDARD_LENGTH.thigh, STANDARD_LENGTH.shin, STANDARD_END.foot]);
  }
  for (const k of ["pussy", "anus"] as const) if (R[k]) out[k] = add(H2, sub(R[k] as Pt, H));

  // Props are moved, never bent: by the mean shift of the joints nearest to their two ends
  const moved = JOINTS.filter((k) => R[k] && out[k]);
  const shiftAt = (p: Pt): Pt => {
    const rp = real(p);
    let best: JointName | null = null;
    let bd = Infinity;
    for (const k of moved) {
      const dd = dist(rp, R[k] as Pt);
      if (dd < bd) {
        bd = dd;
        best = k;
      }
    }
    return best ? sub(out[best] as Pt, R[best] as Pt) : [0, 0];
  };
  const shiftProp = (pr: Prop): Prop => {
    const sa = shiftAt(pr.a), sb = shiftAt(pr.b);
    const d: Pt = [(sa[0] + sb[0]) / 2, (sa[1] + sb[1]) / 2];
    return { ...pr, a: back(add(real(pr.a), d)), b: back(add(real(pr.b), d)) };
  };
  const joints = Object.fromEntries(Object.entries(out).flatMap(([k, v]) => (v ? [[k, back(v)]] : []))) as PoseFigure["joints"];
  return { ...fig, joints, ...(fig.props ? { props: fig.props.map(shiftProp) } : {}) };
}

/** The head radius the figure is drawn with: from the limbs, or the ring when the scale is set by hand */
export function effectiveHeadR(fig: PoseFigure): number {
  return Math.max(fig.scaleManual ? fig.headR : BUILD.head * torsoFromLimbs(fig), 1e-4);
}

/** Version 1 → 2: the head size the torso gave, sides in front → levels, toes → feet on */
function upgrade(f: PoseFigureV1): PoseFigure {
  const real = (p: Pt): Pt => [p[0] * f.aspect, p[1]];
  const j = f.joints;
  const sh = mid(real(j.lShoulder), real(j.rShoulder));
  const hp = mid(real(j.lHip), real(j.rHip));
  const all = Object.values(j).flatMap((p) => (p ? [real(p)] : []));
  const span = Math.max(Math.max(...all.map((p) => p[0])) - Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1])) - Math.min(...all.map((p) => p[1])));
  const T = Math.max(dist(sh, hp), span / 4, 1e-6);
  const depth: Record<string, Level> = { head: 1 };
  const put = (limb: "Arm" | "Leg", f1: "left" | "right" | "none") => {
    for (const s of ["l", "r"] as const) {
      const lv: Level = f1 === "none" || (f1 === "left") === (s === "l") ? 1 : -1;
      for (const seg of segmentsOf(`${s}${limb}`)) depth[seg] = lv;
    }
  };
  put("Arm", f.front.arms);
  put("Leg", f.front.legs);
  const spineReal = mid(sh, hp);
  return {
    v: 2,
    aspect: f.aspect,
    joints: { ...j, spine: [spineReal[0] / f.aspect, spineReal[1]] },
    headR: Math.min(1, BUILD.head * T),
    details: { hands: false, feet: !!(j.lToe || j.rToe), pussy: false, anus: false },
    depth,
    ...(f.props ? { props: f.props } : {}),
  };
}

/** A stored value → a figure (version 1 upgraded), or null when it is not one */
export function parsePoseFigure(value: unknown): PoseFigure | null {
  const v2 = poseFigureSchema.safeParse(value);
  if (v2.success) return v2.data;
  const v1 = poseFigureV1.safeParse(value);
  return v1.success ? upgrade(v1.data) : null;
}

// ─── Geometry ────────────────────────────────────────────────────────────────

export type FigureShape =
  | { kind: "circle"; c: Pt; r: number }
  /** A stroked polyline (round caps and joins) — a capsule chain; `closed` = a filled hull */
  | { kind: "line"; points: Pt[]; width: number; closed?: boolean };
/** A shape of an emphasised part (drawn in the accent colour) */
export type EmShape = FigureShape & { em?: boolean };
export type FigureLayer = { name: string; opacity: number; shapes: EmShape[] };
export type FigureGeometry = {
  /** Drawn in this order; each layer is cut by the gap around every layer above it */
  layers: FigureLayer[];
  /** Pussy / anus: cut out of the figure where they lie on it … */
  cutMarks: FigureShape[];
  /** … drawn filled where they do not */
  fillMarks: FigureShape[];
  /** The gap a layer cuts into those below, in viewBox units */
  gap: number;
  size: number;
};

const VIEW = 100;
const PAD = 8;

/** Convex hull (monotone chain) — the torso quads stay convex when shoulders and hips cross */
export function convexHull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: Pt[] = [];
  for (const q of [...p].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** Within one level: the head lowest, then the legs, then the arms (arms over legs) */
const GROUP_ORDER = ["head", "legs", "arms"] as const;

/**
 * The figure in a 100 × 100 box: proportions from the head, fitted inside the safe zone.
 * `emphasis` names the parts (head, torso, lArm …) a tile stresses — their shapes are marked.
 */
export function poseFigureGeometry(traced: PoseFigure, emphasis: readonly string[] = []): FigureGeometry {
  const fig = traced.normLengths ? normalizeFigure(traced) : traced;
  const real = (p: Pt): Pt => [p[0] * fig.aspect, p[1]];
  const J = {} as Record<JointName, Pt | undefined>;
  for (const k of JOINTS) {
    const p = fig.joints[k];
    J[k] = p ? real(p) : undefined;
  }
  const j = (k: JointName) => J[k] as Pt;
  const headR = effectiveHeadR(fig);
  const T = headR / BUILD.head;
  const shoulders = mid(j("lShoulder"), j("rShoulder"));
  const hips = mid(j("lHip"), j("rHip"));

  // An upright head floats clear of the shoulders; one over the chest (leaning to the camera) stays where it is
  let head = j("head");
  const need = headR + (BUILD.torso / 2) * T + BUILD.headClear * T;
  const d = dist(head, shoulders);
  if (d >= headR && d < need) head = [shoulders[0] + ((head[0] - shoulders[0]) / d) * need, shoulders[1] + ((head[1] - shoulders[1]) / d) * need];

  // The torso: shoulders → spine → hips, two hulls of fixed thickness (one when the spine lies on the line)
  const half: Pt = [
    (j("lShoulder")[0] - j("rShoulder")[0] + j("lHip")[0] - j("rHip")[0]) / 4,
    (j("lShoulder")[1] - j("rShoulder")[1] + j("lHip")[1] - j("rHip")[1]) / 4,
  ];
  const sp = j("spine");
  const spL: Pt = [sp[0] + half[0], sp[1] + half[1]];
  const spR: Pt = [sp[0] - half[0], sp[1] - half[1]];
  const torso: FigureShape[] = [
    { kind: "line", points: convexHull([j("lShoulder"), j("rShoulder"), spR, spL]), width: BUILD.torso * T, closed: true },
    { kind: "line", points: convexHull([spL, spR, j("rHip"), j("lHip")]), width: BUILD.torso * T, closed: true },
  ];

  const seg = (a: JointName, b: JointName, w: number): FigureShape | null =>
    J[a] && J[b] ? { kind: "line", points: [J[a] as Pt, J[b] as Pt], width: w * T } : null;
  const shapeOf: Record<Segment, FigureShape | null> = { head: { kind: "circle", c: head, r: headR } } as Record<Segment, FigureShape | null>;
  for (const s of ["l", "r"] as const) {
    shapeOf[`${s}UpperArm`] = seg(`${s}Shoulder`, `${s}Elbow`, BUILD.arm);
    shapeOf[`${s}Forearm`] = seg(`${s}Elbow`, `${s}Wrist`, BUILD.arm);
    shapeOf[`${s}Hand`] = fig.details.hands ? seg(`${s}Wrist`, `${s}Hand`, BUILD.hand) : null;
    shapeOf[`${s}Thigh`] = seg(`${s}Hip`, `${s}Knee`, BUILD.leg);
    shapeOf[`${s}Shin`] = seg(`${s}Knee`, `${s}Ankle`, BUILD.leg);
    shapeOf[`${s}Foot`] = fig.details.feet ? seg(`${s}Ankle`, `${s}Toe`, BUILD.foot) : null;
  }
  for (const s of fig.hidden ?? []) if (s in shapeOf) shapeOf[s as Segment] = null;

  const raw: FigureLayer[] = [];
  for (const lv of [-2, -1, 0, 1, 2] as const) {
    if (lv === 0) {
      raw.push({ name: "torso", opacity: 1, shapes: emphasis.includes("torso") ? torso.map((t) => ({ ...t, em: true })) : torso });
      continue;
    }
    for (const group of GROUP_ORDER) {
      const shapes = SEGMENTS.filter((s) => {
        const g = limbOf(s);
        return (group === "head" ? g === "head" : group === "arms" ? g.endsWith("Arm") : g.endsWith("Leg")) && levelOf(fig, s) === lv;
      }).flatMap((s): EmShape[] => (shapeOf[s] ? [emphasis.includes(limbOf(s)) ? { ...(shapeOf[s] as FigureShape), em: true } : (shapeOf[s] as FigureShape)] : []));
      if (shapes.length) raw.push({ name: `${lv > 0 ? "front" : "back"}${Math.abs(lv)}-${group}`, opacity: LEVEL_OPACITY[lv], shapes });
    }
  }

  // Pussy (a short line along the body's axis) and anus (a dot)
  const marks: FigureShape[] = [];
  const axisLen = dist(shoulders, hips);
  const axis: Pt = axisLen > 1e-6 ? [(hips[0] - shoulders[0]) / axisLen, (hips[1] - shoulders[1]) / axisLen] : [0, 1];
  if (fig.details.pussy && J.pussy) {
    const c = J.pussy;
    const h = (BUILD.pussyLength * T) / 2;
    marks.push({ kind: "line", points: [[c[0] - axis[0] * h, c[1] - axis[1] * h], [c[0] + axis[0] * h, c[1] + axis[1] * h]], width: BUILD.pussyWidth * T });
  }
  if (fig.details.anus && J.anus) marks.push({ kind: "circle", c: J.anus, r: BUILD.anus * T });
  const bodyShapes = raw.flatMap((l) => l.shapes);
  const onBody = (m: FigureShape) => insideAny(m.kind === "circle" ? m.c : mid(m.points[0], m.points[1]), bodyShapes);
  const cutRaw = marks.filter(onBody);
  const fillRaw = marks.filter((m) => !onBody(m));

  // Fit: the bounding box of every shape, its thickness included, into the safe zone
  let { minX, minY, maxX, maxY } = extentOf([...bodyShapes, ...fillRaw]);

  // Props: cut at the figure's extent plus a margin, so a long floor never shrinks the figure
  const m = BUILD.propMargin * Math.max(maxX - minX, maxY - minY);
  const box = { x0: minX - m, y0: minY - m, x1: maxX + m, y1: maxY + m };
  const propShapes: FigureShape[] = [];
  for (const pr of fig.props ?? []) {
    const a = real(pr.a);
    const b = real(pr.b);
    if (pr.kind === "line") {
      const c = clipSegment(a, b, box);
      if (c) propShapes.push({ kind: "line", points: c, width: BUILD.prop * T });
    } else {
      const x0 = Math.max(Math.min(a[0], b[0]), box.x0), x1 = Math.min(Math.max(a[0], b[0]), box.x1);
      const y0 = Math.max(Math.min(a[1], b[1]), box.y0), y1 = Math.min(Math.max(a[1], b[1]), box.y1);
      if (x1 > x0 && y1 > y0) propShapes.push({ kind: "line", points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], width: BUILD.propCorner * T, closed: true });
    }
  }
  if (propShapes.length > 0) {
    raw.unshift({ name: "props", opacity: BUILD.propOpacity, shapes: propShapes });
    ({ minX, minY, maxX, maxY } = extentOf([...raw.flatMap((l) => l.shapes), ...fillRaw]));
  }

  const scale = (VIEW - 2 * PAD) / Math.max(maxX - minX, maxY - minY, 1e-9);
  const ox = (VIEW - (maxX - minX) * scale) / 2;
  const oy = (VIEW - (maxY - minY) * scale) / 2;
  const tp = (p: Pt): Pt => [round(ox + (p[0] - minX) * scale), round(oy + (p[1] - minY) * scale)];
  const tf = <S extends EmShape>(s: S): S =>
    s.kind === "circle" ? { ...s, c: tp(s.c), r: round(s.r * scale) } : { ...s, points: s.points.map(tp), width: round(s.width * scale) };
  return {
    layers: raw.map((l) => ({ ...l, shapes: l.shapes.map(tf) })),
    cutMarks: cutRaw.map(tf),
    fillMarks: fillRaw.map(tf),
    gap: round(BUILD.gap * T * scale),
    size: VIEW,
  };
}

const round = (n: number) => Math.round(n * 100) / 100;

function extentOf(shapes: FigureShape[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of shapes) {
    const r = s.kind === "circle" ? s.r : s.width / 2;
    for (const p of s.kind === "circle" ? [s.c] : s.points) {
      minX = Math.min(minX, p[0] - r);
      minY = Math.min(minY, p[1] - r);
      maxX = Math.max(maxX, p[0] + r);
      maxY = Math.max(maxY, p[1] + r);
    }
  }
  return { minX, minY, maxX, maxY };
}

/** Distance from a point to a segment */
function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function insidePolygon(p: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, k = poly.length - 1; i < poly.length; k = i++) {
    const [xi, yi] = poly[i], [xk, yk] = poly[k];
    if (yi > p[1] !== yk > p[1] && p[0] < ((xk - xi) * (p[1] - yi)) / (yk - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Whether a point lies on any of the figure's shapes (their thickness included) */
export function insideAny(p: Pt, shapes: FigureShape[]): boolean {
  return shapes.some((s) => {
    if (s.kind === "circle") return dist(p, s.c) <= s.r;
    const r = s.width / 2;
    if (s.closed && s.points.length >= 3 && insidePolygon(p, s.points)) return true;
    const pts = s.closed ? [...s.points, s.points[0]] : s.points;
    for (let i = 1; i < pts.length; i++) if (distToSegment(p, pts[i - 1], pts[i]) <= r) return true;
    return pts.length === 1 && dist(p, pts[0]) <= r;
  });
}

/** Liang–Barsky: the part of a segment inside a box, or null */
export function clipSegment(a: Pt, b: Pt, box: { x0: number; y0: number; x1: number; y1: number }): [Pt, Pt] | null {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  let t0 = 0, t1 = 1;
  const edges: [number, number][] = [
    [-dx, a[0] - box.x0],
    [dx, box.x1 - a[0]],
    [-dy, a[1] - box.y0],
    [dy, box.y1 - a[1]],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return null;
    } else {
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
      if (t0 > t1) return null;
    }
  }
  return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
}

// ─── Editing: details, symmetry ──────────────────────────────────────────────

/** Where a detail's points start when it is switched on and has none yet */
export function defaultDetailPoints(fig: PoseFigure, detail: Detail): Partial<Record<JointName, Pt>> {
  const real = (p: Pt): Pt => [p[0] * fig.aspect, p[1]];
  const back = (p: Pt): Pt => clampPt([p[0] / fig.aspect, p[1]]);
  const j = fig.joints;
  const T = effectiveHeadR(fig) / BUILD.head;
  const ext = (a: Pt, b: Pt, len: number): Pt => {
    const ra = real(a), rb = real(b);
    const d = dist(ra, rb) || 1;
    return back([rb[0] + ((rb[0] - ra[0]) / d) * len * T, rb[1] + ((rb[1] - ra[1]) / d) * len * T]);
  };
  const hips = mid(real(j.lHip), real(j.rHip));
  const knees = mid(real(j.lKnee), real(j.rKnee));
  const down = (t: number): Pt => back([hips[0] + (knees[0] - hips[0]) * t, hips[1] + (knees[1] - hips[1]) * t]);
  switch (detail) {
    case "hands":
      return { lHand: ext(j.lElbow, j.lWrist, 0.28), rHand: ext(j.rElbow, j.rWrist, 0.28) };
    case "feet": {
      const toe = (a: Pt, k: Pt): Pt => {
        const ra = real(a), rk = real(k);
        return back([ra[0] + (ra[0] - rk[0]) * 0.15 + 0.25 * T, ra[1] + 0.08 * T]);
      };
      return { lToe: toe(j.lAnkle, j.lKnee), rToe: toe(j.rAnkle, j.rKnee) };
    }
    case "pussy":
      return { pussy: down(0.12) };
    case "anus":
      return { anus: down(0.2) };
  }
}

/** Switch a detail; its points are placed the first time */
export function toggleDetail(fig: PoseFigure, detail: Detail): PoseFigure {
  const on = !fig.details[detail];
  const joints = { ...fig.joints };
  if (on) for (const [k, p] of Object.entries(defaultDetailPoints(fig, detail)) as [JointName, Pt][]) if (!joints[k]) (joints as Record<string, Pt>)[k] = p;
  return { ...fig, joints, details: { ...fig.details, [detail]: on } };
}

/** The joints a limb group mirrors, with the joint they hang from */
const MIRRORED: Record<"arms" | "legs", { anchor: "Shoulder" | "Hip"; parts: string[] }> = {
  arms: { anchor: "Shoulder", parts: ["Elbow", "Wrist", "Hand"] },
  legs: { anchor: "Hip", parts: ["Knee", "Ankle", "Toe"] },
};

/** The limb group a joint belongs to (for symmetry), or null */
export function symGroupOf(k: JointName): { group: "arms" | "legs"; side: Side } | null {
  if (k === "head" || k === "spine" || k === "pussy" || k === "anus") return null;
  const side = k[0] as Side;
  const rest = k.slice(1);
  if (["Shoulder", "Elbow", "Wrist", "Hand"].includes(rest)) return { group: "arms", side };
  if (["Hip", "Knee", "Ankle", "Toe"].includes(rest)) return { group: "legs", side };
  return null;
}

/** The symmetry line in real units: a point on it and its direction — the hand-set line, else the body's axis */
export function axisOf(fig: PoseFigure): { o: Pt; u: Pt } {
  const real = (p: Pt): Pt => [p[0] * fig.aspect, p[1]];
  const [a, b] = fig.axis
    ? [real(fig.axis.a), real(fig.axis.b)]
    : [mid(real(fig.joints.lShoulder), real(fig.joints.rShoulder)), mid(real(fig.joints.lHip), real(fig.joints.rHip))];
  const len = dist(a, b);
  return { o: a, u: len > 1e-6 ? [(b[0] - a[0]) / len, (b[1] - a[1]) / len] : [0, 1] };
}

/** The body's own axis as a hand-set line: through mid-shoulders and mid-hips (or upright with `vertical`) */
export function bodyAxisLine(fig: PoseFigure, vertical = false): { a: Pt; b: Pt } {
  const sh = mid(fig.joints.lShoulder, fig.joints.rShoulder);
  const hp = mid(fig.joints.lHip, fig.joints.rHip);
  if (vertical) {
    const cx = (sh[0] + hp[0]) / 2;
    const half = Math.max(Math.abs(hp[1] - sh[1]) / 2, 0.15);
    const cy = (sh[1] + hp[1]) / 2;
    return { a: clampPt([cx, cy - half]), b: clampPt([cx, cy + half]) };
  }
  return { a: sh, b: hp };
}

/**
 * Mirror one side's limbs onto the other: each joint keeps its offset from the limb's
 * own anchor (shoulder, hip), reflected across the body's axis — so a mirrored arm
 * always hangs from its own shoulder, even on a leaning body. Depth goes with it.
 */
export function mirrorLimbs(fig: PoseFigure, group: "arms" | "legs", leader: Side): PoseFigure {
  const follower: Side = leader === "l" ? "r" : "l";
  const real = (p: Pt): Pt => [p[0] * fig.aspect, p[1]];
  const back = (p: Pt): Pt => clampPt([p[0] / fig.aspect, p[1]]);
  const j = fig.joints as Record<string, Pt | undefined>;
  const { u } = axisOf(fig);
  const reflect = (v: Pt): Pt => {
    const dot = v[0] * u[0] + v[1] * u[1];
    return [2 * dot * u[0] - v[0], 2 * dot * u[1] - v[1]];
  };
  const { anchor, parts } = MIRRORED[group];
  const aL = real(j[`${leader}${anchor}`] as Pt);
  const aF = real(j[`${follower}${anchor}`] as Pt);
  const joints = { ...j };
  for (const part of parts) {
    const p = j[`${leader}${part}`];
    if (!p) {
      delete joints[`${follower}${part}`];
      continue;
    }
    const r = reflect([real(p)[0] - aL[0], real(p)[1] - aL[1]]);
    joints[`${follower}${part}`] = back([aF[0] + r[0], aF[1] + r[1]]);
  }
  const depth = { ...fig.depth };
  const hidden = new Set(fig.hidden ?? []);
  for (const seg of segmentsOf(`${leader}${group === "arms" ? "Arm" : "Leg"}`)) {
    const other = `${follower}${seg.slice(1)}`;
    depth[other] = levelOf(fig, seg);
    if (hidden.has(seg)) hidden.add(other);
    else hidden.delete(other);
  }
  return { ...fig, joints: joints as PoseFigure["joints"], depth, hidden: [...hidden] };
}

/**
 * A symmetric torso (with either symmetry switch on): the follower's shoulder and hip are
 * the leader's reflected across the symmetry line (hand-set, else mid-shoulders → mid-hips); the head,
 * mid-back, pussy and anus are laid onto the axis (free along it).
 */
export function symmetrizeTorso(fig: PoseFigure, leader: Side): PoseFigure {
  const follower: Side = leader === "l" ? "r" : "l";
  const real = (p: Pt): Pt => [p[0] * fig.aspect, p[1]];
  const back = (p: Pt): Pt => clampPt([p[0] / fig.aspect, p[1]]);
  const j = fig.joints;
  const { o, u } = axisOf(fig);
  /** The foot of a point on the axis line */
  const onAxis = (p: Pt): Pt => {
    const t = (p[0] - o[0]) * u[0] + (p[1] - o[1]) * u[1];
    return [o[0] + t * u[0], o[1] + t * u[1]];
  };
  const reflect = (p: Pt): Pt => {
    const f = onAxis(p);
    return [2 * f[0] - p[0], 2 * f[1] - p[1]];
  };
  const joints = { ...j } as Record<string, Pt | undefined>;
  joints[`${follower}Shoulder`] = back(reflect(real(j[`${leader}Shoulder`])));
  joints[`${follower}Hip`] = back(reflect(real(j[`${leader}Hip`])));
  for (const k of ["head", "spine", "pussy", "anus"] as const) {
    const p = j[k];
    if (p) joints[k] = back(onAxis(real(p)));
  }
  return { ...fig, joints: joints as PoseFigure["joints"] };
}

// ─── Detection and the template ──────────────────────────────────────────────

/** MediaPipe Pose landmark indices (33 points) */
const MP: Partial<Record<JointName, number>> = {
  lShoulder: 11,
  rShoulder: 12,
  lElbow: 13,
  rElbow: 14,
  lWrist: 15,
  rWrist: 16,
  lHand: 19,
  rHand: 20,
  lHip: 23,
  rHip: 24,
  lKnee: 25,
  rKnee: 26,
  lAnkle: 27,
  rAnkle: 28,
  lToe: 31,
  rToe: 32,
};

export type Landmark = { x: number; y: number; z: number; visibility?: number };

/** Depth of a segment from MediaPipe's z (smaller = nearer), relative to the torso */
function levelFromZ(dz: number): Level {
  if (dz <= -0.25) return 2;
  if (dz <= 0.08) return 1;
  if (dz <= 0.3) return -1;
  return -2;
}

/** A MediaPipe pose → a figure: joints, head size from the ears, depth per segment from z; details off */
export function figureFromLandmarks(lms: Landmark[], aspect: number): PoseFigure {
  const p = (i: number): Pt => clampPt([lms[i].x, lms[i].y]);
  const real = (q: Pt): Pt => [q[0] * aspect, q[1]];
  const ears = (lms[7]?.visibility ?? 1) > 0.5 && (lms[8]?.visibility ?? 1) > 0.5;
  const joints = { head: ears ? mid(p(7), p(8)) : p(0) } as Record<string, Pt>;
  for (const [k, i] of Object.entries(MP) as [JointName, number][]) joints[k] = p(i);
  const sh = mid(real(joints.lShoulder), real(joints.rShoulder));
  const hp = mid(real(joints.lHip), real(joints.rHip));
  const sp = mid(sh, hp);
  joints.spine = [sp[0] / aspect, sp[1]];
  // The head: half the ear distance and a bit (the skull is wider than the ears sit); else from the neck
  const earR = dist(real(p(7)), real(p(8))) * 0.62;
  const neckR = dist(real(joints.head), sh) * 0.45;
  const headR = Math.min(1, Math.max(ears && earR > 0.005 ? earR : neckR, 0.005));
  const torsoZ = [11, 12, 23, 24].reduce((s, i) => s + lms[i].z, 0) / 4;
  const z = (ix: number[]) => ix.reduce((s, i) => s + lms[i].z, 0) / ix.length - torsoZ;
  const depth: Record<string, Level> = { head: levelFromZ(z([0])) };
  for (const [s, o] of [["l", 0], ["r", 1]] as const) {
    depth[`${s}UpperArm`] = levelFromZ(z([11 + o, 13 + o]));
    depth[`${s}Forearm`] = levelFromZ(z([13 + o, 15 + o]));
    depth[`${s}Hand`] = levelFromZ(z([15 + o, 19 + o]));
    depth[`${s}Thigh`] = levelFromZ(z([23 + o, 25 + o]));
    depth[`${s}Shin`] = levelFromZ(z([25 + o, 27 + o]));
    depth[`${s}Foot`] = levelFromZ(z([27 + o, 31 + o]));
  }
  return {
    v: 2,
    aspect,
    joints: joints as PoseFigure["joints"],
    headR,
    details: { hands: false, feet: false, pussy: false, anus: false },
    depth,
    normLengths: true,
  };
}

/** Starting poses for constructing instead of tracing — the readable views (front, side) */
export const POSE_TEMPLATES = [
  "standing-front",
  "standing-side",
  "sitting-front",
  "sitting-side",
  "kneeling-front",
  "kneeling-side",
  "squatting-front",
  "squatting-side",
  "crouching-front",
  "crouching-side",
  "lying-front",
  "lying-side",
  "all-fours-front",
  "all-fours-side",
  "upside-down-front",
  "upside-down-side",
] as const;
export type PoseTemplate = (typeof POSE_TEMPLATES)[number];

type TemplateSpec = { joints: Record<string, [number, number]>; depth?: Record<string, Level>; props?: { kind: "block" | "line"; a: [number, number]; b: [number, number] }[] };

/** Designed in a space 1 high, x as offsets from the centre; side views face right, her left side to the camera */
const SIDE_BACK: Record<string, Level> = { rUpperArm: -1, rForearm: -1, rHand: -1, rThigh: -1, rShin: -1, rFoot: -1 };
const TEMPLATES: Record<PoseTemplate, TemplateSpec> = {
  "standing-front": {
    joints: {
      head: [0, 0.06], lShoulder: [0.1, 0.2], rShoulder: [-0.1, 0.2], lElbow: [0.13, 0.36], rElbow: [-0.13, 0.36], lWrist: [0.14, 0.5], rWrist: [-0.14, 0.5],
      spine: [0, 0.36], lHip: [0.07, 0.52], rHip: [-0.07, 0.52], lKnee: [0.08, 0.75], rKnee: [-0.08, 0.75], lAnkle: [0.08, 0.97], rAnkle: [-0.08, 0.97],
    },
  },
  "standing-side": {
    joints: {
      head: [0.03, 0.06], lShoulder: [0.01, 0.2], rShoulder: [-0.01, 0.2], lElbow: [0.02, 0.36], rElbow: [0, 0.36], lWrist: [0.04, 0.5], rWrist: [0.02, 0.5],
      spine: [0, 0.36], lHip: [0.01, 0.52], rHip: [-0.01, 0.52], lKnee: [0.02, 0.75], rKnee: [0, 0.75], lAnkle: [0.01, 0.97], rAnkle: [-0.01, 0.97],
    },
    depth: SIDE_BACK,
  },
  "sitting-side": {
    joints: {
      head: [0.03, 0.17], lShoulder: [0.01, 0.31], rShoulder: [-0.01, 0.31], lElbow: [0.04, 0.47], rElbow: [0.02, 0.47], lWrist: [0.15, 0.56], rWrist: [0.13, 0.56],
      spine: [0, 0.47], lHip: [0.01, 0.63], rHip: [-0.01, 0.63], lKnee: [0.24, 0.63], rKnee: [0.22, 0.63], lAnkle: [0.24, 0.9], rAnkle: [0.22, 0.9],
    },
    depth: SIDE_BACK,
    props: [{ kind: "block", a: [-0.1, 0.665], b: [0.12, 0.92] }, { kind: "line", a: [-0.4, 0.93], b: [0.5, 0.93] }],
  },
  "kneeling-side": {
    joints: {
      head: [0.03, 0.22], lShoulder: [0.01, 0.36], rShoulder: [-0.01, 0.36], lElbow: [0.02, 0.52], rElbow: [0, 0.52], lWrist: [0.04, 0.66], rWrist: [0.02, 0.66],
      spine: [0, 0.52], lHip: [0.01, 0.68], rHip: [-0.01, 0.68], lKnee: [0.03, 0.9], rKnee: [0.01, 0.9], lAnkle: [-0.2, 0.92], rAnkle: [-0.22, 0.92],
    },
    depth: SIDE_BACK,
    props: [{ kind: "line", a: [-0.45, 0.95], b: [0.4, 0.95] }],
  },
  // Front views of the bent postures: a segment pointing at the camera is traced short (below a tenth of its
  // standard length), so norm lengths keep it short — a thigh toward the viewer stays a stub
  "sitting-front": {
    joints: {
      head: [0, 0.17], lShoulder: [0.1, 0.31], rShoulder: [-0.1, 0.31], lElbow: [0.13, 0.47], rElbow: [-0.13, 0.47], lWrist: [0.14, 0.61], rWrist: [-0.14, 0.61],
      spine: [0, 0.47], lHip: [0.07, 0.63], rHip: [-0.07, 0.63], lKnee: [0.075, 0.645], rKnee: [-0.075, 0.645], lAnkle: [0.08, 0.91], rAnkle: [-0.08, 0.91],
    },
    depth: { lThigh: 2, rThigh: 2 },
    props: [{ kind: "block", a: [-0.16, 0.665], b: [0.16, 0.92] }, { kind: "line", a: [-0.45, 0.93], b: [0.45, 0.93] }],
  },
  "kneeling-front": {
    joints: {
      head: [0, 0.22], lShoulder: [0.1, 0.36], rShoulder: [-0.1, 0.36], lElbow: [0.13, 0.52], rElbow: [-0.13, 0.52], lWrist: [0.14, 0.66], rWrist: [-0.14, 0.66],
      spine: [0, 0.52], lHip: [0.07, 0.68], rHip: [-0.07, 0.68], lKnee: [0.08, 0.92], rKnee: [-0.08, 0.92], lAnkle: [0.085, 0.935], rAnkle: [-0.085, 0.935],
    },
    depth: { lShin: -1, rShin: -1, lFoot: -1, rFoot: -1 },
    props: [{ kind: "line", a: [-0.45, 0.96], b: [0.45, 0.96] }],
  },
  "squatting-front": {
    joints: {
      head: [0, 0.26], lShoulder: [0.1, 0.4], rShoulder: [-0.1, 0.4], lElbow: [0.1, 0.56], rElbow: [-0.1, 0.56], lWrist: [0.05, 0.7], rWrist: [-0.05, 0.7],
      spine: [0, 0.56], lHip: [0.07, 0.72], rHip: [-0.07, 0.72], lKnee: [0.3, 0.62], rKnee: [-0.3, 0.62], lAnkle: [0.2, 0.9], rAnkle: [-0.2, 0.9],
    },
    props: [{ kind: "line", a: [-0.5, 0.93], b: [0.5, 0.93] }],
  },
  "squatting-side": {
    joints: {
      head: [0.13, 0.3], lShoulder: [0.09, 0.43], rShoulder: [0.07, 0.44], lElbow: [0.17, 0.55], rElbow: [0.15, 0.56], lWrist: [0.27, 0.6], rWrist: [0.25, 0.61],
      spine: [0.02, 0.58], lHip: [-0.01, 0.74], rHip: [-0.03, 0.75], lKnee: [0.21, 0.6], rKnee: [0.19, 0.61], lAnkle: [0.13, 0.88], rAnkle: [0.11, 0.89],
    },
    depth: SIDE_BACK,
    props: [{ kind: "line", a: [-0.4, 0.91], b: [0.5, 0.91] }],
  },
  // Crouching: on the balls of the feet, knees forward, the torso low over them, hands near the floor
  "crouching-front": {
    joints: {
      head: [0, 0.3], lShoulder: [0.1, 0.44], rShoulder: [-0.1, 0.44], lElbow: [0.12, 0.6], rElbow: [-0.12, 0.6], lWrist: [0.1, 0.74], rWrist: [-0.1, 0.74],
      spine: [0, 0.6], lHip: [0.07, 0.76], rHip: [-0.07, 0.76], lKnee: [0.09, 0.66], rKnee: [-0.09, 0.66], lAnkle: [0.09, 0.93], rAnkle: [-0.09, 0.93],
    },
    depth: { lThigh: 2, rThigh: 2, lUpperArm: 2, rUpperArm: 2, lForearm: 2, rForearm: 2 },
    props: [{ kind: "line", a: [-0.45, 0.96], b: [0.45, 0.96] }],
  },
  "crouching-side": {
    joints: {
      head: [0.32, 0.46], lShoulder: [0.2, 0.52], rShoulder: [0.18, 0.53], lElbow: [0.24, 0.68], rElbow: [0.22, 0.69], lWrist: [0.27, 0.86], rWrist: [0.25, 0.87],
      spine: [0.08, 0.57], lHip: [-0.04, 0.68], rHip: [-0.06, 0.69], lKnee: [0.16, 0.62], rKnee: [0.14, 0.63], lAnkle: [0.03, 0.88], rAnkle: [0.01, 0.89],
    },
    depth: SIDE_BACK,
    props: [{ kind: "line", a: [-0.4, 0.91], b: [0.5, 0.91] }],
  },
  // Lying seen from above (on her back): the standing front figure laid down, head to the left
  "lying-front": {
    joints: {
      head: [-0.44, 0.6], lShoulder: [-0.3, 0.7], rShoulder: [-0.3, 0.5], lElbow: [-0.14, 0.73], rElbow: [-0.14, 0.47], lWrist: [0, 0.74], rWrist: [0, 0.46],
      spine: [-0.14, 0.6], lHip: [0.02, 0.67], rHip: [0.02, 0.53], lKnee: [0.25, 0.68], rKnee: [0.25, 0.52], lAnkle: [0.47, 0.68], rAnkle: [0.47, 0.52],
    },
  },
  // All fours from the front: arms straight down, the torso pointing away (short), thighs behind the arms
  "all-fours-front": {
    joints: {
      head: [0, 0.5], lShoulder: [0.1, 0.6], rShoulder: [-0.1, 0.6], lElbow: [0.11, 0.74], rElbow: [-0.11, 0.74], lWrist: [0.11, 0.88], rWrist: [-0.11, 0.88],
      spine: [0, 0.605], lHip: [0.07, 0.61], rHip: [-0.07, 0.61], lKnee: [0.08, 0.86], rKnee: [-0.08, 0.86], lAnkle: [0.085, 0.875], rAnkle: [-0.085, 0.875],
    },
    depth: { lThigh: -1, rThigh: -1, lShin: -2, rShin: -2, lFoot: -2, rFoot: -2 },
    props: [{ kind: "line", a: [-0.45, 0.91], b: [0.45, 0.91] }],
  },
  // Upside down: a handstand — hands on the floor, head between the arms, legs up
  "upside-down-front": {
    joints: {
      head: [0, 0.86], lShoulder: [0.1, 0.72], rShoulder: [-0.1, 0.72], lElbow: [0.13, 0.86], rElbow: [-0.13, 0.86], lWrist: [0.14, 1], rWrist: [-0.14, 1],
      spine: [0, 0.56], lHip: [0.07, 0.4], rHip: [-0.07, 0.4], lKnee: [0.08, 0.17], rKnee: [-0.08, 0.17], lAnkle: [0.08, -0.06], rAnkle: [-0.08, -0.06],
    },
    props: [{ kind: "line", a: [-0.4, 1.03], b: [0.4, 1.03] }],
  },
  "upside-down-side": {
    joints: {
      head: [0.04, 0.86], lShoulder: [0.01, 0.72], rShoulder: [-0.01, 0.72], lElbow: [0.04, 0.86], rElbow: [0.02, 0.86], lWrist: [0.06, 1], rWrist: [0.04, 1],
      spine: [0, 0.56], lHip: [0.01, 0.4], rHip: [-0.01, 0.4], lKnee: [0.02, 0.17], rKnee: [0, 0.17], lAnkle: [0.01, -0.06], rAnkle: [-0.01, -0.06],
    },
    depth: SIDE_BACK,
    props: [{ kind: "line", a: [-0.4, 1.03], b: [0.4, 1.03] }],
  },
  "lying-side": {
    joints: {
      head: [-0.4, 0.82], lShoulder: [-0.28, 0.84], rShoulder: [-0.28, 0.85], lElbow: [-0.13, 0.86], rElbow: [-0.13, 0.87], lWrist: [0.01, 0.86], rWrist: [0.01, 0.87],
      spine: [-0.12, 0.84], lHip: [0.04, 0.84], rHip: [0.04, 0.85], lKnee: [0.26, 0.84], rKnee: [0.26, 0.85], lAnkle: [0.47, 0.84], rAnkle: [0.47, 0.85],
    },
    depth: SIDE_BACK,
    props: [{ kind: "line", a: [-0.55, 0.91], b: [0.6, 0.91] }],
  },
  "all-fours-side": {
    joints: {
      head: [0.33, 0.44], lShoulder: [0.2, 0.52], rShoulder: [0.19, 0.53], lElbow: [0.21, 0.67], rElbow: [0.19, 0.67], lWrist: [0.21, 0.82], rWrist: [0.19, 0.82],
      spine: [0, 0.52], lHip: [-0.2, 0.52], rHip: [-0.21, 0.53], lKnee: [-0.19, 0.8], rKnee: [-0.21, 0.8], lAnkle: [-0.42, 0.82], rAnkle: [-0.44, 0.82],
    },
    depth: SIDE_BACK,
    props: [{ kind: "line", a: [-0.6, 0.85], b: [0.45, 0.85] }],
  },
};

/** A starting pose on a photo of this shape; norm lengths on, details off */
export function poseTemplate(name: PoseTemplate, aspect: number): PoseFigure {
  const h = 0.8;
  const top = 0.1;
  const cx = 0.5 * aspect;
  const at = ([dx, y]: [number, number]): Pt => clampPt([(cx + dx * h) / aspect, top + y * h]);
  const spec = TEMPLATES[name];
  const joints = Object.fromEntries(Object.entries(spec.joints).map(([k, v]) => [k, at(v)])) as PoseFigure["joints"];
  return {
    v: 2,
    aspect,
    joints,
    headR: BUILD.head * 0.32 * h,
    details: { hands: false, feet: false, pussy: false, anus: false },
    depth: { ...(spec.depth ?? {}) },
    normLengths: true,
    ...(spec.props ? { props: spec.props.map((pr) => ({ kind: pr.kind, a: at(pr.a), b: at(pr.b) })) } : {}),
  };
}

export type PoseView = "front" | "side";

/** The starting pose for a Base posture in a view (sitting · front → sitting-front), else standing in that view */
export function templateFor(baseName: string | null | undefined, view: PoseView): PoseTemplate {
  const name = `${(baseName ?? "").toLowerCase()}-${view}`;
  return (POSE_TEMPLATES as readonly string[]).includes(name) ? (name as PoseTemplate) : view === "front" ? "standing-front" : "standing-side";
}

/** A standing figure, facing the camera, centred — when no person is found */
export function templateFigure(aspect: number): PoseFigure {
  return poseTemplate("standing-front", aspect);
}
