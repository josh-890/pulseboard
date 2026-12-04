import { describe, expect, it } from "vitest";
import { DISPLAY_MATRIX, parseAnchors, parseMatrix, presentationLabel, presentationPoints, scaledMatrix } from "@/lib/intensity-presentation";
import { peakOf } from "@/lib/intensity-participants";

describe("presentation (2026-12-04)", () => {
  it("reads the matrix cell; unmarked counts as Clear · M; no matrix adds nothing", () => {
    expect(presentationPoints(DISPLAY_MATRIX, null, null)).toBe(0);
    expect(presentationPoints(DISPLAY_MATRIX, 3, 6)).toBe(2);
    expect(presentationPoints(DISPLAY_MATRIX, 0, 0)).toBe(-1);
    expect(presentationPoints(DISPLAY_MATRIX, null, 5)).toBe(0.5);
    expect(presentationPoints(DISPLAY_MATRIX, 2, null)).toBe(0.5);
    expect(presentationPoints(DISPLAY_MATRIX, 9, -1)).toBe(0); // out of range → unmarked
    expect(presentationPoints(null, 3, 6)).toBe(0);
  });

  it("scales a matrix by a weight on the 0.5 grid", () => {
    expect(scaledMatrix(DISPLAY_MATRIX, 0.5)[3]).toEqual([-0.5, 0, 0.5, 0.5, 1, 1, 1]);
    expect(scaledMatrix(DISPLAY_MATRIX, 1)).toEqual(DISPLAY_MATRIX);
  });

  it("accepts only well-shaped matrices and anchors", () => {
    expect(parseMatrix(DISPLAY_MATRIX)).toEqual(DISPLAY_MATRIX);
    expect(parseMatrix([[1, 2]])).toBeNull();
    expect(parseMatrix(null)).toBeNull();
    expect(parseAnchors(["a", "b", "c", "d"])).toEqual(["a", "b", "c", "d"]);
    expect(parseAnchors(["a"])).toBeNull();
  });

  it("names what was said — Clear is not named", () => {
    expect(presentationLabel({ exposure: 2, details: 5 })).toBe("Emphasised · XL");
    expect(presentationLabel({ exposure: 1, details: 5 })).toBe("XL");
    expect(presentationLabel({ exposure: 3, details: null })).toBe("Maximal");
    expect(presentationLabel(null)).toBe("");
  });

  it("lifts the occurrence in the peak", () => {
    const peak = peakOf(
      { acts: [{ actId: "show", overrides: [], actletIds: [] }], evidence: { p1: ["show"], p2: ["show"] }, marks: {}, signs: {}, extraIds: [] },
      () => ({ level: 2, scenarioId: "solo", name: "Showing" }),
      () => undefined,
      () => 0,
      new Map(),
      10,
      undefined,
      (m) => (m === "p2" ? presentationPoints(DISPLAY_MATRIX, 3, 6) : 0),
    );
    expect(peak).toEqual({ value: 4, actId: "show", mediaId: "p2" });
  });
});
