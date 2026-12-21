import { describe, expect, it } from "vitest";
import { cellDone, coverage, DETAILS_KEY } from "@/lib/scale-coverage";
import { recodeV2to21 as recode } from "@/lib/scale-recode";
import { strainAllowed, withLevel } from "@/lib/scale-strain";
import { categoryStats } from "@/lib/scale-categories";

describe("scale calibration — what round 4 asks for (v2.1)", () => {
  it("counts the core cells VP × Z and VA × Z with the commitment split, and the further targets", () => {
    const c = coverage([
      { E: 2, VP: 3, Z: 2, M: 1 },
      { E: 2, VP: 3, Z: 1, M: 3 },
      { E: 2, VA: 6, Z: 4, M: 2, UA: 3 },
      { E: 2, F: 1, O: 3, R: 1, [DETAILS_KEY]: 5 },
      { [DETAILS_KEY]: 1 },
    ]);
    const cell = c.core.find((x) => x.port === "VP" && x.v === 3 && !x.high)!;
    expect(cell).toMatchObject({ n: 2, mLow: 1, mHigh: 1 });
    expect(cellDone(cell)).toBe(true);
    expect(c.core.find((x) => x.port === "VA" && x.v === 6 && x.high)!.n).toBe(1);
    // a naked photo with the private parts not in view is no core photo
    expect(c.core.reduce((s, x) => s + x.n, 0)).toBe(3);
    const t = Object.fromEntries(c.targets.map((x) => [x.id, x.have]));
    expect(t).toMatchObject({ E2: 1, F1: 1, UA3: 1, UP3: 0, O3: 1, R1: 1, R2: 0, "Dt-XL": 1, "Dt-far": 1, "Dt-M": 0 });
    expect(c.targets.some((x) => x.id.startsWith("T") || x.id.startsWith("H"))).toBe(false);
    expect(c).toMatchObject({ photos: 5, withLevels: 4 });
  });
});

describe("scale calibration — v2 → v2.1 recode", () => {
  it("moves the intimate area out of E into the opening's detail grade, and shifts U, O, R, Z", () => {
    expect(recode({ E: 3 })).toEqual({ E: 2, VP: 1 });
    expect(recode({ E: 2 })).toEqual({ E: 2 });
    expect(recode({ E: 3, V: 2, M: 2 })).toEqual({ E: 2, VP: 5, M: 2 });
    expect(recode({ E: 3, V: 0, T: 1 })).toEqual({ E: 2, VA: 1, T: 1 });
    expect(recode({ V: 4 })).toEqual({ VP: 7 });
    expect(recode({ U: 3, O: 4, R: 2, Z: 1 })).toEqual({ U: 4, O: 5, R: 3, Z: 3 });
    expect(recode({ H: 5, G: 4, X: 3 })).toEqual({ H: 5, G: 4, X: 3 });
  });
});

describe("scale calibration — strain at an opening only when it is in view", () => {
  it("allows UP / UA only with VP / VA > 0 and clears them when the opening goes out of view", () => {
    expect(strainAllowed("UP", { VA: 3 })).toBe(false);
    expect(strainAllowed("UP", { VP: 1 })).toBe(true);
    expect(strainAllowed("U", {})).toBe(true);
    expect(withLevel({ VP: 4, UP: 2, VA: 2, UA: 1 }, "VP", 0)).toEqual({ VA: 2, UA: 1 });
    expect(withLevel({ VA: 2 }, "UA", 3)).toEqual({ VA: 2, UA: 3 });
  });
});

describe("scale calibration — example categories", () => {
  it("sorts the categories by the median of their placements and names what differs inside", () => {
    const s = categoryStats(
      [{ id: "a", name: "Open by fingers", boundaryId: "b1" }, { id: "b", name: "Window", boundaryId: null }, { id: "c", name: "Empty", boundaryId: null }],
      [
        { profileId: "1", categoryId: "a", value: 5, levels: { VP: 5, UP: 1 }, details: 3, short: "" },
        { profileId: "2", categoryId: "a", value: 6, levels: { VP: 6, UP: 1 }, details: 5, short: "" },
        { profileId: "3", categoryId: "a", value: null, levels: { VP: 5, UP: 1 }, details: null, short: "" },
        { profileId: "4", categoryId: "b", value: 2, levels: { E: 2, O: 1 }, details: 3, short: "" },
      ],
    );
    expect(s.map((x) => x.name)).toEqual(["Window", "Open by fingers"]);
    expect(s[1]).toMatchObject({ n: 3, placed: 2, median: 5.5, min: 5, max: 6, differ: ["VP"], detailsSpread: "M–XL" });
    expect(s[0]).toMatchObject({ n: 1, differ: [], detailsSpread: null });
  });
});
