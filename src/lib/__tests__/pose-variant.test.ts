import { describe, expect, it } from "vitest";
import { poseFigureGeometry, poseTemplate, templateFor, type PoseFigure, type Pt } from "@/lib/pose-figure";
import { composeVariant, diffVariant, emphasisForSection, followAnchors, overriddenParts, parsePoseVariant, resetPart } from "@/lib/pose-variant";

const base = () => poseTemplate("sitting-front", 1);
const close = (a: Pt | undefined, b: Pt | undefined) => {
  expect(a).toBeDefined();
  expect(b).toBeDefined();
  expect((a as Pt)[0]).toBeCloseTo((b as Pt)[0], 4);
  expect((a as Pt)[1]).toBeCloseTo((b as Pt)[1], 4);
};
const moved = (fig: PoseFigure, k: keyof PoseFigure["joints"], d: Pt): PoseFigure => {
  const p = fig.joints[k] as Pt;
  return { ...fig, joints: { ...fig.joints, [k]: [p[0] + d[0], p[1] + d[1]] } };
};

describe("pose variants", () => {
  it("an empty variant draws the base", () => {
    const b = base();
    const c = composeVariant(b, { variant: 1, parts: {} });
    for (const k of Object.keys(b.joints) as (keyof PoseFigure["joints"])[]) close(c.joints[k], b.joints[k]);
  });

  it("stores only the parts that changed and round-trips them", () => {
    const b = base();
    const edited = moved(moved(b, "lKnee", [0.15, -0.02]), "lAnkle", [0.2, 0]);
    const v = diffVariant(b, edited);
    expect(overriddenParts(v)).toEqual(["lLeg"]);
    const c = composeVariant(b, v);
    close(c.joints.lKnee, edited.joints.lKnee);
    close(c.joints.lAnkle, edited.joints.lAnkle);
    close(c.joints.rKnee, b.joints.rKnee);
  });

  it("a corrected base carries the inherited parts and re-anchors the overridden limb", () => {
    const b = base();
    const v = diffVariant(b, moved(b, "lAnkle", [0.2, 0]));
    // The base gets wider shoulders and a lower right arm
    const b2 = moved(moved(moved(b, "rWrist", [0, 0.03]), "lHip", [0.02, 0]), "rElbow", [0, 0.02]);
    const c = composeVariant(b2, v);
    close(c.joints.rWrist, b2.joints.rWrist);
    const dKnee: Pt = [(c.joints.lAnkle as Pt)[0] - c.joints.lHip[0], (c.joints.lAnkle as Pt)[1] - c.joints.lHip[1]];
    const dWas: Pt = [(composeVariant(b, v).joints.lAnkle as Pt)[0] - b.joints.lHip[0], (composeVariant(b, v).joints.lAnkle as Pt)[1] - b.joints.lHip[1]];
    close(dKnee, dWas);
  });

  it("a torso override moves the inherited head and limbs with it", () => {
    const b = base();
    const lean = moved(moved(moved(b, "lShoulder", [0.05, 0]), "rShoulder", [0.05, 0]), "spine", [0.025, 0]);
    const followed = followAnchors(b, lean, []);
    const v = diffVariant(b, followed);
    expect(overriddenParts(v)).toEqual(["torso"]);
    const c = composeVariant(b, v);
    close(c.joints.head, [b.joints.head[0] + 0.05, b.joints.head[1]]);
    close(c.joints.lWrist, [b.joints.lWrist[0] + 0.05, b.joints.lWrist[1]]);
    close(c.joints.lKnee, b.joints.lKnee);
  });

  it("depth and hiding belong to the limb's override", () => {
    const b = base();
    const edited: PoseFigure = { ...b, depth: { ...b.depth, rUpperArm: -2 }, hidden: ["rForearm"] };
    const v = diffVariant(b, edited);
    expect(overriddenParts(v)).toEqual(["rArm"]);
    const c = composeVariant(b, v);
    expect(c.depth.rUpperArm).toBe(-2);
    expect(c.hidden).toEqual(["rForearm"]);
  });

  it("keeps an overridden part even when it matches again, until it is reset", () => {
    const b = base();
    const v = diffVariant(b, moved(b, "lAnkle", [0.2, 0]));
    const again = diffVariant(b, composeVariant(b, v), overriddenParts(v));
    expect(overriddenParts(again)).toEqual(["lLeg"]);
    expect(overriddenParts(resetPart(again, "lLeg"))).toEqual([]);
  });

  it("props are replaced as a whole", () => {
    const b = base();
    const edited: PoseFigure = { ...b, props: [{ kind: "line", a: [0, 0.9], b: [1, 0.9] }] };
    const v = diffVariant(b, edited);
    expect(overriddenParts(v)).toEqual(["props"]);
    expect(composeVariant(b, v).props).toEqual(edited.props);
  });

  it("parses what it stores, and refuses a plain figure", () => {
    const b = base();
    const v = diffVariant(b, moved(b, "lAnkle", [0.2, 0]));
    expect(parsePoseVariant(JSON.parse(JSON.stringify(v)))).toEqual(v);
    expect(parsePoseVariant(b)).toBeNull();
  });
});

describe("emphasis", () => {
  it("comes from the section", () => {
    expect(emphasisForSection("Legs")).toEqual(["lLeg", "rLeg"]);
    expect(emphasisForSection("Hands")).toEqual(["lArm", "rArm"]);
    expect(emphasisForSection("Torso")).toEqual(["torso"]);
    expect(emphasisForSection("Base posture")).toEqual([]);
  });

  it("marks the shapes of the emphasised parts", () => {
    const g = poseFigureGeometry(base(), ["lLeg", "rLeg"]);
    const em = g.layers.flatMap((l) => l.shapes.filter((s) => s.em).map(() => l.name));
    expect(em.length).toBe(4);
    expect(em.every((n) => n.includes("legs"))).toBe(true);
    expect(poseFigureGeometry(base()).layers.some((l) => l.shapes.some((s) => s.em))).toBe(false);
  });
});

describe("templates per base and view", () => {
  it("picks the base's own template, else standing in that view", () => {
    expect(templateFor("Sitting", "front")).toBe("sitting-front");
    expect(templateFor("squatting", "side")).toBe("squatting-side");
    expect(templateFor("upside-down", "front")).toBe("upside-down-front");
    expect(templateFor("seiza", "front")).toBe("standing-front");
    expect(templateFor(null, "side")).toBe("standing-side");
  });

  it("a thigh pointing at the camera stays short under norm lengths", () => {
    const g = poseFigureGeometry(poseTemplate("sitting-front", 1));
    expect(g.layers.find((l) => l.name === "front2-legs")).toBeDefined();
  });
});
