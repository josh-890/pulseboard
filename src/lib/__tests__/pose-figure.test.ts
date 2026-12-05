import { describe, expect, it } from "vitest";
import {
  BUILD,
  clipSegment,
  convexHull,
  figureFromLandmarks,
  levelOf,
  bodyAxisLine,
  effectiveHeadR,
  torsoFromLimbs,
  mirrorLimbs,
  normalizeFigure,
  POSE_TEMPLATES,
  poseTemplate,
  symmetrizeTorso,
  parsePoseFigure,
  poseFigureGeometry,
  templateFigure,
  toggleDetail,
  type FigureShape,
  type Landmark,
  type PoseFigure,
  type Pt,
} from "@/lib/pose-figure";

type Line = Extract<FigureShape, { kind: "line" }>;
type Circle = Extract<FigureShape, { kind: "circle" }>;
const extent = (s: FigureShape) => {
  const r = s.kind === "circle" ? s.r : s.width / 2;
  const pts = s.kind === "circle" ? [s.c] : s.points;
  return pts.flatMap((p) => [p[0] - r, p[1] - r, p[0] + r, p[1] + r]);
};
const geo = (f: PoseFigure) => poseFigureGeometry(f);
const allShapes = (f: PoseFigure) => geo(f).layers.flatMap((l) => l.shapes);
const layer = (f: PoseFigure, name: string) => geo(f).layers.find((l) => l.name === name);
const names = (f: PoseFigure) => geo(f).layers.map((l) => l.name);

/** The first stored version — a figure saved before the evening of 2026-12-05 */
const v1 = {
  v: 1,
  aspect: 1,
  joints: (({ spine: _s, ...rest }) => rest)(templateFigure(1).joints),
  front: { arms: "left", legs: "none" },
  mediaItemId: "old",
};

describe("the stored figure", () => {
  it("accepts version 2, upgrades version 1, rejects anything else", () => {
    expect(parsePoseFigure(templateFigure(0.66))).not.toBeNull();
    expect(parsePoseFigure({ v: 3 })).toBeNull();
    expect(parsePoseFigure(null)).toBeNull();
    const up = parsePoseFigure(v1)!;
    expect(up.v).toBe(2);
    expect(levelOf(up, "lForearm")).toBe(1);
    expect(levelOf(up, "rUpperArm")).toBe(-1);
    expect(levelOf(up, "rShin")).toBe(1);
    expect(up.details).toEqual({ hands: false, feet: false, pussy: false, anus: false });
    expect((up as Record<string, unknown>).mediaItemId).toBeUndefined();
  });

  it("a version 1 figure keeps its build: the head the torso gave", () => {
    // The template's head is made by the same ratio — same build
    expect(parsePoseFigure(v1)!.headR).toBeCloseTo(templateFigure(1).headR, 3);
  });
});

describe("geometry", () => {
  it("fits every figure inside the safe zone", () => {
    for (const f of [templateFigure(0.66), templateFigure(1.5)]) {
      const ex = allShapes(f).flatMap(extent);
      expect(Math.min(...ex)).toBeGreaterThanOrEqual(8 - 0.05);
      expect(Math.max(...ex)).toBeLessThanOrEqual(92 + 0.05);
    }
  });

  it("the head sets the scale: a torso turned into depth stays short, the limbs keep their build", () => {
    const up = templateFigure(1);
    const deep: PoseFigure = structuredClone(up);
    // Kneeling, facing the camera, the torso toward it: hips almost under the shoulders
    const shY = up.joints.lShoulder[1];
    for (const k of ["lHip", "rHip"] as const) deep.joints[k] = [up.joints[k][0], shY + 0.04];
    deep.joints.spine = [0.5, shY + 0.02];
    const width = (f: PoseFigure) => (layer(f, "front1-arms")!.shapes[0] as Line).width;
    const head = (f: PoseFigure) => (layer(f, "front1-head")!.shapes[0] as Circle).r;
    expect(width(deep) / head(deep)).toBeCloseTo(width(up) / head(up), 2);
  });

  it("the spine bends the torso: two hulls through it", () => {
    const f = templateFigure(1);
    f.joints.spine = [f.joints.spine[0] - 0.1, f.joints.spine[1]];
    const torso = layer(f, "torso")!.shapes as Line[];
    expect(torso).toHaveLength(2);
    expect(torso.every((s) => s.closed)).toBe(true);
  });

  it("four levels: behind lighter and under the torso, ++ above +; arms over legs within a level", () => {
    const f = templateFigure(1);
    f.depth = { lUpperArm: 2, lForearm: 2, rThigh: -2, rShin: -1, rUpperArm: -1 };
    const n = names(f);
    expect(n.indexOf("back2-legs")).toBeLessThan(n.indexOf("back1-legs"));
    expect(n.indexOf("back1-arms")).toBeLessThan(n.indexOf("torso"));
    expect(n.indexOf("torso")).toBeLessThan(n.indexOf("front1-legs"));
    expect(n.indexOf("front1-legs")).toBeLessThan(n.indexOf("front1-arms"));
    expect(n.indexOf("front1-arms")).toBeLessThan(n.indexOf("front2-arms"));
    expect(layer(f, "back2-legs")!.opacity).toBeLessThan(layer(f, "back1-legs")!.opacity);
    expect(layer(f, "back1-legs")!.opacity).toBeLessThan(1);
  });

  it("an upright head floats clear of the shoulders; one over the chest stays", () => {
    const f = templateFigure(1);
    const sh: Pt = [(f.joints.lShoulder[0] + f.joints.rShoulder[0]) / 2, f.joints.lShoulder[1]];
    f.joints.head = [sh[0], sh[1] - f.headR * 1.2];
    const torso = layer(f, "torso")!.shapes as Line[];
    const head = layer(f, "front1-head")!.shapes[0] as Circle;
    const top = Math.min(...torso.flatMap((s) => s.points.map((p) => p[1]))) - torso[0].width / 2;
    expect(head.c[1] + head.r).toBeLessThan(top);
    const g = templateFigure(1);
    g.joints.head = [sh[0], sh[1] + g.headR * 0.3];
    const h2 = layer(g, "front1-head")!.shapes[0] as Circle;
    const t2 = layer(g, "torso")!.shapes as Line[];
    expect(h2.c[1]).toBeGreaterThan(Math.min(...t2.flatMap((s) => s.points.map((p) => p[1]))));
  });

  it("the torso hull stays convex when shoulders and hips cross", () => {
    expect(convexHull([[0, 0], [1, 1], [1, 0], [0, 1]])).toHaveLength(4);
  });
});

describe("the scale from the limbs", () => {
  it("the head ring counts only when the scale is set by hand", () => {
    const f = templateFigure(1);
    const big = { ...f, headR: f.headR * 2 };
    expect(geo(big)).toEqual(geo(f));
    expect(effectiveHeadR({ ...big, scaleManual: true })).toBeCloseTo(f.headR * 2, 9);
    expect(geo({ ...big, scaleManual: true })).not.toEqual(geo(f));
  });

  it("a torso turned into depth does not shrink the build: the limbs still tell the size", () => {
    const up = templateFigure(1);
    const deep: PoseFigure = structuredClone(up);
    const shY = up.joints.lShoulder[1];
    for (const k of ["lHip", "rHip"] as const) deep.joints[k] = [up.joints[k][0], shY + 0.04];
    deep.joints.spine = [0.5, shY + 0.02];
    // Knees stay where they were — the thighs now look longer, never shorter: the estimate holds or grows
    expect(torsoFromLimbs(deep)).toBeGreaterThanOrEqual(torsoFromLimbs(up) * 0.95);
  });

  it("one stray point does not blow the figure up (the second largest estimate)", () => {
    const f = templateFigure(1);
    const stray = structuredClone(f);
    stray.joints.lWrist = [0.98, 0.98];
    expect(torsoFromLimbs(stray)).toBeCloseTo(torsoFromLimbs(f), 1);
  });
});

describe("norm lengths", () => {
  const len = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  it("a foreshortened forearm is drawn at full length in its traced direction", () => {
    const f = templateFigure(1);
    const full = len(f.joints.lElbow, f.joints.lWrist);
    // Traced half as long (pointing a little toward the camera)
    f.joints.lWrist = [f.joints.lElbow[0] + (f.joints.lWrist[0] - f.joints.lElbow[0]) / 2, f.joints.lElbow[1] + (f.joints.lWrist[1] - f.joints.lElbow[1]) / 2];
    const n = normalizeFigure(f);
    const r = normalizeFigure(templateFigure(1));
    expect(len(n.joints.lElbow, n.joints.lWrist)).toBeCloseTo(len(r.joints.lElbow, r.joints.lWrist), 6);
    expect(len(r.joints.lElbow, r.joints.lWrist)).toBeGreaterThan(full * 0.5);
  });

  it("a segment traced to almost nothing keeps its traced length — there is no direction to keep", () => {
    const f = templateFigure(1);
    f.joints.lWrist = [f.joints.lElbow[0] + 0.001, f.joints.lElbow[1]];
    const n = normalizeFigure(f);
    expect(len(n.joints.lElbow, n.joints.lWrist)).toBeLessThan(0.01);
  });

  it("a profile stays narrow; a wide frontal pose is capped at the standard width", () => {
    const side = normalizeFigure(poseTemplate("standing-side", 1));
    expect(len(side.joints.lShoulder, side.joints.rShoulder)).toBeLessThan(0.03);
    const wide = templateFigure(1);
    wide.joints.lShoulder = [0.9, wide.joints.lShoulder[1]];
    wide.joints.rShoulder = [0.1, wide.joints.rShoulder[1]];
    const n = normalizeFigure(wide);
    expect(len(n.joints.lShoulder, n.joints.rShoulder)).toBeLessThan(0.8 * 0.6);
  });

  it("props are shifted with the joints near them, never bent — a floor stays level", () => {
    for (const t of ["all-fours-side", "kneeling-side", "sitting-side"] as const) {
      const n = normalizeFigure(poseTemplate(t, 1));
      for (const pr of n.props ?? []) if (pr.kind === "line") expect(pr.a[1]).toBeCloseTo(pr.b[1], 9);
    }
  });
});

describe("starting poses", () => {
  it("every starting pose is a valid figure inside the safe zone, norm lengths on", () => {
    for (const t of POSE_TEMPLATES) {
      const f = poseTemplate(t, 0.75);
      expect(parsePoseFigure(f)).not.toBeNull();
      expect(f.normLengths).toBe(true);
      const ex = allShapes(f).flatMap(extent);
      expect(Math.min(...ex)).toBeGreaterThanOrEqual(8 - 0.05);
      expect(Math.max(...ex)).toBeLessThanOrEqual(92 + 0.05);
    }
  });
});

describe("details", () => {
  it("all off at first; hands and feet appear when switched on, their points placed once", () => {
    const f = templateFigure(1);
    const armShapes = (x: PoseFigure) => layer(x, "front1-arms")!.shapes.length;
    expect(armShapes(f)).toBe(4);
    const on = toggleDetail(toggleDetail(f, "hands"), "feet");
    expect(on.joints.lHand).toBeTruthy();
    expect(armShapes(on)).toBe(6);
    expect(layer(on, "front1-legs")!.shapes).toHaveLength(6);
    const off = toggleDetail(on, "hands");
    expect(armShapes(off)).toBe(4);
    expect(off.joints.lHand).toEqual(on.joints.lHand);
  });

  it("pussy and anus are cut out where they lie on the body, filled where they do not", () => {
    const f = toggleDetail(toggleDetail(templateFigure(1), "pussy"), "anus");
    const g = geo(f);
    expect(g.cutMarks).toHaveLength(2);
    expect(g.fillMarks).toHaveLength(0);
    const wide = structuredClone(f);
    wide.joints.pussy = [0.5, 0.9];
    const w = geo(wide);
    expect(w.fillMarks).toHaveLength(1);
    expect(w.cutMarks).toHaveLength(1);
    const line = g.cutMarks.find((m) => m.kind === "line") as Line;
    const len = Math.hypot(line.points[1][0] - line.points[0][0], line.points[1][1] - line.points[0][1]);
    expect(len / line.width).toBeCloseTo(BUILD.pussyLength / BUILD.pussyWidth, 1);
  });
});

describe("symmetry", () => {
  it("mirrors a limb at its own anchor across the body's axis, with its depth", () => {
    const f = templateFigure(1);
    f.joints.lElbow = [f.joints.lElbow[0] + 0.1, f.joints.lElbow[1] - 0.1];
    f.depth = { lUpperArm: 2 };
    const m = mirrorLimbs(f, "arms", "l");
    const offL = [f.joints.lElbow[0] - f.joints.lShoulder[0], f.joints.lElbow[1] - f.joints.lShoulder[1]];
    const offR = [m.joints.rElbow[0] - m.joints.rShoulder[0], m.joints.rElbow[1] - m.joints.rShoulder[1]];
    expect(offR[0]).toBeCloseTo(-offL[0], 6);
    expect(offR[1]).toBeCloseTo(offL[1], 6);
    expect(levelOf(m, "rUpperArm")).toBe(2);
    expect(m.joints.rKnee).toEqual(f.joints.rKnee);
  });

  it("on a leaning body the mirrored limb keeps its length", () => {
    const f = templateFigure(1);
    for (const k of ["lHip", "rHip", "spine"] as const) f.joints[k] = [f.joints[k][0] + 0.1, f.joints[k][1]];
    const m = mirrorLimbs(f, "legs", "l");
    const offL = [f.joints.lKnee[0] - f.joints.lHip[0], f.joints.lKnee[1] - f.joints.lHip[1]];
    const offR = [m.joints.rKnee[0] - m.joints.rHip[0], m.joints.rKnee[1] - m.joints.rHip[1]];
    expect(Math.hypot(offR[0], offR[1])).toBeCloseTo(Math.hypot(offL[0], offL[1]), 6);
  });
});

describe("symmetric torso", () => {
  it("mirrors the follower's shoulder and hip; head, mid-back, pussy and anus land on the axis", () => {
    let f = toggleDetail(toggleDetail(templateFigure(1), "pussy"), "anus");
    f = structuredClone(f);
    f.joints.lShoulder = [f.joints.lShoulder[0] + 0.04, f.joints.lShoulder[1] - 0.02];
    f.joints.rHip = [f.joints.rHip[0] - 0.05, f.joints.rHip[1]];
    f.joints.pussy = [f.joints.pussy![0] + 0.03, f.joints.pussy![1]];
    f.joints.spine = [f.joints.spine[0] - 0.06, f.joints.spine[1]];
    const s = symmetrizeTorso(f, "l");
    const sh: Pt = [(s.joints.lShoulder[0] + s.joints.rShoulder[0]) / 2, (s.joints.lShoulder[1] + s.joints.rShoulder[1]) / 2];
    const hp: Pt = [(s.joints.lHip[0] + s.joints.rHip[0]) / 2, (s.joints.lHip[1] + s.joints.rHip[1]) / 2];
    // Every axis point lies on the line mid-shoulders → mid-hips (the template is upright: same x)
    const onLine = (p: Pt) => Math.abs((hp[0] - sh[0]) * (p[1] - sh[1]) - (hp[1] - sh[1]) * (p[0] - sh[0]));
    for (const k of ["head", "spine", "pussy", "anus"] as const) expect(onLine(s.joints[k]!)).toBeLessThan(1e-9);
    // Mirror images across the axis (which may lean): the joining line is perpendicular to it
    const ax: Pt = [hp[0] - sh[0], hp[1] - sh[1]];
    for (const [a, b] of [["lShoulder", "rShoulder"], ["lHip", "rHip"]] as const) {
      const d: Pt = [s.joints[a][0] - s.joints[b][0], s.joints[a][1] - s.joints[b][1]];
      expect(Math.abs(d[0] * ax[0] + d[1] * ax[1])).toBeLessThan(1e-9);
    }
    expect(s.joints.rHip[0]).not.toBeCloseTo(f.joints.rHip[0], 3);
  });
});

describe("hidden parts and the hand-set symmetry line", () => {
  it("a hidden segment is not drawn; what hangs from it still is", () => {
    const f = templateFigure(1);
    f.hidden = ["rThigh"];
    expect(layer(f, "front1-legs")!.shapes).toHaveLength(3);
    // The shin still starts at the (hidden thigh's) knee
    const m = mirrorLimbs(f, "legs", "r");
    expect(m.hidden).toContain("lThigh");
    const back = mirrorLimbs(m, "legs", "r");
    expect(back.hidden).toEqual(expect.arrayContaining(["rThigh", "lThigh"]));
  });

  it("a vertical line makes a leaning torso upright: shoulders and hips level", () => {
    const f = templateFigure(1);
    // A tilted photo: the left shoulder and hip higher
    f.joints.lShoulder = [f.joints.lShoulder[0], f.joints.lShoulder[1] - 0.05];
    f.joints.lHip = [f.joints.lHip[0], f.joints.lHip[1] - 0.05];
    const up = symmetrizeTorso({ ...f, axis: bodyAxisLine(f, true) }, "l");
    expect(up.joints.rShoulder[1]).toBeCloseTo(up.joints.lShoulder[1], 9);
    expect(up.joints.rHip[1]).toBeCloseTo(up.joints.lHip[1], 9);
    // and the mid-back lies on that vertical
    const cx = (up.axis!.a[0] + up.axis!.b[0]) / 2;
    expect(up.joints.spine[0]).toBeCloseTo(cx, 9);
  });
});

describe("props", () => {
  it("clips a segment to a box, or drops it when outside", () => {
    expect(clipSegment([-1, 0.5], [2, 0.5], { x0: 0, y0: 0, x1: 1, y1: 1 })).toEqual([[0, 0.5], [1, 0.5]]);
    expect(clipSegment([2, 2], [3, 3], { x0: 0, y0: 0, x1: 1, y1: 1 })).toBeNull();
  });

  it("a floor across the whole photo draws like one just past the figure", () => {
    const base = templateFigure(1);
    const footY = base.joints.lAnkle[1] + 0.02;
    const wide = { ...base, props: [{ kind: "line" as const, a: [0, footY] as Pt, b: [1, footY] as Pt }] };
    const wider = { ...base, props: [{ kind: "line" as const, a: [-0.5, footY] as Pt, b: [1.5, footY] as Pt }] };
    expect(geo(wider)).toEqual(geo(wide));
  });

  it("props lie lowest and light; one out of reach is left out; at most 8", () => {
    const f = templateFigure(1);
    const hipY = f.joints.lHip[1];
    f.props = [{ kind: "block", a: [0.4, hipY], b: [0.6, hipY + 0.1] }];
    expect(geo(f).layers[0].name).toBe("props");
    expect(geo(f).layers[0].opacity).toBe(BUILD.propOpacity);
    f.props = [{ kind: "line", a: [-0.5, -0.5], b: [-0.4, -0.5] }];
    expect(layer(f, "props")).toBeUndefined();
    const many = { ...f, props: Array.from({ length: 9 }, () => ({ kind: "line", a: [0, 0], b: [1, 1] })) };
    expect(parsePoseFigure(many)).toBeNull();
  });
});

describe("from a detected pose", () => {
  it("maps the joints, sizes the head from the ears, sets depth from z; details off", () => {
    const j = templateFigure(1).joints;
    const out: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.1, z: 0, visibility: 0.9 }));
    const put = (i: number, p: Pt, z = 0) => (out[i] = { x: p[0], y: p[1], z, visibility: 0.9 });
    put(7, [0.47, 0.15]);
    put(8, [0.53, 0.15]);
    put(11, j.lShoulder);
    put(12, j.rShoulder);
    put(13, j.lElbow, -0.5);
    put(15, j.lWrist, -0.5);
    put(19, j.lWrist, -0.5);
    put(14, j.rElbow, 0.2);
    put(16, j.rWrist, 0.2);
    put(20, j.rWrist, 0.2);
    put(23, j.lHip);
    put(24, j.rHip);
    put(25, j.lKnee);
    put(26, j.rKnee);
    put(27, j.lAnkle);
    put(28, j.rAnkle);
    const f = figureFromLandmarks(out, 1);
    expect(parsePoseFigure(f)).not.toBeNull();
    expect(f.headR).toBeCloseTo(0.06 * 0.62, 4);
    expect(levelOf(f, "lForearm")).toBe(2);
    expect(levelOf(f, "rForearm")).toBe(-1);
    expect(levelOf(f, "lThigh")).toBe(1);
    expect(f.details.feet).toBe(false);
  });
});
