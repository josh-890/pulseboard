import { describe, expect, it } from "vitest";
import { SCENARIO_IDS } from "@/lib/intensity";
import {
  columnsFor,
  directionMode,
  distinctFinalStates,
  finalStateKey,
  finalStateLabel,
  finalStatesOf,
  fixedSide,
  partnerNameFor,
  sentenceOfSide,
  sidesOpen,
  peakOf,
  sidesOfSentence,
  type LabelActlet,
} from "@/lib/intensity-participants";

describe("participants decide the column and whom with", () => {
  it("one → Solo, two → Partner, more → Group then Partner", () => {
    expect(columnsFor({ women: ["a"], men: 0 })).toEqual([SCENARIO_IDS.solo]);
    expect(columnsFor({ women: ["a", "b"], men: 0 })).toEqual([SCENARIO_IDS.partner]);
    expect(columnsFor({ women: ["a"], men: 1 })).toEqual([SCENARIO_IDS.partner]);
    expect(columnsFor({ women: ["a", "b"], men: 1 })).toEqual([SCENARIO_IDS.group, SCENARIO_IDS.partner]);
  });

  it("a man among them makes it Man", () => {
    expect(partnerNameFor({ women: ["a", "b"], men: 0 })).toBe("Woman");
    expect(partnerNameFor({ women: ["a"], men: 1 })).toBe("Man");
  });
});

describe("direction", () => {
  it("is a sentence between exactly two, one side per woman otherwise", () => {
    expect(directionMode({ women: ["a", "b"], men: 0 }, false)).toBe("none");
    expect(directionMode({ women: ["a", "b"], men: 0 }, true)).toBe("sentence");
    expect(directionMode({ women: ["a"], men: 1 }, true)).toBe("sentence");
    expect(directionMode({ women: ["a", "b", "c"], men: 0 }, true)).toBe("perWoman");
    expect(directionMode({ women: ["a"], men: 0 }, true)).toBe("perWoman");
  });

  it("turns a sentence into sides", () => {
    const two = { women: ["ada", "bel"], men: 0 };
    expect(sidesOfSentence(two, "forward")).toEqual({ ada: "giving", bel: "receiving" });
    expect(sidesOfSentence(two, "back")).toEqual({ ada: "receiving", bel: "giving" });
    expect(sidesOfSentence(two, "mutual")).toEqual({ ada: "both", bel: "both" });
    const withMan = { women: ["ada"], men: 1 };
    expect(sidesOfSentence(withMan, "forward")).toEqual({ ada: "giving" });
    expect(sidesOfSentence(withMan, "back")).toEqual({ ada: "receiving" });
  });

  it("leaves a woman with a man only the sides she can take (Cunnilingus: she receives)", () => {
    const cunnilingus = { giving: true };
    expect(sidesOpen({ women: ["ada"], men: 1 }, cunnilingus)).toEqual(["receiving"]);
    expect(fixedSide({ women: ["ada"], men: 1 }, cunnilingus)).toBe("receiving");
    expect(fixedSide({ women: ["ada"], men: 2 }, cunnilingus)).toBe("receiving");
    expect(sentenceOfSide("receiving")).toBe("back");
    // Between two women, or with another woman in it, both ways stay open
    expect(sidesOpen({ women: ["ada", "bel"], men: 0 }, cunnilingus)).toEqual(["giving", "receiving", "both"]);
    expect(fixedSide({ women: ["ada", "bel"], men: 1 }, cunnilingus)).toBeNull();
    // An act open both ways with a man is asked
    expect(fixedSide({ women: ["ada"], men: 1 }, {})).toBeNull();
  });
});

const ACTLETS: Record<string, LabelActlet> = {
  give: { id: "give", name: "giving", isSide: true },
  recv: { id: "recv", name: "receiving", isSide: true },
  man: { id: "man", name: "Man", isPartner: true },
  woman: { id: "woman", name: "Woman", isPartner: true },
  wide: { id: "wide", name: "Wide spread" },
};
const names: Record<string, string> = { ada: "Ada", bel: "Bel" };
const label = (s: Parameters<typeof finalStateLabel>[0], act = "Cunnilingus") => finalStateLabel(s, act, (id) => names[id] ?? id, (id) => ACTLETS[id]);

describe("final states", () => {
  it("reads like the tile's hover", () => {
    expect(label({ actId: "c", parts: [{ personId: "ada", actletIds: ["give", "woman"] }, { personId: "bel", actletIds: ["recv", "woman"] }] })).toBe("Ada → Bel Cunnilingus");
    expect(label({ actId: "c", parts: [{ personId: "ada", actletIds: ["recv", "man"] }] })).toBe("Man → Ada Cunnilingus");
    expect(label({ actId: "c", parts: [{ personId: "ada", actletIds: ["give", "recv", "woman"] }, { personId: "bel", actletIds: ["give", "recv", "woman"] }] })).toBe("Ada ⇄ Bel Cunnilingus");
    expect(label({ actId: "k", parts: [{ personId: "ada", actletIds: ["man"] }] }, "Kissing")).toBe("Ada + Man Kissing");
    expect(label({ actId: "s", parts: [{ personId: "ada", actletIds: ["wide"] }] }, "Showing")).toBe("Ada Showing · Wide spread");
  });

  it("groups links per photo and act, and counts each state once", () => {
    const byPhoto = finalStatesOf([
      { mediaId: "p1", personId: "ada", actId: "c", actletIds: ["give"] },
      { mediaId: "p1", personId: "bel", actId: "c", actletIds: ["recv"] },
      { mediaId: "p2", personId: "bel", actId: "c", actletIds: ["recv"] },
      { mediaId: "p2", personId: "ada", actId: "c", actletIds: ["give"] },
      { mediaId: "p2", personId: "ada", actId: "s", actletIds: [] },
    ]);
    expect(byPhoto.get("p1")).toHaveLength(1);
    expect(byPhoto.get("p2")).toHaveLength(2);
    const distinct = distinctFinalStates([...byPhoto.values()].flat());
    expect(distinct).toHaveLength(2);
    expect(finalStateKey(byPhoto.get("p1")![0]!)).toBe(finalStateKey(byPhoto.get("p2")!.find((s) => s.actId === "c")!));
  });
});

describe("the peak and its photo", () => {
  const acts: Record<string, { level: number; scenarioId: string; name: string }> = {
    show: { level: 2, scenarioId: SCENARIO_IDS.solo, name: "Showing" },
    stim: { level: 3.5, scenarioId: SCENARIO_IDS.solo, name: "Stimulation" },
  };
  const actlets: Record<string, { points: number; actId: string }> = { wide: { points: 2, actId: "show" } };
  const extras = new Map([["loc", { id: "loc", points: 1, groupId: null, isMax: false }]]);
  const run = (input: Parameters<typeof peakOf>[0]) =>
    peakOf(input, (id) => acts[id], (id) => actlets[id], (id) => (id === "aroused" ? 0.5 : 0), extras, 10);

  it("finds the highest occurrence and its photo, actlets and signs included", () => {
    const peak = run({
      acts: [
        { actId: "show", overrides: [], actletIds: ["wide"] },
        { actId: "stim", overrides: [], actletIds: [] },
      ],
      evidence: { p1: ["show"], p2: ["stim"] },
      marks: { p1: ["wide"] },
      signs: { p2: ["aroused"] },
      extraIds: [],
    });
    expect(peak).toEqual({ value: 4, actId: "show", mediaId: "p1" });
  });

  it("counts extras and names no photo for an act without one", () => {
    expect(run({ acts: [{ actId: "stim", overrides: [], actletIds: [] }], evidence: {}, marks: {}, signs: {}, extraIds: ["loc"] })).toEqual({
      value: 4.5,
      actId: "stim",
      mediaId: null,
    });
    expect(run({ acts: [], evidence: {}, marks: {}, signs: {}, extraIds: [] })).toBeNull();
  });
});
