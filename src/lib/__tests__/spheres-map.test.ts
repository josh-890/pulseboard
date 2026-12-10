import { describe, expect, it } from "vitest";
import { DEFAULT_OBJECT_SCALE } from "@/lib/intensity-objects";
import type { SpheresModifier, SpheresStep, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import { stackRows, stepReach } from "@/lib/spheres-map";

const step = (p: Partial<SpheresStep>): SpheresStep => ({
  id: "s", code: "D4", name: "Showing", description: null, sortOrder: 3, valueSelf: 2, valueReceives: null, valueGives: null,
  manBonus: 0, bothAllowed: true, needsOthers: false, anusPoints: null, includesSize: false, frameSurcharge: 0, boundaryId: null, boundary: null, ...p,
});
type OptIn = { name: string; points: number; pointsGiver?: number | null };
const mod = (p: Omit<Partial<SpheresModifier>, "options"> & { options: OptIn[] }): SpheresModifier => ({
  id: p.name ?? "m", name: "Region", hint: null, kind: "MULTI", load: false, giverOnly: false, perPerson: false, stepIds: [], conditions: [],
  required: false, isTbd: false, ...p,
  options: p.options.map((o) => ({ id: o.name, name: o.name, points: o.points, pointsGiver: o.pointsGiver ?? null, pointsReceiver: null, pointsGiverMan: null, needsMen: false, isDefault: false, hint: null })),
});
const strand = (p: Partial<SpheresStrand>): SpheresStrand => ({
  id: "st", sphere: "DISPLAY", name: "Showing herself", hint: null, kind: "STEPS", matrix: null, matrixDefault: { exposure: 1, details: 3 }, exposureAnchors: null,
  limits: { minWomen: null, maxWomen: null, minMen: null, minOthers: null }, steps: [], modifiers: [], objectPicker: false, anusPoints: null, usesContacts: false, ...p,
});
const cat = { fillings: [], objectScale: DEFAULT_OBJECT_SCALE };

describe("spheres map — a step's reach", () => {
  it("adds each modifier's highest option and the presentation, capped; the lowest goes under 'lowered by'", () => {
    const matrix = [[0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 1.5, 2], [0, 0, 0, 0, 0, 0, 0], [-0.5, 0, 0, 0, 0, 0, 0]];
    const st = strand({ matrix, modifiers: [mod({ options: [{ name: "Breasts", points: -1 }, { name: "Pussy", points: 0 }, { name: "Anus", points: 1.5 }] })] });
    const r = stepReach(cat, st, step({ valueSelf: 6 }), "SELF", false, 9.5);
    expect(r.base).toBe(6);
    expect(r.parts.map((p) => [p.label, p.points])).toEqual([["Region: Anus", 1.5], ["Presentation (Exposure × Details)", 2]]);
    expect(r.top).toBe(9.5);
    expect(r.lowers.map((p) => p.points)).toEqual([-1, -0.5]);
    expect(r.people).toEqual([]); // she alone
  });

  it("a role the step lacks gives no base; gives skips her loads and uses the giver's points", () => {
    const st = strand({ modifiers: [
      mod({ options: [{ name: "Anus", points: 1.5, pointsGiver: 0.5 }] }),
      mod({ name: "Experimenting", kind: "TOGGLE", load: true, options: [{ name: "Experimenting", points: 1 }] }),
    ] });
    expect(stepReach(cat, st, step({}), "RECEIVES", false, 9.5).base).toBeNull();
    const g = stepReach(cat, st, step({ valueGives: 3 }), "GIVES", false, 9.5);
    expect(g.parts.map((p) => [p.label, p.points])).toEqual([["Region: Anus", 0.5]]);
    expect(g.top).toBe(3.5);
    expect(g.people[0]!.points).toBe(2); // several at once, up to +2
  });

  it("+ Man raises the base by the step's bonus (not for herself alone); a step range limits a modifier", () => {
    const st = strand({ modifiers: [mod({ name: "Seductive", kind: "TOGGLE", stepIds: ["d1", "d2", "d3"], options: [{ name: "Seductive", points: 0.5 }] })] });
    const s = step({ valueReceives: 3.5, manBonus: 0.5 });
    expect(stepReach(cat, st, s, "RECEIVES", true, 9.5).base).toBe(4);
    expect(stepReach(cat, st, s, "RECEIVES", false, 9.5).parts).toEqual([]);
    expect(stepReach(cat, st, step({ id: "d2", sortOrder: 1 }), "SELF", true, 9.5).parts.map((p) => p.label)).toEqual(["Seductive"]);
  });

  it("Penetration reads the receiver's value and carries the anus, a filling and the deep mouth", () => {
    const st = strand({ kind: "OPENINGS", sphere: "SEXUAL", anusPoints: 1.5 });
    const r = stepReach({ ...cat, fillings: [{ id: "f", name: "Fist", loadPoints: 2 }] }, st, step({ valueSelf: null, valueReceives: 5.5 }), "RECEIVES", true, 9.5);
    expect(r.base).toBe(5.5);
    expect(r.parts.map((p) => p.label)).toEqual(["Anus filled", "Filling / object in an opening", "Deep mouth"]);
    expect(r.people.map((p) => p.label)).toContain("Same opening, per extra man");
    expect(stepReach(cat, st, step({ valueReceives: 5.5 }), "SELF", false, 9.5).base).toBeNull(); // never alone
    expect(stepReach(cat, st, step({ valueReceives: 5.5 }), "GIVES", false, 9.5).base).toBeNull(); // no giver value
    const g = stepReach(cat, st, step({ valueReceives: 5.5, valueGives: 4.5 }), "GIVES", false, 9.5); // a strap-on
    expect([g.base, g.parts.length]).toEqual([4.5, 0]);
  });
});

describe("spheres map — labels in rows", () => {
  it("puts overlapping labels on the next row and reuses a free one", () => {
    const rows = stackRows([{ x: 10 }, { x: 12 }, { x: 40 }], (t) => t.x, () => 6);
    expect(rows.map((r) => r.row)).toEqual([0, 1, 0]);
  });
});
