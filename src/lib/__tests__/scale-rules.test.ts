import { describe, expect, it } from "vitest";
import { applyRules, isChosen, missingAxes, SOLO_AXES, userLevels } from "@/lib/scale-rules";
import { addressToCheck } from "@/lib/scale-strain";

describe("scale calibration — rules of the sort by axis (2026-12-28)", () => {
  it("sets VP / VA 0 at Z ≤ 2 without strain, and the strain 0 where the opening is 0", () => {
    expect(applyRules({ Z: 2 })).toEqual({ levels: { Z: 2, VP: 0, VA: 0, UP: 0, UA: 0 }, rule: ["VP", "VA", "UP", "UA"] });
  });
  it("leaves an opening with strain to the user, and never overrides a level the user set", () => {
    const r = applyRules({ Z: 1, VA: 3, UA: 2, VP: 2 });
    expect(r.levels).toEqual({ Z: 1, VA: 3, UA: 2, VP: 2 });
    expect(r.rule).toEqual([]);
  });
  it("needs Z set before it decides on the openings", () => {
    expect(applyRules({ E: 2 }).rule).toEqual([]);
    expect(applyRules({ Z: 4 }).rule).toEqual([]);
  });
  it("sets the strain 0 for an opening the user set to 0", () => {
    expect(applyRules({ Z: 4, VP: 0, VA: 5 })).toEqual({ levels: { Z: 4, VP: 0, VA: 5, UP: 0 }, rule: ["UP"] });
  });
  it("sets only axes the version has", () => {
    expect(applyRules({ Z: 1 }, new Set(["Z", "VP", "UP"]))).toEqual({ levels: { Z: 1, VP: 0, UP: 0 }, rule: ["VP", "UP"] });
  });
  it("sets publicity 0 when nothing is exposed (E 0 and Z 0)", () => {
    expect(applyRules({ E: 0, Z: 0 }).levels.O).toBe(0);
    expect(applyRules({ E: 1, Z: 0 }).levels.O).toBeUndefined();
  });
  it("tells the user's own levels, whether a photo is chosen and what it still misses", () => {
    const { levels, rule } = applyRules({ Z: 2 });
    expect(userLevels(levels, rule)).toEqual({ Z: 2 });
    expect(isChosen(levels, rule, null)).toBe(true);
    expect(isChosen({ VP: 0 }, ["VP"], null)).toBe(false);
    expect(isChosen({}, [], 3)).toBe(true);
    expect(missingAxes(levels, null)).toEqual(["E", "M", "U", "F", "R", "O", "Details"]);
    expect(missingAxes(Object.fromEntries(SOLO_AXES.map((k) => [k, 0])), 3)).toEqual([]);
  });
});


describe("Z worth a second look (a hint, never a floor)", () => {
  it("Z ≤ 2 with strain ≥ 2 or an open entrance is to check", () => {
    expect(addressToCheck({ Z: 2, UP: 2 })).toContain("UP 2");
    expect(addressToCheck({ Z: 1, VP: 5 })).toContain("VP 5");
    expect(addressToCheck({ Z: 0, VA: 6, UA: 3 })).toContain("UA 3, VA 6");
  });
  it("nothing to check when Z is 3+, not set, or nothing happens", () => {
    expect(addressToCheck({ Z: 3, UP: 4 })).toBeNull();
    expect(addressToCheck({ UP: 4 })).toBeNull();
    expect(addressToCheck({ Z: 2, UP: 1, VP: 4, VA: 5 })).toBeNull();
  });
});
