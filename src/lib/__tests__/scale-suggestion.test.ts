import { describe, expect, it } from "vitest";
import { buildSuggestionFit, suggest, type SuggestionFit } from "@/lib/scale-suggestion";
import type { ScaleProfileView } from "@/lib/scale-calibration";

// a hand-made fit: VP 1 adds 0.2, VP 2 adds 0.3 more; Z weighs nothing yet; Control (A 1) sits at s = 2
const fit: SuggestionFit = {
  weights: { "VP:1": 0.2, "VP:2": 0.3, "Z:1": 0, "A:1": 2, "G:1+X:1": 0.4 },
  c: 10, top: 10 * (1 - Math.exp(-2)), levelsMax: { VP: 2, Z: 1, A: 1, G: 1, X: 1 }, nominal: [], combos: [[1, 1]], rms: 1, points: 3, judgments: 5,
};
const at = (s: number) => Math.round(((10 * (1 - Math.exp(-s))) / fit.top) * 100) / 10;

describe("the suggested value (2026-12-27)", () => {
  it("evaluates the saturating model for the levels set, with each level alone and a band of ± the model's miss", () => {
    const s = suggest(fit, { VP: 2, Z: 1 })!;
    expect(s.value).toBe(at(0.5));
    expect(s.low).toBe(Math.round((at(0.5) - 1) * 10) / 10);
    expect(s.high).toBe(Math.round((at(0.5) + 1) * 10) / 10);
    expect(s.parts.map((p) => [p.key, p.open])).toEqual([["VP", false], ["Z", true]]);
    expect(s.parts[0]!.alone).toBe(at(0.5));
  });
  it("nothing set → no suggestion; G × X counts as one part; the band stays on 0 … 10", () => {
    expect(suggest(fit, { VP: 0 })).toBeNull();
    const s = suggest(fit, { G: 1, X: 1, A: 1 })!;
    expect(s.parts.map((p) => p.key)).toEqual(["A", "G×X"]);
    expect(s.high).toBeLessThanOrEqual(10);
  });
  it("no model without judgments or without the Control boundary", () => {
    const p = (id: string, kind: ScaleProfileView["kind"], label: string, levels: Record<string, number>): ScaleProfileView => ({ id, kind, label, vignette: null, sortOrder: 0, levels });
    const attributes = [{ key: "A", nominal: false, levels: [{ ordinal: 0 }, { ordinal: 1 }] }];
    const judgment = { id: "j", round: 1, leftProfileId: "a", rightProfileId: "b", choice: -1, strength: 2, repeatOfId: null };
    expect(buildSuggestionFit({ attributes, profiles: [p("a", "BOUNDARY", "Control", { A: 1 })], judgments: [], units: [], ratings: [] })).toBeNull();
    expect(buildSuggestionFit({ attributes, profiles: [p("a", "BOUNDARY", "Other", { A: 1 }), p("b", "ANCHOR", "Anchor 0", {})], judgments: [judgment], units: [], ratings: [] })).toBeNull();
    const ok = buildSuggestionFit({ attributes, profiles: [p("a", "BOUNDARY", "Control", { A: 1 }), p("b", "ANCHOR", "Anchor 0", {})], judgments: [judgment], units: [], ratings: [], iterations: 200 });
    expect(ok?.top).toBeGreaterThan(0);
    expect(suggest(ok!, { A: 1 })!.value).toBe(10);
  });
});
