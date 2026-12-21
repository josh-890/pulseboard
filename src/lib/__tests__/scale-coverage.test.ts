import { describe, expect, it } from "vitest";
import { cellDone, coverage } from "@/lib/scale-coverage";

describe("scale calibration — what round 4 asks for", () => {
  it("counts the core cell V × Z with the commitment split, and the further targets", () => {
    const c = coverage([
      { E: 3, V: 2, Z: 1, M: 1 },
      { E: 3, V: 2, Z: 0, M: 3, T: 1 },
      { E: 3, V: 6, Z: 3, M: 2, U: 3, T: 1 },
      { E: 2, F: 1 },
      {},
    ]);
    const cell = c.core.find((x) => x.v === 2 && !x.high)!;
    expect(cell).toMatchObject({ n: 2, mLow: 1, mHigh: 1 });
    expect(cellDone(cell)).toBe(true);
    expect(c.core.find((x) => x.v === 6 && x.high)!.n).toBe(1);
    // a naked photo without the intimate area shown is no core photo
    expect(c.core.reduce((s, x) => s + x.n, 0)).toBe(3);
    const t = Object.fromEntries(c.targets.map((x) => [x.id, x.have]));
    expect(t).toMatchObject({ E2: 1, F1: 1, U3: 1, "T-V6": 1, "T-V1": 0 });
    expect(c).toMatchObject({ photos: 5, withLevels: 4 });
  });
});
