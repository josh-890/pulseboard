import { describe, expect, it } from "vitest";
import { sessionSlots, type SlotAct } from "@/components/intensity/rating-card/rating-card-model";

// The quick picks a session opens with (2026-12-08): the acts already set in it, one per distinct state.

const act = (woman: string, stepId: string, at: number): SlotAct => ({
  strandId: "strand", stepId, exposure: null, details: null, abuseStepId: null, dehumanising: false, mouthDeep: false,
  participants: [{ contributionId: woman, role: "SELF", placeStepId: null, options: [] }],
  men: [], options: [], fills: [], objectId: null,
  createdAt: new Date(Date.UTC(2026, 11, 1, 0, at)),
});

describe("sessionSlots", () => {
  it("one pick per distinct act, in the order first set", () => {
    const slots = sessionSlots([act("a", "s1", 1), act("b", "s1", 2), act("a", "s1", 3), act("a", "s2", 4)]);
    expect(slots.map((s) => [s.state.women, s.state.stepId])).toEqual([[["a"], "s1"], [["b"], "s1"], [["a"], "s2"]]);
  });

  it("at most 9 — the most recently set ones keep their places", () => {
    const acts = Array.from({ length: 12 }, (_, i) => act("a", `s${i}`, i));
    acts.push(act("a", "s0", 20)); // s0 set again lately
    const steps = sessionSlots(acts).map((s) => s.state.stepId);
    expect(steps).toEqual(["s0", "s4", "s5", "s6", "s7", "s8", "s9", "s10", "s11"]);
  });

  it("no acts, no picks", () => {
    expect(sessionSlots([])).toEqual([]);
  });
});
