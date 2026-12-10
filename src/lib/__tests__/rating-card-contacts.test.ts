import { describe, expect, it } from "vitest";
import { applyPreset, contactLike, normalise, presetSample, sideOf, stateKey, toInput, toPresetPayload, type CardState } from "@/components/intensity/rating-card/rating-card-model";
import type { SpheresCatalog, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import { DEFAULT_CONNECTION_BONUS } from "@/lib/contact-value";
import { DEFAULT_OBJECT_SCALE } from "@/lib/intensity-objects";

// The card with sentences (contact model, slice 2): pure state rules, no database.
const pen: SpheresStrand = {
  id: "pen", sphere: "SEXUAL", name: "Penetration", hint: null, kind: "OPENINGS", matrix: null, matrixDefault: { exposure: 1, details: 3 }, exposureAnchors: null,
  limits: { minWomen: 1, maxWomen: null, minMen: null, minOthers: 1 }, objectPicker: false, anusPoints: 1.5, usesContacts: true,
  steps: [{ id: "pe", code: "Pe", name: "Penetration", description: null, sortOrder: 0, valueSelf: null, valueReceives: 5.5, valueGives: 4.5, manBonus: 0, bothAllowed: false, needsOthers: true, anusPoints: null, includesSize: false, frameSurcharge: 0, boundaryId: null, boundary: null }],
  modifiers: [],
};
const cat = {
  strands: [pen], fillings: [], presets: [], boundaries: [], objectGroups: [], objectScale: DEFAULT_OBJECT_SCALE,
  objects: [{ id: "penis", name: "Penis" }, { id: "strapon", name: "Strap-on dildo" }],
  contacts: {
    sites: [{ id: "pussy", name: "Pussy", owner: "WOMAN", opening: "PUSSY" }, { id: "anus", name: "Anus", owner: "WOMAN", opening: "ANUS" }],
    actions: [{ id: "insert", name: "insert", fills: true, instruments: [], extraGroups: [{ id: "g-depth", name: "Depth", siteIds: [], withWhat: [], options: [{ id: "deep", name: "deep", points: 0.5, pointsGiver: null }] }] }],
    siteActions: [], bonus: DEFAULT_CONNECTION_BONUS,
  },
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
  it("a preset keeps its sentences by names and people by their place, and sets them again", () => {
    const st = { ...base, contacts: [{ ...base.contacts![0]!, extraOptionIds: ["deep"] }, base.contacts![1]!] };
    const { payload } = toPresetPayload(cat, st);
    expect(payload.contacts).toEqual([["W2", "W1", "Anus", "insert", "Strap-on dildo", ["Depth:deep"]], ["M1", "W1", "Pussy", "insert", "Penis", []]]);
    expect(presetSample({ minMen: null, minWomen: null, exactWomen: null, minOthers: null, maxOthers: null }, payload)).toEqual({ women: 2, men: 1 });
    const other: CardState = { ...base, women: ["a", "b"], men: [3], contacts: [] };
    const set = applyPreset(cat, other, { id: "p", name: "Strap + man", aliases: [], description: null, strandId: "pen", stepId: null, payload, limits: { minMen: null, minWomen: null, exactWomen: null, minOthers: null, maxOthers: null } });
    expect(set.contacts).toEqual([
      { actor: { contributionId: "b" }, target: { contributionId: "a" }, siteId: "anus", actionId: "insert", objectId: "strapon", instrument: null, extraOptionIds: ["deep"] },
      { actor: { manPosition: 3 }, target: { contributionId: "a" }, siteId: "pussy", actionId: "insert", objectId: "penis", instrument: null, extraOptionIds: [] },
    ]);
  });
});
