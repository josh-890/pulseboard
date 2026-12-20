import { describe, expect, it } from "vitest";
import {
  ANSWERS, itemKey, recommend, nextRound1, nextRound2, nextRound3, round1Plan, round3Plan, tradeItemsOf, tradeRelations,
  type ScaleJudgmentView, type ScaleProfileView,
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
