import { describe, expect, it } from "vitest";
import { describeCondition, describeSteps, modifierApplies, parseConditions, withoutOptions, type ModifierCondition } from "@/lib/modifier-conditions";

const ctx = (p: Partial<{ stepId: string | null; chosen: string[]; filled: ("PUSSY" | "ANUS" | "MOUTH")[]; men: number }> = {}) => ({
  stepId: p.stepId ?? null, chosen: new Set(p.chosen ?? []), filled: new Set(p.filled ?? []), men: p.men ?? 0,
});

describe("modifier conditions", () => {
  // Throat: on O1 and O2, with Region Mouth, with a man
  const throat = { stepIds: ["o1", "o2"], conditions: [{ kind: "option", modifierId: "region", optionIds: ["mouth"] }, { kind: "man" }] as ModifierCondition[] };

  it("every condition must hold; within one, any value will do", () => {
    expect(modifierApplies(throat, ctx({ stepId: "o1", chosen: ["mouth"], men: 1 }))).toBe(true);
    expect(modifierApplies(throat, ctx({ stepId: "o3", chosen: ["mouth"], men: 1 }))).toBe(false); // not on O3
    expect(modifierApplies(throat, ctx({ stepId: "o1", chosen: ["anus"], men: 1 }))).toBe(false); // not Mouth
    expect(modifierApplies(throat, ctx({ stepId: "o1", chosen: ["mouth"] }))).toBe(false); // no man
    const either = { stepIds: [], conditions: [{ kind: "option", modifierId: "region", optionIds: ["mouth", "anus"] }] as ModifierCondition[] };
    expect(modifierApplies(either, ctx({ chosen: ["anus"] }))).toBe(true);
  });

  it("no steps = all steps; no step on the act (Penetration) passes the step test", () => {
    expect(modifierApplies({ stepIds: [], conditions: [] }, ctx({ stepId: "x" }))).toBe(true);
    expect(modifierApplies({ stepIds: ["a"], conditions: [] }, ctx({ stepId: null }))).toBe(true);
    const focus = { stepIds: [], conditions: [{ kind: "opening", openings: ["ANUS"] }] as ModifierCondition[] };
    expect(modifierApplies(focus, ctx({ filled: ["PUSSY"] }))).toBe(false);
    expect(modifierApplies(focus, ctx({ filled: ["PUSSY", "ANUS"] }))).toBe(true);
  });

  it("a sentence at one of her sites (2026-12-09): Anal focus on a strand that reads sentences", () => {
    const focus = { stepIds: [], conditions: [{ kind: "site", siteIds: ["anus"] }] as ModifierCondition[] };
    expect(modifierApplies(focus, { ...ctx(), sites: new Set(["pussy"]) })).toBe(false);
    expect(modifierApplies(focus, { ...ctx(), sites: new Set(["pussy", "anus"]) })).toBe(true);
    expect(parseConditions([{ kind: "site", siteIds: ["anus", 1] }])).toEqual([{ kind: "site", siteIds: ["anus"] }]);
    expect(describeCondition({ kind: "site", siteIds: ["anus"] }, () => undefined, () => "Anus")).toBe("with a sentence at anus");
  });

  it("reads stored lists, dropping what is malformed", () => {
    expect(parseConditions([{ kind: "option", modifierId: "r", optionIds: ["a", 3] }, { kind: "opening", openings: ["ANUS", "EAR"] }, { kind: "man" }, { kind: "?" }, null]))
      .toEqual([{ kind: "option", modifierId: "r", optionIds: ["a"] }, { kind: "opening", openings: ["ANUS"] }, { kind: "man" }]);
    expect(parseConditions("x")).toEqual([]);
  });

  it("describes steps as runs and conditions in words", () => {
    const steps = ["D1", "D2", "D3", "D4", "D5"].map((code) => ({ id: code.toLowerCase(), code }));
    expect(describeSteps([], steps)).toBeNull();
    expect(describeSteps(["d4"], steps)).toBe("only D4");
    expect(describeSteps(["d1", "d2", "d3"], steps)).toBe("D1–D3");
    expect(describeSteps(["d2", "d3", "d5"], steps)).toBe("D2, D3, D5");
    expect(describeCondition({ kind: "option", modifierId: "r", optionIds: ["m", "a"] }, (id) => ({ m: "Mouth", a: "Anus" })[id])).toBe("with Mouth or Anus");
    expect(describeCondition({ kind: "opening", openings: ["ANUS"] }, () => undefined)).toBe("with the anus filled");
  });

  it("drops deleted options, moves an option to its replacement", () => {
    const c: ModifierCondition[] = [{ kind: "option", modifierId: "r", optionIds: ["a", "b"] }, { kind: "man" }];
    expect(withoutOptions(c, new Set(["a"]))).toEqual([{ kind: "option", modifierId: "r", optionIds: ["b"] }, { kind: "man" }]);
    expect(withoutOptions(c, new Set(["a", "b"]))).toEqual([{ kind: "man" }]);
    expect(withoutOptions(c, new Set(["a"]), { from: "a", to: "z" })).toEqual([{ kind: "option", modifierId: "r", optionIds: ["z", "b"] }, { kind: "man" }]);
  });
});
