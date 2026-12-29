import { describe, expect, it } from "vitest";
import { cellAsked, cellDone, coverage, DETAILS_KEY } from "@/lib/scale-coverage";
import { recodeV2to21 as recode } from "@/lib/scale-recode";
import { openingByTheWay, openingRelevant, strainAllowed, withLevel, withoutLevel } from "@/lib/scale-strain";
import { ANCHORS, anchorsAt, droppedExamples, isAnchor, recodeVp, SIGNS, VP_LEVELS } from "@/lib/scale-anchors";
import { adoptOnJoin, axisDiff, axisRanges, categoryFit, fitPoints, ladderRows, lineup, membersByReference, mergeAdopt, nudgePlacement, placementState, removalChecks, round4State, swapPlacements, valuePlacement, type LadderPhoto } from "@/lib/scale-categories";
import type { ScaleRatingView } from "@/lib/scale-calibration";

describe("scale calibration — what round 4 asks for (v2.1)", () => {
  it("counts the core cells VP × Z and VA × Z with the commitment split, and the further targets", () => {
    const c = coverage([
      { E: 2, VP: 3, Z: 3, M: 1 },
      { E: 2, VP: 3, Z: 3, M: 3 },
      { E: 2, VA: 6, Z: 4, M: 2, UA: 3 },
      { E: 2, F: 1, O: 3, R: 1, [DETAILS_KEY]: 5 },
      { [DETAILS_KEY]: 1 },
    ]);
    const cell = c.core.find((x) => x.port === "VP" && x.v === 3 && x.z === 3)!;
    expect(cell).toMatchObject({ n: 2, mLow: 1, mHigh: 1 });
    expect(cellDone(cell)).toBe(true);
    expect(c.core.find((x) => x.port === "VA" && x.v === 6 && x.z === 4)!.n).toBe(1);
    // a naked photo with the private parts not in view is no core photo
    expect(c.core.reduce((s, x) => s + x.n, 0)).toBe(3);
    const t = Object.fromEntries(c.targets.map((x) => [x.id, x.have]));
    expect(t).toMatchObject({ E2: 1, F1: 1, UA3: 1, UP3: 0, O3: 1, R1: 1, R2: 0, "Dt-XL": 1, "Dt-far": 1, "Dt-M": 0 });
    expect(c.targets.some((x) => x.id.startsWith("T") || x.id.startsWith("H"))).toBe(false);
    expect(c).toMatchObject({ photos: 5, withLevels: 4, outside: { VP: 0, VA: 0 } });
  });
  it("asks Z3 only up to the vestibule / a free rosette, Z4 and Z5 for every stage; the rest is outside the core (2026-12-24)", () => {
    const c = coverage([]);
    expect(c.core.filter((x) => x.port === "VP")).toHaveLength(4 + 8 + 8);
    expect(c.core.filter((x) => x.port === "VA")).toHaveLength(3 + 9 + 9);
    expect(cellAsked("VP", 4, 3)).toBe(true);
    expect(cellAsked("VP", 5, 3)).toBe(false);
    expect(cellAsked("VA", 9, 4)).toBe(true);
    const o = coverage([{ VP: 6, Z: 3 }, { VP: 2, Z: 2 }, { VP: 2, Z: 1, UP: 2 }, { VA: 4, Z: 4 }]).outside;
    expect(o).toEqual({ VP: 2, VA: 0 });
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
    expect(withLevel({ VP: 4, UP: 2, VA: 2, UA: 1 }, "VP", 0)).toEqual({ VP: 0, VA: 2, UA: 1 });
    expect(withoutLevel({ VP: 4, UP: 2, VA: 2 }, "VP")).toEqual({ VA: 2 });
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

describe("scale calibration — compare (2026-12-22)", () => {
  const r = (id: string, profileId: string, value: number, categoryId: string | null = null): ScaleRatingView => ({ id, profileId, value, categoryId, repeatOfId: null });
  const photos = [
    { profileId: "1", categoryId: "X", details: 3 }, { profileId: "2", categoryId: "X", details: 5 },
    { profileId: "3", categoryId: null, details: null }, { profileId: "4", categoryId: "Y", details: null },
  ];
  const s = placementState(photos, [r("a", "2", 6, "X"), r("b", "3", 2), r("c", "4", 6.95, "Y")]);

  it("the axis strip lists only the axes set on either photo, with direction; a nominal axis just differs", () => {
    expect(axisDiff({ VP: 3, Z: 4, H: 1 }, { VP: 5, Z: 4, M: 1, H: 2 }, ["E", "Z", "VP", "M", "H"], new Set(["H"]))).toEqual([
      { key: "Z", from: 4, to: 4, change: "same" },
      { key: "VP", from: 3, to: 5, change: "up" },
      { key: "M", from: 0, to: 1, change: "up" },
      { key: "H", from: 1, to: 2, change: "other" },
    ]);
    expect(axisDiff({ VP: 4 }, { VP: 2 }, ["VP"])[0]!.change).toBe("down");
  });

  it("ranges per axis over a category's photos, the line-up by value, the reference photo first", () => {
    const lv: Record<string, Record<string, number>> = { "1": { VP: 3 }, "2": { VP: 6, Z: 2 } };
    expect(axisRanges(["1", "2"], (id) => lv[id] ?? {}, ["VP", "Z"])).toEqual({ VP: { min: 3, max: 6 }, Z: { min: 0, max: 2 } });
    expect(lineup(s).map((u) => u.key)).toEqual(["p:3", "X", "Y"]);
    expect(membersByReference(s.units.get("X")!)).toEqual(["2", "1"]);
  });

  it("swapping writes each unit's value through the other's reference photo; a nudge clamps and rounds", () => {
    expect(swapPlacements(s.units.get("X")!, s.units.get("p:3")!)).toEqual([{ profileId: "2", value: 2 }, { profileId: "3", value: 6 }]);
    expect(nudgePlacement(s.units.get("Y")!, 0.1)).toEqual({ profileId: "4", value: 7.1 });
    expect(nudgePlacement(s.units.get("p:3")!, -5)).toEqual({ profileId: "3", value: 0 });
    expect(nudgePlacement(placementState(photos, [r("z", "4", 10, "Y")]).units.get("Y")!, 0.5)).toBeNull();
  });

  it("merging: a placed target keeps its value; an unplaced target takes the source's through its reference photo", () => {
    expect(mergeAdopt(s, "X", "Y")).toBeNull();
    const t = placementState([...photos, { profileId: "5", categoryId: "W", details: null }], [r("a", "2", 6, "X")]);
    expect(mergeAdopt(t, "X", "W")).toEqual({ profileId: "2", value: 6 });
    expect(mergeAdopt(t, "W", "Y")).toBeNull();
  });

  it("making another photo the reference at its own value keeps every photo's value", () => {
    const before = s.photos.get("1")!.value!; // 6 + δ(M) − δ(XL) = 5.4
    const after = placementState(photos, [r("a", "2", 6, "X"), r("b", "3", 2), r("c", "4", 6.95, "Y"), r("d", "1", before, "X")]);
    expect(after.units.get("X")!.referenceId).toBe("1");
    expect(after.photos.get("1")!.value).toBe(before);
    expect(after.photos.get("2")!.value).toBe(6);
  });
});

describe("opening stages with anatomy anchors (2026-12-22)", () => {
  it("recodes old VP: 0–3 stay, parted and pink become vestibule open, 6–9 move down by one", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(recodeVp)).toEqual([0, 1, 2, 3, 4, 4, 5, 6, 7, 8]);
    expect(VP_LEVELS).toHaveLength(9);
  });
  it("has anchors only at VP / VA stages 1–3, three for the pussy, two for the anus", () => {
    expect(anchorsAt("VP", 3).map((a) => a.key)).toEqual(["G1", "G2", "G3"]);
    expect(anchorsAt("VA", 1).map((a) => a.key)).toEqual(["A1", "A2"]);
    expect(anchorsAt("VP", 0)).toEqual([]);
    expect(anchorsAt("VP", 4)).toEqual([]);
    expect(anchorsAt("Z", 2)).toEqual([]);
    expect(isAnchor("VP", "A1")).toBe(false);
    for (const k of ["VP", "VA"] as const) for (const s of [1, 2, 3]) for (const a of ANCHORS[k]) expect(SIGNS[k][s]![a.key]).toBeTruthy();
  });
  it("drops a photo's examples whose axis left the example's stage", () => {
    const ex = [
      { id: "a", profileId: "p", attributeKey: "VP", ordinal: 3, anchor: "G2" },
      { id: "b", profileId: "p", attributeKey: "VA", ordinal: 2, anchor: "A1" },
      { id: "c", profileId: "q", attributeKey: "VP", ordinal: 3, anchor: "G1" },
    ];
    expect(droppedExamples(ex, "p", { VP: 4, VA: 2 }).map((e) => e.id)).toEqual(["a"]);
    expect(droppedExamples(ex, "p", { VP: 3 }).map((e) => e.id)).toEqual(["b"]);
  });
});

describe("scale calibration — removing photos (2026-12-23)", () => {
  const names = { category: (id: string) => id.toUpperCase(), anchor: (_k: string, a: string) => a };
  const photo = (profileId: string, extra: Partial<{ categoryId: string | null; details: number | null; note: string | null; levels: Record<string, number> }> = {}) =>
    ({ profileId, categoryId: null, details: null, note: null, levels: {}, ...extra });
  const r = (id: string, profileId: string, value: number, categoryId: string | null = null): ScaleRatingView => ({ id, profileId, value, repeatOfId: null, categoryId });

  it("a photo with nothing on it is untouched; zero levels do not count", () => {
    const [c] = removalChecks([photo("a", { levels: { VP: 0 } })], [], [], ["a"], names);
    expect(c).toEqual({ profileId: "a", kind: "untouched", losses: [], reason: null });
  });

  it("levels, Details, note, a category, own values and anchor examples make it worked — each listed", () => {
    const photos = [photo("a", { categoryId: "x", details: 4, note: "n", levels: { VP: 3, Z: 2 } }), photo("ref", { categoryId: "x" })];
    const ratings = [r("r0", "a", 4.0, "x"), r("r1", "ref", 5.2, "x")];
    const [c] = removalChecks(photos, ratings, [{ profileId: "a", attributeKey: "VP", ordinal: 3, anchor: "G2" }], ["a"], names);
    expect(c!.kind).toBe("worked");
    expect(c!.losses).toEqual(["levels VP 3 · Z 2", "Details L", "its note", "leaves “X” (its value stays)", "its own value 4.0", "example VP 3 · G2"]);
  });

  it("the reference photo of a placed category is protected; a single photo with its own value is only worked", () => {
    const photos = [photo("ref", { categoryId: "x" }), photo("m", { categoryId: "x" }), photo("solo")];
    const ratings = [r("r1", "ref", 5.2, "x"), r("r2", "solo", 3)];
    const checks = removalChecks(photos, ratings, [], ["ref", "m", "solo"], names);
    expect(checks.map((c) => c.kind)).toEqual(["protected", "worked", "worked"]);
    expect(checks[0]!.reason).toContain("“X” (5.2)");
    expect(checks[2]!.losses).toEqual(["its own value 3.0"]);
  });

  it("the photo that placed a category it has since left carries that category's earlier value", () => {
    const photos = [photo("gone"), photo("m", { categoryId: "x" })];
    const [c] = removalChecks(photos, [r("r1", "gone", 6, "x")], [], ["gone"], names);
    expect(c!.kind).toBe("worked");
    expect(c!.losses).toContain("the earlier value 6.0 of “X”");
  });
});

describe("scale calibration — the workbench and the category strip (2026-12-23)", () => {
  it("fits a photo to a category by the range of its photos, nominal axes by equality", () => {
    const members = [{ Z: 3, VP: 2, H: 1 }, { Z: 4, VP: 3, H: 1 }];
    expect(categoryFit({ Z: 4, VP: 2, H: 1 }, members, ["Z", "VP", "H"], new Set(["H"]))).toEqual({ distance: 0, differs: [] });
    expect(categoryFit({ Z: 5, VP: 0, H: 2 }, members, ["Z", "VP", "H"], new Set(["H"]))).toEqual({ distance: 1 + 2 + 1, differs: ["Z", "VP", "H"] });
    expect(categoryFit({ Z: 4 }, [], ["Z"])).toBeNull();
  });
  it("lists every axis with all, also those 0 on both photos", () => {
    expect(axisDiff({ E: 1 }, { E: 1 }, ["E", "Z"])).toHaveLength(1);
    expect(axisDiff({ E: 1 }, { E: 1 }, ["E", "Z"], new Set(), true).map((d) => d.key)).toEqual(["E", "Z"]);
  });
  it("sets a unit's value through its reference photo, clamped and rounded", () => {
    const u = { key: "c", categoryId: "c", members: ["a", "b"], value: 5.2, ratingId: "r", referenceId: "b", stale: null };
    expect(valuePlacement(u, 6.04)).toEqual({ profileId: "b", value: 6 });
    expect(valuePlacement(u, 12)).toEqual({ profileId: "b", value: 10 });
    expect(valuePlacement(u, 5.2)).toBeNull();
    expect(valuePlacement({ ...u, referenceId: null }, 6)).toBeNull();
  });
});

describe("scale calibration — VP / VA only where the region matters (2026-12-24)", () => {
  it("counts an opening when the pose is there to show it or something happens at it", () => {
    expect(openingRelevant("VP", { Z: 3, VP: 2 })).toBe(true);
    expect(openingRelevant("VP", { Z: 2, VP: 2 })).toBe(false);
    expect(openingRelevant("VP", { Z: 1, VP: 2, UP: 1 })).toBe(true);
    expect(openingRelevant("VA", { Z: 2, VA: 1, UP: 2 })).toBe(false);
    expect(openingRelevant("VA", { VA: 6, UA: 3 })).toBe(true);
  });
  it("flags only a graded opening seen by the way — never another axis", () => {
    expect(openingByTheWay("VP", { Z: 2, VP: 1 })).toBe(true);
    expect(openingByTheWay("VP", { Z: 2 })).toBe(false);
    expect(openingByTheWay("VP", { Z: 4, VP: 1 })).toBe(false);
    expect(openingByTheWay("E", { Z: 0, E: 2 })).toBe(false);
  });
});
