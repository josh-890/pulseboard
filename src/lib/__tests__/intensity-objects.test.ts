import { describe, expect, it } from "vitest";
import {
  DEFAULT_OBJECT_SCALE, diameterGrade, gradeValue, loadClass, loadIndex, objectLoad, objectLoadForRegion, openingsOfRegion, parseObjectScale,
} from "@/lib/intensity-objects";
import { photoActValue, valueContextOf, type ValueStrand } from "@/lib/photo-act-value";
import type { ModifierCondition } from "@/lib/modifier-conditions";

// Objects and their load index (ADR-0036 amendment 2026-12-07): BI = D + 0.2·(F−1) + 0.1·(T−1), D per opening.
const o = (diameterCm: number, form = 1, texture = 1, weird = 0) => ({ diameterCm, form, texture, weird });

describe("the load index", () => {
  it("grades the diameter per opening at the table's bounds", () => {
    expect(diameterGrade(2.5, "PUSSY")).toBe(1);
    expect(diameterGrade(2.6, "PUSSY")).toBe(2);
    expect(diameterGrade(7.2, "PUSSY")).toBe(9);
    expect(diameterGrade(7.3, "PUSSY")).toBe(10);
    expect(diameterGrade(4.0, "ANUS")).toBe(5);
    expect(diameterGrade(6.1, "ANUS")).toBe(10);
    expect(diameterGrade(5.4, "MOUTH")).toBe(9);
    expect(diameterGrade(5.5, "MOUTH")).toBe(10);
  });
  it("maps form and texture grades 1–5 to 1/3/5/7/9", () => {
    expect([1, 2, 3, 4, 5].map(gradeValue)).toEqual([1, 3, 5, 7, 9]);
  });
  it("computes the decided examples", () => {
    // 4.8 cm, realistic (F 3 → grade 2), fine veins (T 3 → grade 2)
    expect(loadIndex(o(4.8, 2, 2), "PUSSY")).toEqual({ d: 5, bi: 5.6 });
    // a large smooth toy is extreme, not "medium" as in the weighted mean
    expect(loadIndex(o(7.5), "PUSSY").bi).toBe(10);
    // the same dildo is harder anally
    expect(loadIndex(o(5.8, 2, 2), "PUSSY").bi).toBe(7.6);
    expect(loadIndex(o(5.8, 2, 2), "ANUS").bi).toBe(9.6);
    expect(loadIndex(o(9, 5, 5), "ANUS").bi).toBe(10);
  });
  it("turns the BI into points by class, weird on top", () => {
    expect(loadClass(4.0)).toBe(1);
    expect(loadClass(4.1)).toBe(2);
    expect(objectLoad(o(4.0, 2, 2), "PUSSY")).toMatchObject({ bi: 4.6, label: "Medium", points: 0.5 });
    expect(objectLoad(o(4.0, 2, 2), "ANUS")).toMatchObject({ bi: 5.6, label: "High", points: 1 });
    expect(objectLoad(o(8.5, 3, 2, 0), "PUSSY").points).toBe(2);
    expect(objectLoad(o(4.5, 1, 2, 2), "PUSSY")).toMatchObject({ classPoints: 0.5, weirdPoints: 1, points: 1.5 });
  });
  it("takes the opening from the region: the highest, the pussy by default, weird alone on the body", () => {
    expect(openingsOfRegion(["Pussy", "Anus", "Nipples"])).toEqual(["PUSSY", "ANUS"]);
    expect(objectLoadForRegion(o(4.0, 2, 2), ["Pussy", "Anus"])).toMatchObject({ opening: "ANUS", points: 1 });
    expect(objectLoadForRegion(o(4.0, 2, 2), [])).toMatchObject({ opening: "PUSSY", points: 0.5 });
    expect(objectLoadForRegion(o(4.0, 2, 2, 1), ["Nipples"])).toMatchObject({ opening: null, points: 0.5 });
  });
  it("reads a stored scale, each part falling back to the default", () => {
    expect(parseObjectScale(null)).toEqual(DEFAULT_OBJECT_SCALE);
    expect(parseObjectScale("{oops")).toEqual(DEFAULT_OBJECT_SCALE);
    const s = parseObjectScale(JSON.stringify({ formWeight: 0.3, weirdPoints: [0, 1], dTables: { ANUS: [1, 2, 3, 4, 5, 6, 7, 8, 9] } }));
    expect(s.formWeight).toBe(0.3);
    expect(s.weirdPoints).toEqual(DEFAULT_OBJECT_SCALE.weirdPoints);
    expect(s.dTables.ANUS).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(s.dTables.PUSSY).toEqual(DEFAULT_OBJECT_SCALE.dTables.PUSSY);
  });
});

describe("objects in the value", () => {
  const step = { id: "o1", code: "O1", name: "Penetrating", sortOrder: 0, valueSelf: 3.5, valueReceives: 4.5, valueGives: null, manBonus: 0 };
  const region = { id: "reg", name: "Region", kind: "MULTI" as const, load: false, giverOnly: false, stepIds: [] as string[], conditions: [] as ModifierCondition[],
    options: [{ id: "pussy", name: "Pussy", points: 0, pointsGiver: null, pointsReceiver: null, pointsGiverMan: null }, { id: "anus", name: "Anus", points: 1, pointsGiver: null, pointsReceiver: null, pointsGiverMan: null }] };
  const focus = { id: "foc", name: "Anal focus", kind: "TOGGLE" as const, load: true, giverOnly: false, stepIds: [] as string[], conditions: [{ kind: "option", modifierId: "reg", optionIds: ["anus"] }] as ModifierCondition[],
    options: [{ id: "focus", name: "Anal focus", points: 0.5, pointsGiver: null, pointsReceiver: null, pointsGiverMan: null }] };
  const openings: ValueStrand = { kind: "STEPS", matrix: null, steps: [step], modifiers: [region, focus], objectPicker: true };
  const objects = new Map([["dildo", { name: "Dildo", ...o(4.0, 2, 2) }], ["bottle", { name: "Bottle", ...o(7.5, 2, 1, 2) }]]);
  const ctx = valueContextOf(9.5, { fillings: new Map(), objects, scale: DEFAULT_OBJECT_SCALE });
  const act = (optionIds: string[], objectId: string | null) => ({ stepId: "o1", men: [], optionIds, fills: [], objectId, exposure: null, details: null, abuse: null, mouthDeep: false });

  it("adds the object's load by the region chosen", () => {
    expect(photoActValue(openings, act(["pussy"], "dildo"), { role: "SELF", counterRole: 0 }, ctx).value).toBe(4); // 3.5 + 0.5
    expect(photoActValue(openings, act(["anus"], "dildo"), { role: "SELF", counterRole: 0 }, ctx).value).toBe(5.5); // + anus 1 + High 1
    expect(photoActValue(openings, act(["pussy"], "bottle"), { role: "SELF", counterRole: 0 }, ctx).value).toBe(6.5); // + Extreme 2 + absurd 1
    expect(photoActValue(openings, act(["pussy"], null), { role: "SELF", counterRole: 0 }, ctx).value).toBe(3.5);
  });
  it("offers Anal focus only with the anus", () => {
    expect(photoActValue(openings, act(["anus", "focus"], "dildo"), { role: "SELF", counterRole: 0 }, ctx).value).toBe(6);
    expect(photoActValue(openings, act(["pussy", "focus"], "dildo"), { role: "SELF", counterRole: 0 }, ctx).value).toBe(4);
  });
  it("names the object in the explanation", () => {
    const v = photoActValue(openings, act(["anus"], "dildo"), { role: "SELF", counterRole: 0 }, ctx);
    expect(v.parts.some((p) => p.startsWith("Dildo (Ø 4 · BI 5.6 anus · High +1)"))).toBe(true);
  });

  const pen: ValueStrand = {
    kind: "OPENINGS", matrix: null, steps: [{ ...step, id: "pe", code: "Pe", valueSelf: null, valueReceives: 5.5 }], anusPoints: 1,
    modifiers: [{ ...focus, conditions: [{ kind: "opening", openings: ["ANUS"] }], load: false }],
  };
  const fillAct = (fills: { opening: "PUSSY" | "ANUS"; manPosition: number | null; objectId?: string }[], optionIds: string[] = []) =>
    ({ stepId: null, men: [1], optionIds, fills: fills.map((f) => ({ fillingId: null, objectId: null, ...f })), exposure: null, details: null, abuse: null, mouthDeep: false });
  it("takes the anus points of a penetration from the catalogue, and an object as a filling", () => {
    expect(photoActValue(pen, fillAct([{ opening: "PUSSY", manPosition: 1 }]), { role: "RECEIVES", counterRole: 1 }, ctx).value).toBe(5.5);
    expect(photoActValue(pen, fillAct([{ opening: "ANUS", manPosition: 1 }]), { role: "RECEIVES", counterRole: 1 }, ctx).value).toBe(6.5);
    // a dildo in the anus besides him: anus 1 + its anal load (High +1)
    expect(photoActValue(pen, fillAct([{ opening: "PUSSY", manPosition: 1 }, { opening: "ANUS", manPosition: null, objectId: "dildo" }]), { role: "RECEIVES", counterRole: 1 }, ctx).value).toBe(7.5);
  });
  it("offers Anal focus in a penetration only while the anus is filled", () => {
    expect(photoActValue(pen, fillAct([{ opening: "ANUS", manPosition: 1 }], ["focus"]), { role: "RECEIVES", counterRole: 1 }, ctx).value).toBe(7);
    expect(photoActValue(pen, fillAct([{ opening: "PUSSY", manPosition: 1 }], ["focus"]), { role: "RECEIVES", counterRole: 1 }, ctx).value).toBe(5.5);
  });
});
