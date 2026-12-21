import { describe, expect, it } from "vitest";
import type { ScaleJudgmentView, ScaleProfileView } from "@/lib/scale-calibration";
import {
  anchorMap, boundedLeastSquares, circularTriads, fitDirect, fitProfiles, fitProfilesSaturating, profileModel, profileValue, rarityLogit,
  repeatAgreement, saturatedValue, scoreOf, spearman,
} from "@/lib/scale-fit";

let n = 0;
const j = (l: string, r: string, choice: number, strength: number | null = 1, round = 1, repeatOfId: string | null = null, id = `j${n++}`): ScaleJudgmentView =>
  ({ id, round, leftProfileId: l, rightProfileId: r, choice, strength: choice ? strength : null, repeatOfId });
const p = (id: string, levels: Record<string, number>, kind: ScaleProfileView["kind"] = "BOUNDARY"): ScaleProfileView => ({ id, kind, label: id, vignette: null, sortOrder: 0, levels });

describe("scale fit", () => {
  it("scores the seven answers from the left side", () => {
    expect([scoreOf({ choice: -1, strength: 2 }), scoreOf({ choice: -1, strength: 0 }), scoreOf({ choice: 0, strength: null }), scoreOf({ choice: 1, strength: 1 })]).toEqual([3, 1, 0, -2]);
  });

  it("bounded least squares keeps the bounded unknowns at or above 0", () => {
    // x0 − x1 ≈ −2 with both ≥ 0, x1 ≈ 2 → x0 = 0, x1 = 2
    const x = boundedLeastSquares([[1, -1], [0, 1]], [-2, 2], [true, true]);
    expect(x[0]).toBeCloseTo(0, 4);
    expect(x[1]).toBeCloseTo(2, 4);
  });

  it("the direct fit recovers distances from graded answers", () => {
    // truth: a 0, b 1, c 3
    const fit = fitDirect([j("b", "a", -1, 0), j("c", "b", -1, 1), j("c", "a", -1, 2)], () => true);
    const at = (x: string) => fit.position.get(x)!;
    expect(at("b") - at("a")).toBeCloseTo(1, 1);
    expect(at("c") - at("b")).toBeCloseTo(2, 1);
  });

  it("the profile model: increments per level, combinations as one item, values as sums", () => {
    const model = profileModel(new Map([["S", 2], ["W", 2], ["G", 4], ["X", 4]]), [[2, 2], [3, 3]]);
    expect(model.params).toEqual(["S:1", "S:2", "W:1", "W:2", "G:2+X:2", "G:3+X:3"]);
    // a profile at urine in the mouth (G3 X3) takes that combination; urine on her (G2 X3) the semen-on-her one
    expect(model.rowOf(p("x", { G: 3, X: 3, S: 2 }))).toEqual([1, 1, 0, 0, 0, 1]);
    expect(model.rowOf(p("y", { G: 2, X: 3 }))).toEqual([0, 0, 0, 0, 1, 0]);
    // truth: S1 1, S2 +1, W1 2, W2 +2
    const profiles = new Map([p("s1", { S: 1 }), p("s2", { S: 2 }), p("w1", { W: 1 }), p("w2", { W: 2 }), p("zero", { S: 0, W: 0 }, "ANCHOR")].map((x) => [x.id, x]));
    const js = [j("w1", "s1", -1, 0), j("w2", "s2", -1, 1), j("s2", "zero", -1, 1), j("w1", "s2", 0), j("w2", "w1", -1, 1)];
    const w = fitProfiles(model, profiles, js);
    const v = (id: string) => profileValue(model, w, profiles.get(id)!);
    expect(v("zero")).toBe(0);
    expect(v("w2")).toBeGreaterThan(v("w1"));
    expect(v("w1")).toBeGreaterThan(v("s1"));
    expect([...w.values()].every((x) => x >= 0)).toBe(true);
  });

  it("an expert anchor holds a profile at its value relative to the top, the rest follows the judgments", () => {
    const model = profileModel(new Map([["S", 1], ["W", 1], ["A", 1]]), []);
    const profiles = new Map([p("s", { S: 1 }), p("w", { W: 1 }), p("top", { A: 1 })].map((x) => [x.id, x]));
    // judged: top much heavier than w, w clearly heavier than s
    const js = [j("top", "w", -1, 2), j("w", "s", -1, 1)];
    const free = fitProfiles(model, profiles, js);
    const v = (w: Map<string, number>, id: string) => (profileValue(model, w, profiles.get(id)!) / profileValue(model, w, profiles.get("top")!)) * 10;
    expect(v(free, "w")).toBeLessThan(8);
    const pinned = fitProfiles(model, profiles, js, [{ profile: profiles.get("w")!, value: 9 }], profiles.get("top"));
    expect(v(pinned, "w")).toBeCloseTo(9, 1);
    expect(v(pinned, "s")).toBeLessThan(v(pinned, "w"));
  });

  it("a nominal attribute gets one weight per category, counted alone (2026-12-21)", () => {
    const model = profileModel(new Map([["H", 3], ["S", 2]]), [], ["G", "X"], new Set(["H"]));
    expect(model.params).toEqual(["H:1", "H:2", "H:3", "S:1", "S:2"]);
    expect(model.rowOf(p("h3", { H: 3, S: 2 }))).toEqual([0, 0, 1, 1, 1]);
  });

  it("the saturating fit keeps the order and stays below its asymptote (2026-12-21)", () => {
    // truth: v = 6 · (1 − e^(−s)); a 0.3, b 0.8, a+b 1.1, top 2.5
    const truth = { a: 0.3, b: 0.8, ab: 1.1, top: 2.5, zero: 0 };
    const v = (k: keyof typeof truth) => 6 * (1 - Math.exp(-truth[k]));
    const model = profileModel(new Map([["A", 1], ["B", 1], ["T", 1]]), []);
    const profiles = new Map([p("a", { A: 1 }), p("b", { B: 1 }), p("ab", { A: 1, B: 1 }), p("top", { T: 1 }), p("zero", {}, "ANCHOR")].map((x) => [x.id, x]));
    const ids = ["a", "b", "ab", "top", "zero"] as const;
    const js: ScaleJudgmentView[] = [];
    for (const x of ids) for (const y of ids) if (x < y) {
      const d = v(x) - v(y);
      // a graded answer, as on the bar: rounded to a step, capped at much (3)
      const s = Math.max(-3, Math.min(3, Math.round(d)));
      js.push(j(x, y, s > 0 ? -1 : s < 0 ? 1 : 0, s ? Math.abs(s) - 1 : null));
    }
    const fit = fitProfilesSaturating(model, profiles, js);
    const val = (id: string) => saturatedValue(model, fit, profiles.get(id)!);
    expect(val("zero")).toBe(0);
    expect(val("top")).toBeGreaterThan(val("ab"));
    expect(val("ab")).toBeGreaterThan(val("b"));
    expect(val("b")).toBeGreaterThan(val("a"));
    expect(val("ab")).toBeLessThan(val("a") + val("b"));
    expect(val("top")).toBeLessThan(fit.c);
  });

  it("anchors 0 and 10", () => {
    const m = anchorMap(2, 6);
    expect([m(2), m(4), m(6)]).toEqual([0, 5, 10]);
  });

  it("counts circular triads among fully judged triples", () => {
    expect(circularTriads([j("a", "b", -1), j("b", "c", -1), j("c", "a", -1)], () => true)).toEqual({ triads: 1, triples: 1 });
    expect(circularTriads([j("a", "b", -1), j("b", "c", -1), j("a", "c", -1)], () => true)).toEqual({ triads: 0, triples: 1 });
  });

  it("compares a mirrored repeat with its first answer", () => {
    const first = j("a", "b", -1, 1, 1, null, "f");
    const again = j("b", "a", 1, 0, 3, "f", "r");
    expect(repeatAgreement([first, again])).toEqual({ pairs: 1, sameDirection: 1, meanAbsDiff: 1 });
  });

  it("rank correlation and rarity", () => {
    expect(spearman([1, 2, 3], [10, 20, 30])).toBe(1);
    expect(spearman([1, 2, 3], [3, 2, 1])).toBe(-1);
    expect(rarityLogit(10, 100)).toBeCloseTo(Math.log(9), 6);
    expect(rarityLogit(0, 100)).toBeGreaterThan(rarityLogit(1, 100) - 1e-9);
  });
});
