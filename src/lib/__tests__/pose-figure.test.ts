import { describe, expect, it } from "vitest";
import {
  BUILD,
  clipSegment,
  convexHull,
  figureFromLandmarks,
  parsePoseFigure,
  poseFigureGeometry,
  templateFigure,
  type FigureShape,
  type Landmark,
  type PoseFigure,
} from "@/lib/pose-figure";

const extent = (s: FigureShape) => {
  const r = s.kind === "circle" ? s.r : s.width / 2;
  const pts = s.kind === "circle" ? [s.c] : s.points;
  return pts.flatMap((p) => [p[0] - r, p[1] - r, p[0] + r, p[1] + r]);
};
const allShapes = (f: PoseFigure) => poseFigureGeometry(f).layers.flatMap((l) => l.shapes);
const layer = (f: PoseFigure, name: string) => poseFigureGeometry(f).layers.find((l) => l.name === name);

/** A figure lying on its side, along the photo */
function lying(): PoseFigure {
  return {
    v: 1,
    aspect: 1.5,
    joints: {
      head: [0.1, 0.5],
      lShoulder: [0.22, 0.48],
      rShoulder: [0.22, 0.52],
      lElbow: [0.3, 0.4],
      rElbow: [0.3, 0.6],
      lWrist: [0.38, 0.38],
      rWrist: [0.38, 0.62],
      lHip: [0.5, 0.49],
      rHip: [0.5, 0.51],
      lKnee: [0.68, 0.45],
      rKnee: [0.68, 0.55],
      lAnkle: [0.86, 0.47],
      rAnkle: [0.86, 0.53],
      lToe: [0.9, 0.44],
    },
    front: { arms: "left", legs: "right" },
  };
}

describe("the stored figure", () => {
  it("accepts a figure and rejects anything else", () => {
    expect(parsePoseFigure(templateFigure(0.66))).not.toBeNull();
    expect(parsePoseFigure({ v: 2 })).toBeNull();
    expect(parsePoseFigure(null)).toBeNull();
    const noHip = structuredClone(templateFigure(1)) as { joints: Record<string, unknown> };
    delete noHip.joints.lHip;
    expect(parsePoseFigure(noHip)).toBeNull();
  });
});

describe("geometry", () => {
  it("fits every figure inside the safe zone of the 100 box", () => {
    for (const f of [templateFigure(0.66), templateFigure(1.5), lying()]) {
      const ex = allShapes(f).flatMap(extent);
      expect(Math.min(...ex)).toBeGreaterThanOrEqual(8 - 0.05);
      expect(Math.max(...ex)).toBeLessThanOrEqual(92 + 0.05);
    }
  });

  it("keeps the build whatever the photo's size: the same figure on a wider photo draws the same", () => {
    const a = templateFigure(0.66);
    // The same pose in pixels on a photo twice as wide: x halves in 0–1, aspect doubles
    const b: PoseFigure = {
      ...a,
      aspect: a.aspect * 2,
      joints: Object.fromEntries(Object.entries(a.joints).map(([k, p]) => [k, [p![0] / 2, p![1]]])) as PoseFigure["joints"],
    };
    expect(poseFigureGeometry(b)).toEqual(poseFigureGeometry(a));
  });

  it("limb widths follow the torso length in fixed ratios", () => {
    const g = poseFigureGeometry(templateFigure(1));
    const legs = g.layers.find((l) => l.name === "legs")!.shapes[0] as Extract<FigureShape, { kind: "line" }>;
    const arms = g.layers.find((l) => l.name === "arms")!.shapes[0] as Extract<FigureShape, { kind: "line" }>;
    expect(legs.width / arms.width).toBeCloseTo(BUILD.leg / BUILD.arm, 1);
  });

  it("puts the back limbs in a lighter layer and the front ones last; a missing toe draws no foot", () => {
    const f = lying();
    const back = layer(f, "back")!;
    expect(back.opacity).toBeLessThan(1);
    // right arm behind; left leg behind with its foot (lToe), right leg in front without one
    expect(back.shapes).toHaveLength(3);
    expect(layer(f, "legs")!.shapes).toHaveLength(1);
    const names = poseFigureGeometry(f).layers.map((l) => l.name);
    expect(names).toEqual(["back", "body", "legs", "arms"]);
  });

  it("with no side in front both limbs are in front and nothing is behind", () => {
    const f = templateFigure(1);
    expect(layer(f, "back")).toBeUndefined();
    expect(layer(f, "arms")!.shapes).toHaveLength(2);
  });

  it("the head floats clear of the shoulders even when traced onto them", () => {
    const f = templateFigure(1);
    f.joints.head = [(f.joints.lShoulder[0] + f.joints.rShoulder[0]) / 2, f.joints.lShoulder[1]];
    const g = poseFigureGeometry(f);
    const body = g.layers.find((l) => l.name === "body")!;
    const head = body.shapes.find((s) => s.kind === "circle") as Extract<FigureShape, { kind: "circle" }>;
    const torso = body.shapes.find((s) => s.kind === "line") as Extract<FigureShape, { kind: "line" }>;
    const top = Math.min(...torso.points.map((p) => p[1])) - torso.width / 2;
    expect(head.c[1] + head.r).toBeLessThan(top);
  });

  it("the torso hull stays convex when shoulders and hips cross", () => {
    expect(convexHull([[0, 0], [1, 1], [1, 0], [0, 1]])).toHaveLength(4);
  });
});

describe("from a detected pose", () => {
  const lms = (): Landmark[] => {
    const t = templateFigure(1);
    const out: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.1, z: 0, visibility: 0.9 }));
    const put = (i: number, p: [number, number], z = 0) => (out[i] = { x: p[0], y: p[1], z, visibility: 0.9 });
    const j = t.joints;
    put(11, j.lShoulder); put(12, j.rShoulder); put(13, j.lElbow, -0.3); put(14, j.rElbow, 0.2);
    put(15, j.lWrist, -0.3); put(16, j.rWrist, 0.2); put(23, j.lHip); put(24, j.rHip);
    put(25, j.lKnee); put(26, j.rKnee); put(27, j.lAnkle); put(28, j.rAnkle);
    out[31] = { x: 0.5, y: 0.98, z: 0, visibility: 0.1 };
    return out;
  };

  it("maps the joints, takes the nearer arm as front, drops a hidden toe", () => {
    const f = figureFromLandmarks(lms(), 1, "m1");
    expect(f.front).toEqual({ arms: "left", legs: "none" });
    expect(f.joints.lToe).toBeUndefined();
    expect(f.mediaItemId).toBe("m1");
    expect(parsePoseFigure(f)).not.toBeNull();
  });
});

describe("props", () => {
  it("clips a segment to a box, or drops it when outside", () => {
    expect(clipSegment([-1, 0.5], [2, 0.5], { x0: 0, y0: 0, x1: 1, y1: 1 })).toEqual([[0, 0.5], [1, 0.5]]);
    expect(clipSegment([2, 2], [3, 3], { x0: 0, y0: 0, x1: 1, y1: 1 })).toBeNull();
  });

  it("a floor across the whole photo draws like one just past the figure — the figure keeps its size", () => {
    const base = templateFigure(1);
    const footY = base.joints.lAnkle[1] + 0.02;
    const wide = { ...base, props: [{ kind: "line" as const, a: [0, footY] as [number, number], b: [1, footY] as [number, number] }] };
    const wider = { ...base, props: [{ kind: "line" as const, a: [-0.5, footY] as [number, number], b: [1.5, footY] as [number, number] }] };
    expect(poseFigureGeometry(wider)).toEqual(poseFigureGeometry(wide));
  });

  it("props lie lowest, light, cut by the figure; a block becomes a rounded rectangle", () => {
    const f = templateFigure(1);
    const hipY = f.joints.lHip[1];
    f.props = [{ kind: "block", a: [0.4, hipY], b: [0.6, hipY + 0.1] }];
    const g = poseFigureGeometry(f);
    expect(g.layers[0].name).toBe("props");
    expect(g.layers[0].opacity).toBe(BUILD.propOpacity);
    const block = g.layers[0].shapes[0] as Extract<FigureShape, { kind: "line" }>;
    expect(block.closed).toBe(true);
    expect(block.points).toHaveLength(4);
  });

  it("a prop entirely outside the figure's reach is left out", () => {
    const f = templateFigure(1);
    f.props = [{ kind: "line", a: [-0.5, -0.5], b: [-0.4, -0.5] }];
    expect(poseFigureGeometry(f).layers.find((l) => l.name === "props")).toBeUndefined();
  });

  it("the schema keeps at most 8 props", () => {
    const f = templateFigure(1);
    const many = { ...f, props: Array.from({ length: 9 }, () => ({ kind: "line", a: [0, 0], b: [1, 1] })) };
    expect(parsePoseFigure(many)).toBeNull();
  });
});

