import { describe, expect, it } from "vitest";
import { cellDone, coverage } from "@/lib/scale-coverage";
import { recodeV2to21 as recode } from "@/lib/scale-recode";

describe("scale calibration — what round 4 asks for (v2.1)", () => {
  it("counts the core cells VP × Z and VA × Z with the commitment split, and the further targets", () => {
    const c = coverage([
      { E: 2, VP: 3, Z: 2, M: 1 },
      { E: 2, VP: 3, Z: 1, M: 3 },
      { E: 2, VA: 6, Z: 4, M: 2, U: 3, T: 1 },
      { E: 2, F: 1, O: 3, R: 1 },
      {},
    ]);
    const cell = c.core.find((x) => x.port === "VP" && x.v === 3 && !x.high)!;
    expect(cell).toMatchObject({ n: 2, mLow: 1, mHigh: 1 });
    expect(cellDone(cell)).toBe(true);
    expect(c.core.find((x) => x.port === "VA" && x.v === 6 && x.high)!.n).toBe(1);
    // a naked photo with the private parts not in view is no core photo
    expect(c.core.reduce((s, x) => s + x.n, 0)).toBe(3);
    const t = Object.fromEntries(c.targets.map((x) => [x.id, x.have]));
    expect(t).toMatchObject({ E2: 1, F1: 1, U3: 1, T1: 1, O3: 1, R1: 1, R2: 0 });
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
