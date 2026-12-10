import { describe, expect, it } from "vitest";
import { fromRow, normalise, stateKey, toInput, type CardState } from "@/components/intensity/rating-card/rating-card-model";
import { carryChanges, changedRows, summaryRows } from "@/components/intensity/rating-card/rating-card-summary-model";
import type { SpheresCatalog, SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import { DEFAULT_CONNECTION_BONUS } from "@/lib/contact-value";
import { DEFAULT_OBJECT_SCALE } from "@/lib/intensity-objects";

// The rating card's summary (2026-12-10): every chosen setting in a line; what changed against the saved act; a change
// carried onto other acts of a group.
const step = (id: string, code: string, name: string, frameSurcharge = 0) => ({ id, code, name, description: null, sortOrder: 0, valueSelf: 2, valueReceives: 3, valueGives: null, manBonus: 0, bothAllowed: false, needsOthers: false, anusPoints: null, includesSize: false, frameSurcharge, boundaryId: null, boundary: null });
const display: SpheresStrand = {
  id: "dsp", sphere: "DISPLAY", name: "Showing herself", hint: null, kind: "STEPS", matrix: [[0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]],
  matrixDefault: { exposure: 1, details: 3 }, exposureAnchors: null, limits: { minWomen: 1, maxWomen: null, minMen: null, minOthers: null },
  objectPicker: false, anusPoints: null, usesContacts: true,
  steps: [step("d5", "D5", "Presenting"), step("d6", "D6", "Revealing")],
  modifiers: [{ id: "af", name: "Anal focus", hint: null, kind: "TOGGLE", load: false, giverOnly: false, perPerson: false, stepIds: [], conditions: [], required: false, isTbd: false,
    options: [{ id: "af1", name: "Anal focus", points: 0.5, pointsGiver: null, pointsReceiver: null, pointsGiverMan: null, needsMen: false, isDefault: false, hint: null }] }],
};
const control: SpheresStrand = { ...display, id: "ctl", sphere: "ABUSE", name: "Control", matrix: null, usesContacts: false, modifiers: [], steps: [step("c0", "C0", "Restrained", 0.8)] };
const cat = {
  strands: [display, control], fillings: [], presets: [], boundaries: [], objectGroups: [], objectScale: DEFAULT_OBJECT_SCALE, objects: [],
  contacts: {
    sites: [{ id: "anus", name: "Anus", owner: "WOMAN", opening: "ANUS" }],
    actions: [{ id: "show", name: "show", fills: false, instruments: [], extraGroups: [] }],
    siteActions: [], bonus: DEFAULT_CONNECTION_BONUS,
  },
} as unknown as SpheresCatalog;
const act: CardState = {
  women: ["w1"], men: [], sides: {}, strandId: "dsp", stepId: "d5", options: [], personOptions: {}, places: {}, fills: [], objectId: null,
  exposure: null, details: null, abuseOn: false, abuseStepId: null, dehumanising: false, mouthDeep: false,
  contacts: [{ actor: { contributionId: "w1" }, target: { contributionId: "w1" }, siteId: "anus", actionId: "show", objectId: null, instrument: null, extraOptionIds: [] }], inTurn: null,
};
const label = (c: string) => (c === "w1" ? "Mila" : "?");
const text = (rows: ReturnType<typeof summaryRows>, key: string) => rows.find((r) => r.key === key)?.text;

describe("the rating card's summary", () => {
  it("names every chosen setting — act and step, presentation (default marked), sentences", () => {
    const rows = summaryRows(cat, act, label);
    expect(text(rows, "act")).toBe("Display · Showing herself · D5 Presenting");
    expect(text(rows, "presentation")).toBe("Clear × M (default)");
    expect(text(rows, "sentence-0")).toBe("Mila · show · Mila Anus");
    expect(rows.some((r) => r.key === "options")).toBe(false); // nothing chosen, no line
  });
  it("shows options, a chosen presentation and the frame with its surcharge", () => {
    const rows = summaryRows(cat, { ...act, options: ["af1"], exposure: 3, details: 6, abuseOn: true, abuseStepId: "c0" }, label);
    expect(text(rows, "options")).toBe("Anal focus");
    expect(text(rows, "presentation")).toBe("Maximal × XXL");
    expect(text(rows, "frame")).toBe("Control · Restrained · on top +0.8");
  });
  it("marks what changed against the saved act — a line that came or went too", () => {
    const saved = summaryRows(cat, act, label);
    const now = summaryRows(cat, { ...act, stepId: "d6", options: ["af1"] }, label);
    expect([...changedRows(now, saved)].sort()).toEqual(["act", "options"]);
    expect(changedRows(now, null).size).toBe(0);
  });
});

describe("a change carried onto other acts of a group", () => {
  it("takes only the fields that changed; the other act keeps its own sentences and people", () => {
    const edited = { ...act, stepId: "d6", exposure: 2 };
    const other: CardState = { ...act, women: ["w2"], contacts: [], details: 5 };
    const out = carryChanges(other, act, edited);
    expect(out.stepId).toBe("d6");
    expect(out.exposure).toBe(2);
    expect(out.women).toEqual(["w2"]);
    expect(out.contacts).toEqual([]);
    expect(out.details).toBe(5);
  });
});

describe("editing a saved act keeps its sentences (2026-12-10)", () => {
  it("a changed step, presentation and option — the sentence stays in what is saved", () => {
    const edited = normalise(cat, { ...act, stepId: "d6", exposure: 2, details: 2, options: ["af1"] });
    expect(edited.contacts).toHaveLength(1);
    const input = toInput(cat, edited, "s1", "m1");
    expect(input.contacts).toHaveLength(1);
    expect(input.contacts![0]).toMatchObject({ siteId: "anus", actionId: "show" });
  });
  it("a stored act read back into the card keeps its sentence and is not 'changed'", () => {
    const row = {
      id: "a1", sessionId: "s1", mediaItemId: "m1", strandId: "dsp", stepId: "d5", exposure: null, details: null, objectId: null, abuseStepId: null, dehumanising: false, mouthDeep: false, inTurn: null,
      men: [], options: [], fills: [],
      participants: [{ contributionId: "w1", role: "SELF" as const, value: 2, placeStepId: null, options: [] }],
      contacts: [{ actorContributionId: "w1", actorManPosition: null, targetContributionId: "w1", targetManPosition: null, siteId: "anus", actionId: "show", objectId: null, instrument: null, extraOptionIds: [] }],
    };
    const s = normalise(cat, fromRow(row as unknown as Parameters<typeof fromRow>[0]));
    expect(s.contacts).toHaveLength(1);
    expect(stateKey(normalise(cat, s))).toBe(stateKey(s));
  });
});

describe("the preset an act comes from (2026-12-10)", () => {
  const preset = { id: "pr-show", name: "Showing anus", aliases: [], description: null, strandId: "dsp", stepId: "d5", limits: { minMen: null, minWomen: null, exactWomen: null, minOthers: null, maxOthers: null },
    payload: { options: [["Anal focus", "Anal focus"]], roles: [], fills: [], mouthDeep: false, contacts: [["W1", "W1", "Anus", "show", null, []]] } } as unknown as SpheresCatalog["presets"][number];
  const withPreset = { ...cat, presets: [preset] } as SpheresCatalog;
  it("applying a preset links it", async () => {
    const { applyPreset } = await import("@/components/intensity/rating-card/rating-card-model");
    expect(applyPreset(withPreset, act, preset).presetId).toBe("pr-show");
  });
  it("finds the linked preset, and for an older act the one it matches; none when it matches none", async () => {
    const { applyPreset, presetOf } = await import("@/components/intensity/rating-card/rating-card-model");
    const set = applyPreset(withPreset, act, preset);
    expect(presetOf(withPreset, set)).toMatchObject({ preset: { id: "pr-show" }, linked: true });
    expect(presetOf(withPreset, { ...set, presetId: null })).toMatchObject({ preset: { id: "pr-show" }, linked: false });
    expect(presetOf(withPreset, { ...act, stepId: "d6", presetId: null })).toBeNull();
  });
  it("what differs from the preset: a changed step, while presentation left open by the preset does not count", async () => {
    const { applyPreset, presetOnto } = await import("@/components/intensity/rating-card/rating-card-model");
    const set = applyPreset(withPreset, act, preset);
    const edited = { ...set, stepId: "d6", exposure: 3 };
    const diff = changedRows(summaryRows(withPreset, edited, label), summaryRows(withPreset, presetOnto(withPreset, edited, preset), label));
    expect([...diff]).toEqual(["act"]);
  });
});
