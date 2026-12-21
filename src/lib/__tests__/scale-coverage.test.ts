import { describe, expect, it } from "vitest";
import { cellDone, coverage, DETAILS_KEY } from "@/lib/scale-coverage";
import { recodeV2to21 as recode } from "@/lib/scale-recode";
import { strainAllowed, withLevel } from "@/lib/scale-strain";
import { adoptOnJoin, fitPoints, ladderRows, placementState, round4State, type LadderPhoto } from "@/lib/scale-categories";
import type { ScaleRatingView } from "@/lib/scale-calibration";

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

describe("scale calibration — the value belongs to the category (2026-12-21)", () => {
  const r = (id: string, profileId: string, value: number, categoryId: string | null = null, repeatOfId: string | null = null): ScaleRatingView => ({ id, profileId, value, categoryId, repeatOfId });

  it("every photo of a placed category takes its value, moved by its Details against the reference photo's", () => {
    const photos = [{ profileId: "1", categoryId: "X", details: 3 }, { profileId: "2", categoryId: "X", details: 5 }, { profileId: "3", categoryId: null, details: null }];
    const s = placementState(photos, [r("a", "2", 5.2), r("b", "1", 6, "X"), r("c", "3", 2)]);
    expect(s.units.get("X")).toMatchObject({ value: 6, referenceId: "1", members: ["1", "2"], stale: null });
    // XL against M: +0.6; the photo's own earlier placement stays as evidence
    expect(s.photos.get("2")).toMatchObject({ value: 6.6, own: 5.2, isReference: false });
    expect(s.photos.get("1")).toMatchObject({ value: 6, own: 6, isReference: true });
    expect(s.photos.get("3")).toMatchObject({ value: 2, unitKey: "p:3" });
    // one fit point per unit; repeats wait for all, then take up the unit's placement
    expect(fitPoints(s)).toEqual([{ profileId: "1", value: 6, ratingId: "b" }, { profileId: "3", value: 2, ratingId: "c" }]);
    expect(round4State(s, [r("a", "2", 5.2), r("b", "1", 6, "X"), r("c", "3", 2)]).units.map((x) => x.id)).toEqual(["b", "c"]);
  });

  it("the reference photo leaving takes the judgment along: the category is to be placed again, the photo keeps its value", () => {
    const ratings = [r("a", "1", 6, "X"), r("rep", "1", 5, null, "a")];
    const s = placementState([{ profileId: "1", categoryId: null, details: null }, { profileId: "2", categoryId: "X", details: null }], ratings);
    expect(s.units.get("X")).toMatchObject({ value: null, stale: { value: 6, referenceId: "1" } });
    expect(s.photos.get("2")!.value).toBeNull();
    expect(s.photos.get("1")).toMatchObject({ value: 6, unitKey: "p:1" });
    const rows = ladderRows(s, [{ profileId: "1", categoryId: null, details: null, levels: {}, short: "" }, { profileId: "2", categoryId: "X", details: null, levels: {}, short: "" }]);
    expect(rows.again.map((x) => x.unit.key)).toEqual(["X"]);
    expect(rows.placed.map((x) => x.unit.key)).toEqual(["p:1"]);
  });

  it("joining an unplaced category brings the photo's own value; joining a placed one does not", () => {
    const photos = [{ profileId: "1", categoryId: null, details: null }, { profileId: "2", categoryId: "Y", details: null }];
    expect(adoptOnJoin(photos, [r("a", "1", 4.5)], "1", "X")).toBe(4.5);
    expect(adoptOnJoin(photos, [r("a", "1", 4.5), r("b", "2", 7, "Y")], "1", "Y")).toBeNull();
    expect(adoptOnJoin(photos, [], "1", "X")).toBeNull();
  });

  it("the ladder sorts by value and names what differs inside a category, with the evidence range", () => {
    const photos: LadderPhoto[] = [
      { profileId: "1", categoryId: "X", details: 3, levels: { VP: 5, UP: 1 }, short: "" },
      { profileId: "2", categoryId: "X", details: 5, levels: { VP: 6, UP: 1 }, short: "" },
      { profileId: "3", categoryId: null, details: null, levels: { E: 2 }, short: "" },
      { profileId: "4", categoryId: "Z", details: null, levels: {}, short: "" },
    ];
    const s = placementState(photos, [r("a", "2", 5.2), r("b", "1", 6, "X"), r("c", "3", 2)]);
    const rows = ladderRows(s, photos);
    expect(rows.placed.map((x) => x.unit.key)).toEqual(["p:3", "X"]);
    expect(rows.placed[1]).toMatchObject({ differ: ["VP"], detailsSpread: "M–XL", evidence: { min: 5.2, max: 6 } });
    expect(rows.open.map((x) => x.unit.key)).toEqual(["Z"]);
  });
});
