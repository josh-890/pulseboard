import { describe, expect, it } from "vitest";
import { photoActValue, type DescriptionPoints, type ValueAct, type ValueContext, type ValueStrand } from "@/lib/photo-act-value";

// The scene description's parts of a value (S2b, 2026-12-14, decided with the user): focus (not for the giver),
// aroused (+0.5 on Show / Nähe / On the body / Openings, every role), mood (in its strands, at its steps), public
// (every role) — added like signs and extras, before the cap.
const step = (id: string, code: string) => ({ id, code, name: code, sortOrder: 0, valueSelf: 2, valueReceives: 3, valueGives: 1, manBonus: 0, bothAllowed: false, needsOthers: false });
const strand = (name: string): ValueStrand => ({ id: name, name, kind: "STEPS", matrix: null, steps: [step("o1", "O1"), step("o2", "O2")], modifiers: [] });
const description: DescriptionPoints = {
  mood: (moodId, strandId, stepId) => (moodId === "experimenting" && strandId === "Openings" && stepId !== "o2" ? { name: "experimenting", points: 1.1 } : null),
  focus: (siteId) => (siteId === "anus" ? { name: "Anus", points: 0.5 } : null),
  public: (id) => (id === "risk" ? { name: "Risk of being seen", points: 1 } : null),
};
const ctx: ValueContext = { cap: 9.5, fillingPoints: () => 0, description };
const act = (o: Partial<ValueAct> = {}): ValueAct => ({ stepId: "o1", men: [], optionIds: [], fills: [], exposure: null, details: null, abuse: null, mouthDeep: false, ...o });
const v = (s: string, a: ValueAct, who: Parameters<typeof photoActValue>[2]) => photoActValue(strand(s), a, who, ctx);

describe("the description's parts of a value", () => {
  it("aroused: +0.5 in the four strands, every role; nothing in Oral", () => {
    expect(v("Openings", act(), { role: "SELF", counterRole: 0, aroused: true }).value).toBe(2.5);
    expect(v("Openings", act(), { role: "GIVES", counterRole: 1, aroused: true }).value).toBe(1.5);
    expect(v("Oral", act(), { role: "RECEIVES", counterRole: 1, aroused: true }).value).toBe(3);
  });
  it("mood: its points in its strand, only at its steps", () => {
    expect(v("Openings", act(), { role: "SELF", counterRole: 0, moodId: "experimenting" })).toMatchObject({ value: 3.1, parts: expect.arrayContaining(["experimenting +1.1"]) });
    expect(v("Openings", act({ stepId: "o2" }), { role: "SELF", counterRole: 0, moodId: "experimenting" }).value).toBe(2);
    expect(v("On the body", act(), { role: "SELF", counterRole: 0, moodId: "experimenting" }).value).toBe(2);
  });
  it("focus: her port's value, not for the giver, not for another woman", () => {
    const focused = act({ focus: { contributionId: "w1", siteId: "anus" } });
    expect(v("Openings", focused, { role: "RECEIVES", counterRole: 1, contributionId: "w1" }).value).toBe(3.5);
    expect(v("Openings", focused, { role: "GIVES", counterRole: 1, contributionId: "w1" }).value).toBe(1);
    expect(v("Openings", focused, { role: "RECEIVES", counterRole: 1, contributionId: "w2" }).value).toBe(3);
  });
  it("public: its grade's points, every role; nothing without one", () => {
    expect(v("Oral", act({ publicId: "risk" }), { role: "GIVES", counterRole: 1 })).toMatchObject({ value: 2, parts: expect.arrayContaining(["Risk of being seen +1"]) });
    expect(v("Oral", act(), { role: "GIVES", counterRole: 1 }).value).toBe(1);
  });
});
