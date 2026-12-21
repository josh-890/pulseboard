import { describe, expect, it } from "vitest";
import {
  ANSWERS, currentPlacements, itemKey, recommend, nextRound1, nextRound2, nextRound3, nextRound4, round1Plan, round3Plan, round4Plan, tradeItemsOf, tradeRelations,
  type ScaleJudgmentView, type ScaleProfileView, type ScaleRatingView,
} from "@/lib/scale-calibration";

const boundaries: ScaleProfileView[] = Array.from({ length: 14 }, (_, i) => ({ id: `b${i}`, kind: "BOUNDARY", label: `B${i}`, vignette: null, sortOrder: i + 1, levels: {} }));
const zero: ScaleProfileView = { id: "a0", kind: "ANCHOR", label: "Anchor 0", vignette: null, sortOrder: 0, levels: {} };
const synth = (levels: Record<string, number>): ScaleProfileView => ({ id: `p-${itemKey(levels)}`, kind: "SYNTHETIC", label: "", vignette: null, sortOrder: 0, levels });
/** one synthetic profile per level above 0 of each attribute */
const singles = (spec: [string, number][]) => spec.flatMap(([k, n]) => Array.from({ length: n - 1 }, (_, i) => synth({ [k]: i + 1 })));
const j = (id: string, round: number, l: string, r: string, choice: number, repeatOfId: string | null = null): ScaleJudgmentView => ({ id, round, leftProfileId: l, rightProfileId: r, choice, strength: choice ? 1 : null, repeatOfId });

describe("scale calibration — the pairs", () => {
  it("round 1 plans 45 distinct pairs for 14 boundaries, connected, stable over reloads", () => {
    const plan = round1Plan([zero, ...boundaries], "v1");
    expect(plan).toHaveLength(45);
    expect(new Set(plan.map((p) => [p.leftId, p.rightId].sort().join("|"))).size).toBe(45);
    expect(plan.every((p) => p.leftId !== "a0" && p.rightId !== "a0")).toBe(true);
    expect(round1Plan([zero, ...boundaries], "v1")).toEqual(plan);
    // every boundary takes part in at least 3 pairs
    for (const b of boundaries) expect(plan.filter((p) => p.leftId === b.id || p.rightId === b.id).length).toBeGreaterThanOrEqual(3);
  });

  it("round 1 goes on with the first pair not judged, whichever side it was judged on", () => {
    const plan = round1Plan(boundaries, "v1");
    const first = plan[0]!;
    expect(nextRound1(plan, [])).toEqual(first);
    expect(nextRound1(plan, [j("x", 1, first.rightId, first.leftId, 1)])).toEqual(plan[1]);
  });

  it("round 2 never asks within one attribute and skips what follows from earlier answers", () => {
    const { items } = tradeItemsOf(singles([["S", 4], ["W", 4], ["D", 3]]));
    expect(items.map((i) => i.key)).toEqual(["S:1", "S:2", "S:3", "W:1", "W:2", "W:3", "D:1", "D:2"]);
    const start = nextRound2(items, [], "v1");
    expect(Object.keys(start.next!.a.levels)).not.toEqual(Object.keys(start.next!.b.levels));
    expect(start.open).toBe(3 * 3 + 3 * 2 + 3 * 2);
    // W:1 ≥ S:3 settles every S level against every W level
    const after = nextRound2(items, [{ heavier: "W:1", lighter: "S:3", equal: false }], "v1");
    expect(after.open).toBe(start.open - 9);
  });

  it("round 2 ends when the order is complete", () => {
    const { items } = tradeItemsOf(singles([["S", 2], ["W", 2]]));
    const done = nextRound2(items, [{ heavier: "S:1", lighter: "W:1", equal: false }], "v1");
    expect(done.next).toBeNull();
    expect(done.open).toBe(0);
  });

  it("a combination (where × what) is one item: dominance orders it, everything else is asked", () => {
    const combos = [[2, 2], [3, 2], [2, 3], [3, 3]].map(([g, x]) => synth({ G: g!, X: x!, S: 0 }));
    const { items, itemOf } = tradeItemsOf(combos);
    expect(items.map((i) => i.key)).toEqual(["G:2+X:2", "G:3+X:2", "G:2+X:3", "G:3+X:3"]);
    expect(itemOf.get("p-G:2+X:2")).toBe("G:2+X:2");
    // semen in the mouth vs urine on her: not ordered by dominance — the one open pair
    const st = nextRound2(items, [], "v1");
    expect(st.open).toBe(1);
    expect([st.next!.a.key, st.next!.b.key].sort()).toEqual(["G:2+X:3", "G:3+X:2"]);
  });

  it("reads round-2 judgments as trade-offs, an equal one both ways", () => {
    const itemOf = new Map([["p1", "S:1"], ["p2", "W:1"]]);
    expect(tradeRelations([j("x", 2, "p1", "p2", 1), j("y", 2, "p1", "p2", 0)], itemOf)).toEqual([
      { heavier: "W:1", lighter: "S:1", equal: false },
      { heavier: "S:1", lighter: "W:1", equal: true },
    ]);
  });

  it("round 3: the zero anchor against the three lowest, then earlier judgments mirrored", () => {
    const js = [j("r1", 1, "b1", "b2", -1), j("r2", 2, "s1", "s2", 1)];
    const plan = round3Plan([zero, ...boundaries], js, "v1");
    expect(plan.slice(0, 3).every((p) => [p.leftId, p.rightId].includes("a0"))).toBe(true);
    expect(plan.slice(3)).toEqual(expect.arrayContaining([
      { round: 3, leftId: "b2", rightId: "b1", repeatOfId: "r1" },
      { round: 3, leftId: "s2", rightId: "s1", repeatOfId: "r2" },
    ]));
    const answered = [...js, j("x", 3, "b2", "b1", 1, "r1")];
    expect(plan.filter((p) => p !== nextRound3(plan, answered) && p.repeatOfId === "r1")).toHaveLength(1);
    expect(nextRound3(plan, answered)?.repeatOfId).not.toBe("r1");
  });

  it("round 2 never orders the categories of a nominal attribute by dominance (2026-12-21)", () => {
    const { items } = tradeItemsOf(singles([["H", 4], ["S", 2]]));
    // ordinal: H:3 ≥ H:2 ≥ H:1 follow → only H × S open; nominal: the H categories are asked among themselves too
    expect(nextRound2(items, [], "v2").open).toBe(3);
    expect(nextRound2(items, [], "v2", new Set(["H"])).open).toBe(3 + 3);
  });

  it("round 3 keeps a repeat once answered, even when the judgments carry new ids (2026-12-21)", () => {
    const r1 = Array.from({ length: 10 }, (_, i) => j(`r1-${i}`, 1, `b${i}`, `b${i + 1}`, -1));
    const plan = round3Plan([zero, ...boundaries], r1, "v2");
    const repeats = plan.filter((p) => p.repeatOfId);
    expect(repeats).toHaveLength(6);
    // answer one repeat, then add more round-1 judgments: the answered one stays, 5 are drawn
    const answered = repeats[0]!.repeatOfId!;
    const more = [...r1, j("rep", 3, "x", "y", 1, answered), ...Array.from({ length: 20 }, (_, i) => j(`late-${i}`, 1, `b${i % 13}`, `b${(i % 13) + 1}`, 1))];
    const again = round3Plan([zero, ...boundaries], more, "v2").filter((p) => p.repeatOfId);
    expect(again).toHaveLength(6);
    expect(again.map((p) => p.repeatOfId)).toContain(answered);
  });

  it("round 4 places every photo once, then repeats up to 6, an answered repeat staying (2026-12-21)", () => {
    const placed: ScaleProfileView[] = Array.from({ length: 8 }, (_, i) => ({ id: `ph${i}`, kind: "PLACED", label: `P${i}`, vignette: null, sortOrder: i, levels: {} }));
    const plan0 = round4Plan([zero, ...placed], [], "v2");
    expect(plan0).toHaveLength(8);
    expect(round4Plan([zero, ...placed], [], "v2")).toEqual(plan0);
    const rated: ScaleRatingView[] = plan0.map((s, i) => ({ id: `r${i}`, profileId: s.profileId, value: i, repeatOfId: null, categoryId: null }));
    const plan = round4Plan([zero, ...placed], rated, "v2");
    expect(plan.filter((s) => s.repeatOfId)).toHaveLength(6);
    const first = nextRound4(plan, rated)!;
    expect(first.repeatOfId).not.toBeNull();
    const after = [...rated, { id: "rep", profileId: first.profileId, value: 3, repeatOfId: first.repeatOfId, categoryId: null }];
    expect(round4Plan([zero, ...placed], after, "v2").filter((s) => s.repeatOfId).map((s) => s.repeatOfId)).toContain(first.repeatOfId);
    expect(nextRound4(round4Plan([zero, ...placed], after, "v2"), after)!.repeatOfId).not.toBe(first.repeatOfId);
  });

  it("round 4: a correction replaces a photo's value — the latest first placement counts, repeats wait for every photo", () => {
    const placed: ScaleProfileView[] = Array.from({ length: 3 }, (_, i) => ({ id: `ph${i}`, kind: "PLACED", label: `P${i}`, vignette: null, sortOrder: i, levels: {} }));
    const r: ScaleRatingView[] = [
      { id: "a", profileId: "ph0", value: 2, repeatOfId: null, categoryId: null },
      { id: "b", profileId: "ph1", value: 4, repeatOfId: null, categoryId: null },
      { id: "c", profileId: "ph0", value: 3, repeatOfId: null, categoryId: null },
    ];
    expect([...currentPlacements(r).entries()].map(([p, x]) => `${p}=${x.value}`)).toEqual(["ph0=3", "ph1=4"]);
    // two photos of three placed (one twice) — no repeats yet
    expect(round4Plan([zero, ...placed], r, "v2").filter((s) => s.repeatOfId)).toHaveLength(0);
    const all = [...r, { id: "d", profileId: "ph2", value: 5, repeatOfId: null, categoryId: null }];
    const reps = round4Plan([zero, ...placed], all, "v2").filter((s) => s.repeatOfId);
    expect(reps).toHaveLength(3);
    expect(reps.map((s) => s.repeatOfId)).not.toContain("a");
  });

  it("recommends from the two priors: equal · barely · clearly · much, towards the heavier side", () => {
    expect(recommend(3, 3.2)).toBe(3);
    expect(ANSWERS[recommend(4, 3.2)!]).toMatchObject({ choice: -1, strength: 0 });
    expect(ANSWERS[recommend(3.9, 6.1)!]).toMatchObject({ choice: 1, strength: 1 });
    expect(ANSWERS[recommend(10, 1)!]).toMatchObject({ choice: -1, strength: 2 });
    expect(recommend(null, 2)).toBeNull();
  });

  it("the bar's seven answers are symmetric", () => {
    expect(ANSWERS.map((a) => a.choice)).toEqual([-1, -1, -1, 0, 1, 1, 1]);
    expect(ANSWERS.map((a) => a.strength)).toEqual([2, 1, 0, null, 0, 1, 2]);
  });
});
