import { describe, expect, it } from "vitest";
import { normalise, type CardState } from "@/components/intensity/rating-card/rating-card-model";
import { commonParts, displaySites, pickParts, setWhere, siteClash, toggleSite } from "@/components/intensity/rating-card/rating-card-summary-model";
import type { SpheresCatalog, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import { DEFAULT_CONNECTION_BONUS } from "@/lib/contact-value";
import { DEFAULT_OBJECT_SCALE } from "@/lib/intensity-objects";

// Where she shows herself (2026-12-10): her display sentences changed in one click; the old Region option carried
// into a sentence; quick picks told apart.
const step = (id: string, code: string, name: string) => ({ id, code, name, description: null, sortOrder: 0, valueSelf: 2, valueReceives: null, valueGives: null, manBonus: 0, bothAllowed: false, needsOthers: false, anusPoints: null, includesSize: false, frameSurcharge: 0, boundaryId: null, boundary: null });
const opt = (id: string, name: string) => ({ id, name, points: 0, pointsGiver: null, pointsReceiver: null, pointsGiverMan: null, needsMen: false, isDefault: false, hint: null });
const mod = (id: string, name: string, kind: "TOGGLE" | "ONE", options: ReturnType<typeof opt>[]) => ({ id, name, hint: null, kind, load: false, giverOnly: false, perPerson: false, stepIds: [], conditions: [], required: false, isTbd: false, options });
const display: SpheresStrand = {
  id: "dsp", sphere: "DISPLAY", name: "Showing herself", hint: null, kind: "STEPS", matrix: [[0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]],
  matrixDefault: { exposure: 1, details: 3 }, exposureAnchors: null, limits: { minWomen: 1, maxWomen: null, minMen: null, minOthers: null },
  objectPicker: false, anusPoints: null, usesContacts: true,
  steps: [step("d5", "D5", "Presenting"), step("d7", "D7", "Open")],
  modifiers: [mod("reg", "Region", "ONE", [opt("r-p", "Pussy"), opt("r-a", "Anus"), opt("r-d", "Delta")]), mod("af", "Anal focus", "TOGGLE", [opt("af1", "Anal focus")])],
};
const cat = {
  strands: [display], fillings: [], presets: [], boundaries: [], objectGroups: [], objectScale: DEFAULT_OBJECT_SCALE, objects: [],
  contacts: {
    sites: [{ id: "pussy", name: "Pussy", owner: "WOMAN", opening: "PUSSY" }, { id: "anus", name: "Anus", owner: "WOMAN", opening: "ANUS" }, { id: "breasts", name: "Breasts", owner: "WOMAN", opening: null }, { id: "labia", name: "Inner labia", owner: "WOMAN", opening: null }, { id: "delta", name: "Delta", owner: "WOMAN", opening: null }, { id: "perineum", name: "Perineum", owner: "WOMAN", opening: null }],
    actions: [{ id: "show", name: "show", fills: false, instruments: [], extraGroups: [] }, { id: "spread", name: "spread", fills: false, instruments: ["fingers"], extraGroups: [] }, { id: "touch", name: "touch", fills: false, instruments: ["hand"], extraGroups: [] }],
    siteActions: [], bonus: DEFAULT_CONNECTION_BONUS,
  },
} as unknown as SpheresCatalog;
const me = { contributionId: "w1" };
const base: CardState = {
  women: ["w1"], men: [], sides: {}, strandId: "dsp", stepId: "d7", options: [], personOptions: {}, places: {}, fills: [], objectId: null,
  exposure: 2, details: 4, abuseOn: false, abuseStepId: null, dehumanising: false, mouthDeep: false, inTurn: null,
  contacts: [
    { actor: me, target: me, siteId: "pussy", actionId: "spread", objectId: null, instrument: "fingers", extraOptionIds: [] },
    { actor: me, target: me, siteId: "breasts", actionId: "touch", objectId: null, instrument: "hand", extraOptionIds: [] },
  ],
};
const label = () => "Mika";

describe("where she shows herself", () => {
  it("reads her display sentences (show / spread), not her other ones", () => {
    expect(displaySites(cat, base, "w1")).toEqual(["pussy"]);
  });
  it("Pussy+Anus: one sentence per site with her first one's action and instrument; her other sentences stay", () => {
    const s = setWhere(cat, base, "w1", ["pussy", "anus"]);
    expect(displaySites(cat, s, "w1")).toEqual(["pussy", "anus"]);
    expect(s.contacts!.filter((c) => c.actionId === "spread").map((c) => c.instrument)).toEqual(["fingers", "fingers"]);
    expect(s.contacts!.some((c) => c.actionId === "touch")).toBe(true);
  });
  it("without a display sentence she gets a show sentence", () => {
    const s = setWhere(cat, { ...base, contacts: [] }, "w1", ["anus"]);
    expect(s.contacts).toEqual([{ actor: me, target: me, siteId: "anus", actionId: "show", objectId: null, instrument: null, extraOptionIds: [] }]);
  });
});

describe("the old Region option on a sentence strand", () => {
  it("becomes her show sentence and goes — Delta is a site of its own", () => {
    const s = normalise(cat, { ...base, contacts: [], options: ["r-d", "af1"] });
    expect(s.options).toEqual(["af1"]);
    expect(displaySites(cat, s, "w1")).toEqual(["delta"]);
  });
  it("goes without a new sentence when she already has a display sentence", () => {
    const s = normalise(cat, { ...base, options: ["r-a"] });
    expect(s.options).toEqual([]);
    expect(displaySites(cat, s, "w1")).toEqual(["pussy"]);
  });
});

describe("quick picks told apart", () => {
  it("each pick's parts, with what all share set apart", () => {
    const a = pickParts(cat, base, label);
    const b = pickParts(cat, { ...setWhere(cat, base, "w1", ["pussy", "anus"]), options: ["af1"] }, label);
    expect(a).toEqual(["Mika", "Display · Showing herself", "D7 Open", "Emph×L", "Pussy", "Mika · touch · Mika Breasts · hand"]);
    const { common, own } = commonParts([a, b]);
    expect(common).toEqual(["Mika", "Display · Showing herself", "D7 Open", "Emph×L", "Mika · touch · Mika Breasts · hand"]);
    expect(own).toEqual([["Pussy"], ["Pussy+Anus", "Anal focus"]]);
  });
});

describe("several sites at once", () => {
  it("toggles; Delta and the sites it covers exclude each other; labia and breasts stay", () => {
    expect(toggleSite(cat, ["pussy"], "anus")).toEqual(["pussy", "anus"]);
    expect(toggleSite(cat, ["pussy", "anus"], "pussy")).toEqual(["anus"]);
    expect(toggleSite(cat, ["pussy", "anus", "perineum", "labia", "breasts"], "delta")).toEqual(["labia", "breasts", "delta"]);
    expect(toggleSite(cat, ["delta", "labia"], "anus")).toEqual(["labia", "anus"]);
    expect([siteClash(cat, "delta", "pussy"), siteClash(cat, "anus", "anus"), siteClash(cat, "delta", "labia"), siteClash(cat, "pussy", "anus")]).toEqual([true, true, false, false]);
  });
});
