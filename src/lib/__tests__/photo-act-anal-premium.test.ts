import { describe, expect, it } from "vitest";
import { photoActValue, type ValueAct, type ValueContext, type ValueStrand } from "@/lib/photo-act-value";
import { DEFAULT_CONNECTION_BONUS, type ContactCatalog, type ContactLike } from "@/lib/contact-value";
import type { Opening } from "@/lib/intensity-spheres";

// The anal premium per step and "the step already is the size" (scene calibration, 2026-12-09).
const contacts: ContactCatalog = {
  sites: new Map([
    ["pussy", { name: "Pussy", opening: "PUSSY" as Opening }], ["anus", { name: "Anus", opening: "ANUS" as Opening }], ["buttocks", { name: "Buttocks", opening: null }],
  ]),
  actions: new Map([["show", { name: "show", fills: false }], ["insert", { name: "insert", fills: true }]]),
  siteActions: new Map([
    ["pussy|show", { points: 0, pointsGiver: null }], ["anus|show", { points: 0, pointsGiver: null }], ["buttocks|show", { points: 0, pointsGiver: null }],
    ["pussy|insert", { points: 0, pointsGiver: null }], ["anus|insert", { points: 0, pointsGiver: null }],
  ]),
  extraOptions: new Map(),
  objectLoad: () => ({ points: 1.5, label: "Fist · Extreme" }),
  objectName: () => "Fist",
  bonus: DEFAULT_CONNECTION_BONUS,
};
const ctx: ValueContext = { cap: 9.5, fillingPoints: () => 0, contacts };
const step = (id: string, code: string, valueSelf: number, extra: { anusPoints?: number | null; includesSize?: boolean; valueReceives?: number } = {}) =>
  ({ id, code, name: code, sortOrder: 0, valueSelf, valueReceives: extra.valueReceives ?? valueSelf, valueGives: null, manBonus: 0, anusPoints: extra.anusPoints ?? null, includesSize: extra.includesSize ?? false });
const display: ValueStrand = {
  kind: "STEPS", matrix: null, modifiers: [], usesContacts: true,
  steps: [step("d4", "D4", 2, { anusPoints: 1 }), step("d7", "D7", 4, { anusPoints: null })],
};
const openings: ValueStrand = {
  kind: "STEPS", matrix: null, modifiers: [], usesContacts: true,
  steps: [step("o1", "O1", 3.5, { anusPoints: 1 }), step("o2", "O2", 6, { anusPoints: 0.5, includesSize: true })],
};
const W1 = { woman: "w1" }, M1 = { man: 1 };
const c = (actor: ContactLike["actor"], siteId: string, actionId: string, objectId: string | null = null): ContactLike => ({ actor, target: W1, siteId, actionId, objectId, extraOptionIds: [] });
const act = (stepId: string, cs: ContactLike[], abuse: ValueAct["abuse"] = null): ValueAct =>
  ({ stepId, men: [], optionIds: [], fills: [], exposure: null, details: null, mouthDeep: false, abuse, contacts: cs });
const value = (strand: ValueStrand, a: ValueAct, role: "SELF" | "RECEIVES" = "SELF") => photoActValue(strand, a, { role, contributionId: "w1", counterRole: 0 }, ctx);

describe("the anal premium per step", () => {
  it("counts where the anus in the picture is a step of its own (D4), not where the whole region is shown anyway (D7)", () => {
    expect(value(display, act("d4", [c(W1, "pussy", "show")])).value).toBe(2);
    const low = value(display, act("d4", [c(W1, "pussy", "show"), c(W1, "anus", "show")]));
    expect(low.value).toBe(3);
    expect(low.parts).toContain("anus at D4 +1");
    expect(value(display, act("d7", [c(W1, "pussy", "show"), c(W1, "anus", "show")])).value).toBe(4);
  });

  it("only a sentence at her anus counts — not the buttocks", () => {
    expect(value(display, act("d4", [c(W1, "buttocks", "show")])).value).toBe(2);
  });

  it("the abuse frame takes its own anal premium when the act touches her anus", () => {
    const frame = { value: 8, dehumanising: false, anusPoints: 0.5 };
    expect(value(openings, act("o1", [c(M1, "pussy", "insert")], frame), "RECEIVES").value).toBe(8);
    const anal = value(openings, act("o1", [c(M1, "anus", "insert")], frame), "RECEIVES");
    expect(anal.value).toBe(8.5);
    expect(anal.parts.some((p) => p.startsWith("abuse frame 8.5 (anus +0.5)"))).toBe(true);
  });
});

describe("a step that already is the size", () => {
  it("counts no load for what fills the opening (O2), while O1 does", () => {
    expect(value(openings, act("o1", [c(W1, "pussy", "insert", "fist")])).value).toBe(5);
    expect(value(openings, act("o2", [c(W1, "pussy", "insert", "fist")])).value).toBe(6);
    expect(value(openings, act("o2", [c(W1, "anus", "insert", "fist")])).value).toBe(6.5);
  });
});

describe("the abuse frame as a surcharge (2026-12-10)", () => {
  const frame = (surcharge: number) => ({ value: 6, dehumanising: false, anusPoints: null, surcharge });
  it("with 0 the frame only lifts a weak act to its level — as before", () => {
    expect(value(display, act("d4", [c(W1, "pussy", "show")], frame(0))).value).toBe(6);
  });
  it("lifts a weak act to the frame; the surcharge does not matter below it", () => {
    expect(value(display, act("d4", [c(W1, "pussy", "show")], frame(0.8))).value).toBe(6); // 2 + 0.8 < 6
  });
  it("adds on top of a strong act — tied-up sex above sex", () => {
    const strong = value(openings, act("o2", [c(W1, "pussy", "insert", "fist")], frame(0.8))); // the act alone: 6
    expect(strong.value).toBe(6.8);
    expect(strong.parts).toContain("frame surcharge +0.8");
  });
  it("never above the cap", () => {
    expect(value(openings, act("o2", [c(W1, "anus", "insert", "fist")], { value: 9, dehumanising: false, surcharge: 4 })).value).toBe(9.5);
  });
});
