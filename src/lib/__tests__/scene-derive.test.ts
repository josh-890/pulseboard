import { describe, expect, it } from "vitest";
import {
  deriveActs,
  resolveDescription,
  sceneOf,
  type DeriveCatalogue,
  type PersonRef,
  type ResolvedDescription,
  type SceneFrames,
  type Sentence,
  type StoredDescription,
} from "@/lib/scene-derive";

// The scene-description model's derivation (S2a, 2026-12-14): the examples agreed with the user — carried over from
// the test-bench prototype, now read from a catalogue (family rule, port closeness / opening, the means port) — and
// the cascade session → Szene → photo.

const PORTS = {
  Mouth: ["NONE", "MOUTH"], Face: ["NONE", null], Neck: ["NONE", null], Trunk: ["NONE", null], Hand: ["NONE", null],
  Breasts: ["INTIMATE", null], Nipples: ["INTIMATE", null], Pussy: ["GENITAL", "PUSSY"], Anus: ["GENITAL", "ANUS"],
  Urethra: ["GENITAL", null], Penis: ["GENITAL", null], "His mouth": ["NONE", "MOUTH"],
} as const;
const RULES = {
  show: "SHOW", spread: "SHOW", touch: "CONTACT", stroke: "CONTACT", kiss: "CONTACT", lick: "CONTACT", insert: "INSERT", expel: "INSERT",
  twist: "MANIPULATE", clamp: "MANIPULATE", ejaculates: "FLUID", "lets go": "FLUID", watches: "AUDIENCE", slap: "NONE", hug: null,
} as const;
const STEPS = [
  ...["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8", "D9"].map((c, i) => ({ strand: "Showing herself", code: c, sortOrder: i, canReceive: c !== "D4" })),
  ...["O1", "O2", "O3"].map((c, i) => ({ strand: "Openings", code: c, sortOrder: i, canReceive: true })),
];
const cat: DeriveCatalogue = {
  ports: Object.fromEntries(Object.entries(PORTS).map(([n, [closeness, opening]]) => [n, { name: n, closeness, opening }])),
  actions: Object.fromEntries(Object.entries(RULES).map(([n, rule]) => [n, { name: n, rule }])),
  objects: { toy: { name: "Toy M" }, strap: { name: "Strap-on dildo" } },
  steps: Object.fromEntries(STEPS.map((s) => [s.code, s])),
  canReceive: (strand, code) => STEPS.find((s) => s.strand === strand && s.code === code)?.canReceive ?? true,
  playedRoles: { dom: { leads: "A" } },
};

const W1 = { w: "w1" }, W2 = { w: "w2" }, M1 = { m: 1 };
let n = 0;
/** from (person · means port) → action → to (person · port); ports and actions by name (the test catalogue's ids) */
const s = (from: PersonRef | null, fromSite: string | null, action: string, to: PersonRef, toSite: string, o: Partial<Sentence> = {}): Sentence => ({
  id: `s${++n}`, from, fromSiteId: fromSite, objectId: null, size: null, fluid: null, to, toSiteId: toSite, actionId: action,
  leads: null, depth: null, manners: [], result: null, gradeStepId: null, extraOptionIds: [], sits: false, ...o,
});
const desc = (sentences: Sentence[], o: Partial<ResolvedDescription> = {}): ResolvedDescription =>
  ({ sentences, persons: [], focus: null, exposure: null, details: null, publicId: null, notes: [], ...o });
const aroused = (w: string) => ({ ref: { w }, aroused: true, visibleSigns: false, moodId: null, abuseStepId: null });
const one = (sentences: Sentence[], o: Partial<ResolvedDescription> = {}) => deriveActs(desc(sentences, o), cat)[0];

describe("deriving acts from a description", () => {
  it("Anna spreads her pussy wide → Showing herself D8, herself", () => {
    expect(one([s(W1, null, "show", W1, "Pussy", { gradeStepId: "D8" }), s(W1, "Hand", "spread", W1, "Pussy")])).toMatchObject({ strand: "Showing herself", stepCode: "D8", roles: { w1: "SELF" } });
  });
  it("M1 fingers her anus → Openings, she receives, M1 in the act; the grade sets the step", () => {
    expect(one([s(M1, "Hand", "insert", W1, "Anus", { size: "2 fingers", gradeStepId: "O2" })])).toMatchObject({ strand: "Openings", stepCode: "O2", roles: { w1: "RECEIVES" }, men: [1] });
  });
  it("a penis or a worn strap-on in pussy or anus is penetration; a toy is openings", () => {
    expect(one([s(M1, "Penis", "insert", W1, "Pussy")])).toMatchObject({ strand: "Penetration", stepCode: null, roles: { w1: "RECEIVES" } });
    expect(one([s(W2, null, "insert", W1, "Anus", { objectId: "strap", manners: ["worn"] })])).toMatchObject({ strand: "Penetration", roles: { w1: "RECEIVES", w2: "GIVES" } });
    expect(one([s(W1, "Hand", "insert", W1, "Pussy", { objectId: "toy" })])).toMatchObject({ strand: "Openings", roles: { w1: "SELF" } });
  });
  it("his penis in her mouth: she leads → Oral, she gives; he leads → Openings, she receives", () => {
    expect(one([s(M1, "Penis", "insert", W1, "Mouth", { leads: "TARGET" })])).toMatchObject({ strand: "Oral", roles: { w1: "GIVES" }, men: [1] });
    expect(one([s(M1, "Penis", "insert", W1, "Mouth", { leads: "SOURCE" })])).toMatchObject({ strand: "Openings", roles: { w1: "RECEIVES" } });
  });
  it("her mouth at his penis → Oral, she gives", () => {
    expect(one([s(W1, "Mouth", "lick", M1, "Penis")])).toMatchObject({ strand: "Oral", roles: { w1: "GIVES" } });
  });
  it("watched by a man: her showing counts in front of someone — where the step has a receive value", () => {
    expect(one([s(W1, null, "show", W1, "Pussy", { gradeStepId: "D7" }), s(M1, null, "watches", W1, "Trunk")])).toMatchObject({ stepCode: "D7", roles: { w1: "RECEIVES" }, men: [1] });
    expect(one([s(W1, null, "show", W1, "Pussy", { gradeStepId: "D4" }), s(M1, null, "watches", W1, "Trunk")])!.roles).toEqual({ w1: "SELF" });
  });
  it("fluids: where it lands is the step", () => {
    expect(one([s(W1, "Urethra", "lets go", W1, "Urethra", { fluid: "urine" })])).toMatchObject({ strand: "Body function", stepCode: "K1", roles: { w1: "SELF" } });
    expect(one([s(M1, "Penis", "ejaculates", W1, "Face", { fluid: "cum" })])).toMatchObject({ strand: "Finish", stepCode: "F2", roles: { w1: "RECEIVES" } });
    expect(one([s({ someone: true }, null, "lets go", W1, "Mouth", { fluid: "urine", result: "swallowed" })])).toMatchObject({ strand: "Body function", stepCode: "K5" });
  });
  it("aroused: the surcharge on openings, never on oral", () => {
    expect(one([s(W1, "Hand", "insert", W1, "Pussy", { objectId: "toy" })], { persons: [aroused("w1")] })).toMatchObject({ strand: "Openings", arousal: ["w1"] });
    expect(one([s(W2, "Mouth", "lick", W1, "Pussy")], { persons: [aroused("w1")] })).toMatchObject({ strand: "Oral", arousal: [] });
  });
  it("one description, two strands; mutual licking is both", () => {
    expect(deriveActs(desc([s(W1, null, "show", W1, "Anus", { gradeStepId: "D4" }), s(W2, "Mouth", "lick", W1, "Pussy")]), cat).map((a) => a.strand).sort()).toEqual(["Oral", "Showing herself"]);
    expect(one([s(W1, "Mouth", "lick", W2, "Pussy"), s(W2, "Mouth", "lick", W1, "Pussy")])!.roles).toEqual({ w1: "BOTH", w2: "BOTH" });
  });
  it("names what derives nothing: no family, or a family without a rule yet", () => {
    expect(one([s(W1, "Hand", "hug", W2, "Trunk")])).toMatchObject({ strand: "—", notes: ["hug: no family"] });
    expect(one([s(W1, "Hand", "slap", W2, "Trunk")])!.notes[0]).toMatch(/derives nothing yet/);
  });
  it("Nähe: mouth ↔ mouth is a mutual kiss (St2, both BOTH); a kiss elsewhere one-sided; at a genital port oral", () => {
    expect(one([s(W1, "Mouth", "kiss", W2, "Mouth")])).toMatchObject({ strand: "Stimulation", stepCode: "St2", roles: { w1: "BOTH", w2: "BOTH" } });
    expect(one([s(W2, "Mouth", "kiss", W1, "Neck")])).toMatchObject({ stepCode: "St2", roles: { w2: "GIVES", w1: "RECEIVES" } });
    expect(one([s(W2, "Mouth", "kiss", W1, "Pussy")])).toMatchObject({ strand: "Oral" });
  });
  it("Nähe: the higher of means and port — hand → Berühren, intimate port → Petting", () => {
    expect(one([s(W2, "Hand", "touch", W1, "Trunk")])).toMatchObject({ stepCode: "St1", roles: { w1: "RECEIVES" } });
    expect(one([s(W1, "Hand", "stroke", W1, "Breasts")])).toMatchObject({ stepCode: "St3", roles: { w1: "SELF" } });
    expect(one([s(W2, "Mouth", "kiss", W1, "Mouth"), s(W2, "Mouth", "lick", W1, "Nipples")])).toMatchObject({ stepCode: "St3" });
  });
  it("the hand at a genital port plays (On the body); twisting is never Nähe", () => {
    expect(one([s(W1, "Hand", "touch", W1, "Pussy")])).toMatchObject({ strand: "On the body", stepCode: "A1", roles: { w1: "SELF" } });
    expect(one([s(W2, "Hand", "twist", W1, "Nipples")])).toMatchObject({ strand: "On the body" });
  });
  it("carries her mood, her abuse step, the focus when the act touches it, the photo's presentation", () => {
    const a = one([s(M1, "Hand", "insert", W1, "Anus")], {
      persons: [{ ref: W1, aroused: false, visibleSigns: false, moodId: "experimenting", abuseStepId: "C1" }],
      focus: { w: "w1", siteId: "Anus" }, exposure: 2, details: 4, publicId: "crowded",
    });
    expect(a).toMatchObject({ moods: { w1: "experimenting" }, abuse: { w1: "C1" }, focus: { w: "w1", siteId: "Anus" }, exposure: 2, details: 4, publicId: "crowded" });
    expect(one([s(M1, "Hand", "insert", W1, "Pussy")], { focus: { w: "w1", siteId: "Anus" } })!.focus).toBeNull();
    // her Show act always carries it: the picture centres on that port
    expect(one([s(W1, null, "show", W1, "Pussy", { gradeStepId: "D4" })], { focus: { w: "w1", siteId: "Anus" } })!.focus).toEqual({ w: "w1", siteId: "Anus" });
  });
});

describe("the cascade session → Szene → photo", () => {
  const stored = (sentences: Sentence[], o: Partial<StoredDescription> = {}): StoredDescription =>
    ({ sentences, persons: [], focus: null, exposure: null, details: null, publicId: null, sitsOff: [], ...o });
  const frames = (o: Partial<SceneFrames> = {}): SceneFrames =>
    ({ sceneDescription: null, publicId: null, sessionPublicId: null, moods: {}, absent: [], played: [], ...o });

  it("takes the Szene's 'sits' sentences onto the photo, unless switched off there; the others stay on the Szene", () => {
    const clamps = s(null, null, "clamp", W1, "Nipples", { sits: true });
    const happened = s(M1, "Penis", "insert", W1, "Pussy");
    const f = frames({ sceneDescription: { sentences: [clamps, happened] } });
    expect(resolveDescription(stored([]), f, cat).sentences.map((x) => x.id)).toEqual([clamps.id]);
    expect(resolveDescription(stored([], { sitsOff: [clamps.id] }), f, cat).sentences).toEqual([]);
    expect(deriveActs(resolveDescription(stored([]), f, cat), cat)[0]).toMatchObject({ strand: "On the body", roles: { w1: "RECEIVES" } });
  });
  it("the public frame: photo, else Szene, else session", () => {
    expect(resolveDescription(stored([]), frames({ sessionPublicId: "private" }), cat).publicId).toBe("private");
    expect(resolveDescription(stored([]), frames({ sessionPublicId: "private", publicId: "risk" }), cat).publicId).toBe("risk");
    expect(resolveDescription(stored([], { publicId: "crowded" }), frames({ publicId: "risk" }), cat).publicId).toBe("crowded");
  });
  it("her mood: the photo's, else the Szene's", () => {
    const f = frames({ moods: { w1: "playful" } });
    expect(resolveDescription(stored([]), f, cat).persons).toEqual([{ ref: { w: "w1" }, aroused: false, visibleSigns: false, moodId: "playful", abuseStepId: null }]);
    const own = stored([], { persons: [{ ref: W1, aroused: true, visibleSigns: false, moodId: "experimenting", abuseStepId: null }] });
    expect(resolveDescription(own, f, cat).persons[0]!.moodId).toBe("experimenting");
  });
  it("a played Dom leads where the arrow says nothing — whichever way it points", () => {
    const f = frames({ played: [{ roleId: "dom", a: M1, b: W1 }] });
    expect(resolveDescription(stored([s(M1, "Penis", "insert", W1, "Mouth")]), f, cat).sentences[0]!.leads).toBe("SOURCE");
    expect(resolveDescription(stored([s(W1, "Mouth", "lick", M1, "Penis")]), f, cat).sentences[0]!.leads).toBe("TARGET");
    expect(resolveDescription(stored([s(M1, "Penis", "insert", W1, "Mouth", { leads: "TARGET" })]), f, cat).sentences[0]!.leads).toBe("TARGET");
  });
  it("notes a sentence with someone absent from the Szene", () => {
    expect(resolveDescription(stored([s(M1, "Hand", "touch", W1, "Trunk")]), frames({ absent: [M1] }), cat).notes).toEqual(["m:1 is absent in this Szene"]);
  });
  it("a photo is in its assigned Szene, else Szene 1", () => {
    expect(sceneOf("p1", { p2: "scene2" }, "scene1")).toBe("scene1");
    expect(sceneOf("p2", { p2: "scene2" }, "scene1")).toBe("scene2");
  });
});
