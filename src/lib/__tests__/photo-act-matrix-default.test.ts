import { describe, expect, it } from "vitest";
import { photoActValue, type ValueAct, type ValueStrand } from "@/lib/photo-act-value";

// The matrix default per strand (2026-12-08): an act that names no pair gets the strand's default cell.
const matrix = [0, 1, 2, 3].map((e) => [0, 1, 2, 3, 4, 5, 6].map((d) => e * 10 + d).map((v) => v / 10));
const strand = (def?: { exposure: number; details: number }): ValueStrand => ({
  kind: "STEPS", matrix, ...(def && { matrixDefault: def }),
  steps: [{ id: "s", code: "D1", name: "x", sortOrder: 0, valueSelf: 1, valueReceives: null, valueGives: null, manBonus: 0 }],
  modifiers: [],
});
const act = (p: Partial<ValueAct> = {}): ValueAct => ({ stepId: "s", men: [], optionIds: [], fills: [], exposure: null, details: null, abuse: null, mouthDeep: false, ...p });
const v = (s: ValueStrand, a: ValueAct) => photoActValue(s, a, { role: "SELF", counterRole: 0 }, { cap: 9.5, fillingPoints: () => 0 }).value;

describe("matrix default", () => {
  it("without one, Clear × M (1, 3)", () => expect(v(strand(), act())).toBe(1 + 1.3));
  it("the strand's default replaces it for what the act leaves open", () => {
    expect(v(strand({ exposure: 2, details: 4 }), act())).toBe(1 + 2.4);
    expect(v(strand({ exposure: 2, details: 4 }), act({ exposure: 0 }))).toBe(1 + 0.4); // a named exposure, the default details
    expect(v(strand({ exposure: 2, details: 4 }), act({ exposure: 3, details: 6 }))).toBe(1 + 3.6);
  });
});
