import { describe, expect, it } from "vitest";
import { missingNames, type CalibrationData } from "@/lib/services/intensity-scene-calibration";

// The scene calibration's check (2026-12-10): every name the data uses must exist — new things excepted — and the
// presets must fit the catalogue as it will be.
const step = (code: string, isNew = false) => ({ code, name: code, description: null, sortOrder: 0, valueSelf: 1, valueReceives: null, valueGives: null, manBonus: 0, anusPoints: null, includesSize: false, frameSurcharge: 0, isNew });
const data = (over: Partial<CalibrationData> = {}): CalibrationData => ({
  catalogue: {
    strands: [
      { sphere: "ABUSE", name: "Control", matrix: null, steps: [step("C0", true), step("C1")], modifiers: [] },
      { sphere: "SEXUAL", name: "Finish", matrix: null, steps: [step("F3")], modifiers: [{ name: "Passed on", kind: "TOGGLE", load: false, giverOnly: false, perPerson: false, isNew: true, options: [{ name: "Passed on", points: 0.5, pointsReceiver: null, pointsGiver: null, pointsGiverMan: null }] }] },
    ],
    siteActions: [{ site: "Mouth", action: "insert", points: 0, pointsGiver: null }],
    extraGroups: [{ action: "insert", name: "Gagging", sites: ["Mouth"], withWhat: [], isNew: true, options: [{ name: "sloppy", points: 0.5, pointsGiver: null }] }],
    objectScale: { classes: [], weirdPoints: [] },
    bonus: { sameOpeningPartner: 1, sameOpeningObject: 0.5, openings: [], several: [], inTurn: 0.5 },
  },
  texts: { steps: [], modifiers: [] },
  presets: [{ name: "Cum swap", aliases: [], strand: "Finish", step: "F3", payload: { options: [["Passed on", "Passed on"]] }, limits: {}, expected: 7 }],
  correct: [],
  ...over,
});
const have = {
  strands: [{ name: "Control", steps: ["C1"], modifiers: [] }, { name: "Finish", steps: ["F3"], modifiers: [] }],
  sites: ["Mouth", "Pussy"],
  actions: [{ name: "insert", fills: true, instruments: [], groups: [] }, { name: "touch", fills: false, instruments: ["fingers"], groups: [] }],
  objects: ["Penis"],
};

describe("the scene calibration's check", () => {
  it("accepts new steps, options and extras, and presets that use them", () => {
    expect(missingNames(data(), have)).toEqual([]);
  });
  it("names what the catalogue lacks", () => {
    const d = data({ catalogue: { ...data().catalogue, strands: [...data().catalogue.strands, { sphere: "USE", name: "Nowhere", matrix: null, steps: [], modifiers: [] }] } });
    expect(missingNames(d, have)).toContain("strand Nowhere");
    expect(missingNames(data(), { ...have, strands: [{ name: "Control", steps: [], modifiers: [] }, have.strands[1]!] })).toContain("step Control C1");
  });
  it("checks a preset's options, frame, sentences and what they use", () => {
    const d = data({
      presets: [
        { name: "Bad", aliases: [], strand: "Finish", step: "F9", payload: { options: [["Shared", "Shared"]], abuse: { strand: "Control", step: "C7", dehumanising: false }, contacts: [["M1", "W1", "Mouth", "insert", "Banana", ["Gagging:wet"]], ["W1", "W1", "Pussy", "touch", "tongue", []]] }, limits: {}, expected: null },
      ],
    });
    expect(missingNames(d, have)).toEqual([
      "preset Bad: step F9",
      "preset Bad: option Shared · Shared",
      "preset Bad: frame Control C7",
      "preset Bad: object Banana",
      "preset Bad: extra insert · Gagging:wet",
      "preset Bad: instrument tongue",
    ]);
  });
});
