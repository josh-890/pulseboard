import { describe, expect, it } from "vitest";
import { contactLike, normalise, sideOf, stateKey, toInput, type CardState } from "@/components/intensity/rating-card/rating-card-model";
import type { SpheresCatalog, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import { DEFAULT_CONNECTION_BONUS } from "@/lib/contact-value";
import { DEFAULT_OBJECT_SCALE } from "@/lib/intensity-objects";

// The card with sentences (contact model, slice 2): pure state rules, no database.
const pen: SpheresStrand = {
  id: "pen", sphere: "SEXUAL", name: "Penetration", hint: null, kind: "OPENINGS", matrix: null, matrixDefault: { exposure: 1, details: 3 }, exposureAnchors: null,
  limits: { minWomen: 1, maxWomen: null, minMen: null, minOthers: 1 }, objectPicker: false, anusPoints: 1.5, usesContacts: true,
  steps: [{ id: "pe", code: "Pe", name: "Penetration", description: null, sortOrder: 0, valueSelf: null, valueReceives: 5.5, valueGives: 4.5, manBonus: 0, bothAllowed: false, needsOthers: true, boundaryId: null, boundary: null }],
  modifiers: [],
};
const cat = {
  strands: [pen], fillings: [], presets: [], boundaries: [], objects: [], objectGroups: [], objectScale: DEFAULT_OBJECT_SCALE,
  contacts: { sites: [], actions: [], siteActions: [], bonus: DEFAULT_CONNECTION_BONUS },
} as unknown as SpheresCatalog;
const base: CardState = {
  women: ["w1", "w2"], men: [1], sides: {}, strandId: "pen", stepId: null, options: [], personOptions: {}, places: {}, fills: [], objectId: null,
  exposure: null, details: null, abuseOn: false, abuseStepId: null, dehumanising: false, mouthDeep: false,
  contacts: [
    { actor: { contributionId: "w2" }, target: { contributionId: "w1" }, siteId: "anus", actionId: "insert", objectId: "strapon" },
    { actor: { manPosition: 1 }, target: { contributionId: "w1" }, siteId: "pussy", actionId: "insert", objectId: "penis" },
  ],
  inTurn: null,
};

describe("the card with sentences", () => {
  it("roles follow the sentences on a penetration: the woman acting on another gives", () => {
    expect(sideOf(cat, base, "w2")).toBe("GIVES");
    expect(sideOf(cat, base, "w1")).toBe("RECEIVES");
  });
  it("saves the sentences and in turn, no fills", () => {
    const input = toInput(cat, { ...base, inTurn: 3, fills: [{ opening: "PUSSY", manPosition: 1, fillingId: null }] }, "s", null);
    expect(input.contacts).toHaveLength(2);
    expect(input.inTurn).toBe(3);
    expect(input.fills).toEqual([]);
  });
  it("a sentence about someone who left the act goes; no default fill on a strand that reads sentences", () => {
    const out = normalise(cat, { ...base, men: [] });
    expect(out.contacts).toHaveLength(1);
    expect(out.fills).toEqual([]);
  });
  it("the sentences are part of the state's key (quick picks)", () => {
    expect(stateKey(base)).not.toBe(stateKey({ ...base, contacts: base.contacts!.slice(1) }));
  });
  it("reads a card sentence for the engine", () => {
    expect(contactLike(base.contacts![0]!)).toMatchObject({ actor: { woman: "w2" }, target: { woman: "w1" }, siteId: "anus" });
  });
});
