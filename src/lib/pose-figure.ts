import { z } from "zod";

// Pose figures (2026-12-05, ADR-0043 amendment): a Composer value's joints, traced on a
// photo, rendered as a standard pictogram — head circle, filled capsule limbs, a torso
// of fixed thickness. Proportions come from the figure's own torso length, never from
// the photo, so every figure has the same build whatever the model or the picture size.
// A front limb is cut free from what lies under it by a gap; back limbs are lighter.
// Stored as data (tag_definition.poseFigure) and drawn as SVG, so a style change
// re-draws every figure.

export const JOINTS = [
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
  "lToe",
  "rToe",
] as const;
export type JointName = (typeof JOINTS)[number];
/** Toes may be left out — the foot is then not drawn */
export const OPTIONAL_JOINTS: readonly JointName[] = ["lToe", "rToe"];

/** The person's own left / right, as in the photo's subject */
export type Front = "left" | "right" | "none";
export type Pt = [number, number];

const pt = z.tuple([z.number().min(-0.5).max(1.5), z.number().min(-0.5).max(1.5)]);
const front = z.enum(["left", "right", "none"]);
/** A prop drawn by hand (2026-12-05): a Block (axis-aligned rectangle from two corners — seat, bed, step) or a
 *  Line (two ends — floor, wall, slope). Same 0–1 photo coordinates as the joints. */
const prop = z.object({ kind: z.enum(["block", "line"]), a: pt, b: pt });
export type Prop = z.infer<typeof prop>;

export const poseFigureSchema = z.object({
  v: z.literal(1),
  /** The photo's width / height — joints are 0–1 of each side */
  aspect: z.number().positive().max(10),
  joints: z.object({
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
    lToe: pt.optional(),
    rToe: pt.optional(),
  }),
  front: z.object({ arms: front, legs: front }),
  props: z.array(prop).max(8).optional(),
  /** The photo it was traced on */
  mediaItemId: z.string().optional(),
});
export type PoseFigure = z.infer<typeof poseFigureSchema>;

/** A stored value → a figure, or null when it is not one */
export function parsePoseFigure(value: unknown): PoseFigure | null {
  const r = poseFigureSchema.safeParse(value);
  return r.success ? r.data : null;
}

// ─── Geometry ────────────────────────────────────────────────────────────────

export type FigureShape =
  | { kind: "circle"; c: Pt; r: number }
  /** A stroked polyline (round caps and joins) — a capsule chain; `closed` = a filled hull */
  | { kind: "line"; points: Pt[]; width: number; closed?: boolean };
export type FigureLayer = { name: string; opacity: number; shapes: FigureShape[] };
export type FigureGeometry = {
  /** Drawn in this order; each layer is cut by the gap around every layer above it */
  layers: FigureLayer[];
  /** The gap a layer cuts into those below, in viewBox units */
  gap: number;
  size: number;
};

/** Build ratios, all × torso length (mid-shoulders to mid-hips) */
export const BUILD = {
  head: 0.3,
  /** Torso hull thickness (diameter around the shoulder–hip quad) */
  torso: 0.34,
  arm: 0.19,
  leg: 0.26,
  foot: 0.16,
  gap: 0.06,
  /** Head sits this far off the shoulders at least (it floats, as in Aicher's figures) */
  headClear: 0.12,
  back: 0.42,
  /** A Line prop's thickness; a Block's corner rounding */
  prop: 0.1,
  propCorner: 0.05,
  /** Props are cut at the figure's extent plus this share of its larger side, on every side */
  propMargin: 0.2,
  propOpacity: 0.22,
} as const;

const VIEW = 100;
const PAD = 8;

const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Convex hull (monotone chain) — the torso quad stays convex when the shoulders and hips cross */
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

/** Which side is in front: the given one, the other behind; "none" = both in front, none behind */
function sides(f: Front): { front: ("l" | "r")[]; back: ("l" | "r")[] } {
  if (f === "left") return { front: ["l"], back: ["r"] };
  if (f === "right") return { front: ["r"], back: ["l"] };
  return { front: ["l", "r"], back: [] };
}

/** The figure in a 100 × 100 box: proportions from the torso, fitted inside the safe zone */
export function poseFigureGeometry(fig: PoseFigure): FigureGeometry {
  const J = {} as Record<JointName, Pt | undefined>;
  for (const k of JOINTS) {
    const p = fig.joints[k];
    J[k] = p ? [p[0] * fig.aspect, p[1]] : undefined;
  }
  const j = (k: JointName) => J[k] as Pt;
  const shoulders = mid(j("lShoulder"), j("rShoulder"));
  const hips = mid(j("lHip"), j("rHip"));
  const all = JOINTS.flatMap((k) => (J[k] ? [J[k] as Pt] : []));
  const spanX = Math.max(...all.map((p) => p[0])) - Math.min(...all.map((p) => p[0]));
  const spanY = Math.max(...all.map((p) => p[1])) - Math.min(...all.map((p) => p[1]));
  // A torso squashed to nothing (seen from above, a bad trace) falls back to a third of the figure
  const T = Math.max(dist(shoulders, hips), Math.max(spanX, spanY) / 4, 1e-6);

  // The head floats: pushed out along neck direction when it would touch the shoulders
  let head = j("head");
  const headR = BUILD.head * T;
  const need = headR + (BUILD.torso / 2) * T + BUILD.headClear * T;
  const d = dist(head, shoulders);
  if (d < need) {
    const dir: Pt = d > 1e-9 ? [(head[0] - shoulders[0]) / d, (head[1] - shoulders[1]) / d] : (() => {
      const up: Pt = [shoulders[0] - hips[0], shoulders[1] - hips[1]];
      const n = Math.hypot(up[0], up[1]) || 1;
      return [up[0] / n, up[1] / n] as Pt;
    })();
    head = [shoulders[0] + dir[0] * need, shoulders[1] + dir[1] * need];
  }

  const arm = (s: "l" | "r"): FigureShape => ({
    kind: "line",
    points: [j(`${s}Shoulder`), j(`${s}Elbow`), j(`${s}Wrist`)],
    width: BUILD.arm * T,
  });
  const leg = (s: "l" | "r"): FigureShape[] => {
    const shapes: FigureShape[] = [{ kind: "line", points: [j(`${s}Hip`), j(`${s}Knee`), j(`${s}Ankle`)], width: BUILD.leg * T }];
    const toe = J[`${s}Toe`];
    if (toe) shapes.push({ kind: "line", points: [j(`${s}Ankle`), toe], width: BUILD.foot * T });
    return shapes;
  };
  const torso: FigureShape = {
    kind: "line",
    points: convexHull([j("lShoulder"), j("rShoulder"), j("rHip"), j("lHip")]),
    width: BUILD.torso * T,
    closed: true,
  };

  const arms = sides(fig.front.arms);
  const legs = sides(fig.front.legs);
  const raw: FigureLayer[] = [
    { name: "back", opacity: BUILD.back, shapes: [...legs.back.flatMap(leg), ...arms.back.map(arm)] },
    { name: "body", opacity: 1, shapes: [torso, { kind: "circle" as const, c: head, r: headR }] },
    { name: "legs", opacity: 1, shapes: legs.front.flatMap(leg) },
    { name: "arms", opacity: 1, shapes: arms.front.map(arm) },
  ].filter((l) => l.shapes.length > 0);

  // Fit: the bounding box of every shape, its thickness included, into the safe zone
  let { minX, minY, maxX, maxY } = extentOf(raw.flatMap((l) => l.shapes));

  // Props: cut at the figure's extent plus a margin, so a long floor never shrinks the figure
  const m = BUILD.propMargin * Math.max(maxX - minX, maxY - minY);
  const box = { x0: minX - m, y0: minY - m, x1: maxX + m, y1: maxY + m };
  const propShapes: FigureShape[] = [];
  for (const pr of fig.props ?? []) {
    const a: Pt = [pr.a[0] * fig.aspect, pr.a[1]];
    const b: Pt = [pr.b[0] * fig.aspect, pr.b[1]];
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
    ({ minX, minY, maxX, maxY } = extentOf(raw.flatMap((l) => l.shapes)));
  }
  const scale = (VIEW - 2 * PAD) / Math.max(maxX - minX, maxY - minY, 1e-9);
  const ox = (VIEW - (maxX - minX) * scale) / 2;
  const oy = (VIEW - (maxY - minY) * scale) / 2;
  const tp = (p: Pt): Pt => [round(ox + (p[0] - minX) * scale), round(oy + (p[1] - minY) * scale)];
  const layers = raw.map((l) => ({
    ...l,
    shapes: l.shapes.map((s): FigureShape =>
      s.kind === "circle" ? { kind: "circle", c: tp(s.c), r: round(s.r * scale) } : { ...s, points: s.points.map(tp), width: round(s.width * scale) },
    ),
  }));
  return { layers, gap: round(BUILD.gap * T * scale), size: VIEW };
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

// ─── Detection and the template ──────────────────────────────────────────────

/** MediaPipe Pose landmark indices (33 points) for our joints */
const MP: Record<Exclude<JointName, "head">, number> = {
  lShoulder: 11,
  rShoulder: 12,
  lElbow: 13,
  rElbow: 14,
  lWrist: 15,
  rWrist: 16,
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

/** Which side is nearer the camera (smaller z), or none when it is too close to call */
function nearer(lms: Landmark[], left: number[], right: number[]): Front {
  const avg = (ix: number[]) => ix.reduce((s, i) => s + lms[i].z, 0) / ix.length;
  const diff = avg(left) - avg(right);
  if (Math.abs(diff) < 0.08) return "none";
  return diff < 0 ? "left" : "right";
}

/** A MediaPipe pose → a figure; the head from the ears (the nose when they are hidden) */
export function figureFromLandmarks(lms: Landmark[], aspect: number, mediaItemId?: string): PoseFigure {
  const p = (i: number): Pt => [lms[i].x, lms[i].y];
  const ears = (lms[7]?.visibility ?? 1) > 0.5 && (lms[8]?.visibility ?? 1) > 0.5;
  const joints = { head: ears ? mid(p(7), p(8)) : p(0) } as PoseFigure["joints"];
  for (const [k, i] of Object.entries(MP) as [Exclude<JointName, "head">, number][]) {
    const visible = (lms[i]?.visibility ?? 1) > 0.3;
    if (OPTIONAL_JOINTS.includes(k) && !visible) continue;
    joints[k] = p(i);
  }
  return {
    v: 1,
    aspect,
    joints: clampJoints(joints),
    front: { arms: nearer(lms, [13, 15], [14, 16]), legs: nearer(lms, [25, 27], [26, 28]) },
    ...(mediaItemId ? { mediaItemId } : {}),
  };
}

/** A standing figure, facing the camera, centred — when no person is found */
export function templateFigure(aspect: number, mediaItemId?: string): PoseFigure {
  // Designed in a space 1 high; x is converted to the photo's 0–1 by its aspect
  const h = 0.8;
  const top = 0.1;
  const cx = 0.5 * aspect;
  const at = (dx: number, y: number): Pt => [(cx + dx * h) / aspect, top + y * h];
  return {
    v: 1,
    aspect,
    joints: {
      head: at(0, 0.06),
      lShoulder: at(0.1, 0.2),
      rShoulder: at(-0.1, 0.2),
      lElbow: at(0.13, 0.36),
      rElbow: at(-0.13, 0.36),
      lWrist: at(0.14, 0.5),
      rWrist: at(-0.14, 0.5),
      lHip: at(0.07, 0.52),
      rHip: at(-0.07, 0.52),
      lKnee: at(0.08, 0.75),
      rKnee: at(-0.08, 0.75),
      lAnkle: at(0.08, 0.97),
      rAnkle: at(-0.08, 0.97),
    },
    front: { arms: "none", legs: "none" },
    ...(mediaItemId ? { mediaItemId } : {}),
  };
}

function clampJoints(j: PoseFigure["joints"]): PoseFigure["joints"] {
  const c = (n: number) => Math.min(1.5, Math.max(-0.5, n));
  return Object.fromEntries(Object.entries(j).map(([k, v]) => [k, v ? [c(v[0]), c(v[1])] : v])) as PoseFigure["joints"];
}
