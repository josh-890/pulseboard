import { describe, expect, it } from "vitest";
import type { ScaleJudgmentView } from "@/lib/scale-calibration";
import { findIssues, newIssues, openIssues } from "@/lib/scale-issues";

let n = 0;
/** heavier → lighter, how much (0 barely · 1 clearly · 2 much); `equal` makes it a tie */
const j = (heavier: string, lighter: string, strength = 1, opts: { equal?: boolean; repeatOfId?: string; id?: string; swap?: boolean } = {}): ScaleJudgmentView => {
  const [l, r] = opts.swap ? [lighter, heavier] : [heavier, lighter];
  return { id: opts.id ?? `j${n++}`, round: opts.repeatOfId ? 3 : 1, leftProfileId: l, rightProfileId: r,
    choice: opts.equal ? 0 : opts.swap ? 1 : -1, strength: opts.equal ? null : strength, repeatOfId: opts.repeatOfId ?? null };
};
const all = () => true;

describe("scale issues", () => {
  it("finds a circle of three, whichever side each pair was shown on", () => {
    const is = findIssues([j("a", "b"), j("b", "c", 1, { swap: true }), j("c", "a")], all);
    expect(is.filter((i) => i.kind === "CYCLE")).toHaveLength(1);
    const c = is.find((i) => i.kind === "CYCLE")!;
    expect(c.profileIds).toHaveLength(3);
    expect(c.judgmentIds).toHaveLength(3);
  });

  it("finds a circle of four where the diagonals were not asked", () => {
    const is = findIssues([j("a", "b"), j("b", "c"), j("c", "d"), j("d", "a")], all);
    expect(is.find((i) => i.kind === "CYCLE")?.profileIds).toHaveLength(4);
  });

  it("an equal answer breaks the circle; a consistent order has none", () => {
    expect(findIssues([j("a", "b"), j("b", "c"), j("c", "a", 1, { equal: true })], all).filter((i) => i.kind === "CYCLE")).toHaveLength(0);
    expect(findIssues([j("a", "b"), j("b", "c"), j("a", "c", 2)], all)).toHaveLength(0);
  });

  it("a repeat pointing the other way", () => {
    const first = j("a", "b", 1, { id: "f" });
    expect(findIssues([first, j("a", "b", 0, { repeatOfId: "f", swap: true })], all)).toHaveLength(0);
    const is = findIssues([first, j("b", "a", 0, { repeatOfId: "f", swap: true })], all);
    expect(is.map((i) => [i.kind, i.key])).toEqual([["REPEAT", "f"]]);
  });

  it("strength: much, much, but barely", () => {
    const is = findIssues([j("a", "b", 2), j("b", "c", 2), j("a", "c", 0)], all);
    expect(is.map((i) => i.kind)).toEqual(["STRENGTH"]);
    expect(is[0]!.expected).toBe(3);
    // clearly, barely, clearly — fits
    expect(findIssues([j("a", "b", 1), j("b", "c", 0), j("a", "c", 1)], all)).toHaveLength(0);
  });

  it("marked intended → no longer open; new issues are those an answer just made", () => {
    const before = findIssues([j("a", "b"), j("b", "c")], all);
    const after = findIssues([j("a", "b"), j("b", "c"), j("c", "a")], all);
    const made = newIssues(before, after);
    expect(made).toHaveLength(1);
    expect(openIssues(after, new Set([`CYCLE:${made[0]!.key}`]))).toHaveLength(0);
  });
});
