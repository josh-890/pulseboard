import { describe, expect, it } from "vitest";
import { describeImpact, diffValues, moveId, parseHalfStep, remapRange } from "@/lib/intensity-spheres-editor";

// The catalogue editor's pure rules (S4): a modifier's range follows its steps, the impact of a change, the values.
describe("remapRange", () => {
  const before = ["a", "b", "c", "d"];
  it("keeps an open range", () => {
    expect(remapRange({ fromStep: null, toStep: null }, before, ["d", "c", "b", "a"])).toEqual({ fromStep: null, toStep: null });
  });
  it("follows its steps when they move", () => {
    // b..c covered; c moves first → c a b d: covered at 0 and 2
    expect(remapRange({ fromStep: 1, toStep: 2 }, before, ["c", "a", "b", "d"])).toEqual({ fromStep: 0, toStep: 2 });
  });
  it("takes in a step put between its ends", () => {
    expect(remapRange({ fromStep: 1, toStep: 2 }, before, ["a", "b", "x", "c", "d"])).toEqual({ fromStep: 1, toStep: 3 });
  });
  it("shrinks when an end step is deleted, and opens when all are gone", () => {
    expect(remapRange({ fromStep: 1, toStep: 2 }, before, ["a", "c", "d"])).toEqual({ fromStep: 1, toStep: 1 });
    expect(remapRange({ fromStep: 3, toStep: 3 }, before, ["a", "b", "c"])).toEqual({ fromStep: null, toStep: null });
  });
  it("keeps a one-sided range one-sided", () => {
    expect(remapRange({ fromStep: 2, toStep: null }, before, ["c", "a", "b", "d"])).toEqual({ fromStep: 0, toStep: null });
  });
});

describe("moveId", () => {
  it("moves an id to an index", () => {
    expect(moveId(["a", "b", "c"], "a", 2)).toEqual(["b", "c", "a"]);
    expect(moveId(["a", "b", "c"], "c", 0)).toEqual(["c", "a", "b"]);
    expect(moveId(["a", "b", "c"], "b", 9)).toEqual(["a", "c", "b"]);
  });
});

describe("impact", () => {
  it("counts the acts that moved, grouped by from → to", () => {
    const before = new Map<string, number | null>([["1", 5.5], ["2", 5.5], ["3", 7], ["4", 2]]);
    const after = new Map<string, number | null>([["1", 6], ["2", 6], ["3", 7.5], ["4", 2]]);
    const impact = diffValues(before, after);
    expect(impact).toEqual({ changed: 3, moves: [{ from: 5.5, to: 6, count: 2 }, { from: 7, to: 7.5, count: 1 }] });
    expect(describeImpact(impact)).toBe("3 acts changed value · 5.5→6: 2 · 7→7.5: 1");
    expect(describeImpact(diffValues(before, before))).toBe("No value changed");
  });
});

describe("parseHalfStep", () => {
  it("reads half steps, empty as none where allowed", () => {
    expect(parseHalfStep("5,5")).toBe(5.5);
    expect(parseHalfStep("5.3")).toBe(5.3); // tenths since 2026-12-07
    expect(parseHalfStep("5.35")).toBeUndefined();
    expect(parseHalfStep("")).toBeUndefined();
    expect(parseHalfStep("", { allowNull: true })).toBeNull();
    expect(parseHalfStep("-1")).toBeUndefined();
    expect(parseHalfStep("−1", { allowNegative: true })).toBe(-1);
    expect(parseHalfStep("11")).toBeUndefined();
  });
});
