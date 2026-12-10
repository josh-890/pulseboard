import { describe, expect, it } from "vitest";
import { actletBonus, actValue } from "@/lib/intensity";

// What an act's actlets add (2026-11-29): its best occurrence
const points = new Map([
  ["position", 0.5],
  ["closeup", 0],
  ["wide", 1],
  ["hinted", -0.5],
]);

describe("actletBonus", () => {
  it("is 0 without actlets — the level alone", () => {
    expect(actletBonus([], [], points)).toBe(0);
    expect(actletBonus([], [[], []], points)).toBe(0);
  });

  it("adds the actlets marked together on one photo, and takes the best photo", () => {
    expect(actletBonus(["position", "wide"], [["position"], ["position", "wide"], []], points)).toBe(1.5);
  });

  it("does not add actlets that are only on different photos", () => {
    expect(actletBonus(["position", "wide"], [["position"], ["wide"]], points)).toBe(1);
  });

  it("counts a ticked actlet marked on no photo as an occurrence of its own", () => {
    expect(actletBonus(["wide"], [[]], points)).toBe(1);
    expect(actletBonus(["position", "wide"], [["position"]], points)).toBe(1);
  });

  it("lets a negative actlet lower the act only where it is the only occurrence", () => {
    expect(actletBonus(["hinted"], [], points)).toBe(-0.5);
    expect(actletBonus(["hinted"], [["hinted"], []], points)).toBe(0);
  });

  it("ignores actlets the catalog no longer has", () => {
    expect(actletBonus(["gone"], [["gone"]], points)).toBe(0);
  });

  it("feeds the level; extras, the cap and 0 apply after it", () => {
    expect(actValue(5 + actletBonus(["wide"], [], points), [], 10)).toBe(6);
    expect(actValue(9.5 + actletBonus(["wide"], [], points), [], 10)).toBe(9.8); // the cap, 9.8 since 2026-12-09
    expect(actValue(0 + actletBonus(["hinted"], [], points), [], 10)).toBe(0);
  });
});
