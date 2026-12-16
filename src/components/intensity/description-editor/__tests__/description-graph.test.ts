import { describe, expect, it } from "vitest";
import type { DerivedView, DescriptionDraft, EditorData, SentenceDraft } from "@/lib/services/description-editor-service";
import { connectable, giversTo, layoutGraph, sentenceOf, toGraph, withPorts } from "../description-graph";
import { emptyDraft } from "../description-model";

// The node view's model (S6a, 2026-12-16): the user's sketch — a person is a block with ports on fixed sides, a
// sentence a line with its verb as a block on it, port modifiers at the ends, a self-act a loop, a cross-person block
// a masked node.
const port = (id: string, owner: "WOMAN" | "MAN" | "BOTH", side: "LEFT" | "RIGHT" | "BOTTOM", takes: string[], means: { actionId: string; sizes: string[] }[] = []) =>
  ({ id, name: id, owner, area: "x", side, closeness: "NONE" as const, depthReach: ["barely inside", "significant", "maxed out"], depthPoints: [], depthAnchor: null, fluids: [], takes, means });
const action = (id: string, rule: string, extras: unknown[] = []) => ({ id, name: id, rule, family: null, manners: [], extras, inverseOfId: null, inverseAtSiteIds: [], inverseDepth: null });
const data = {
  sessionId: "s", mediaItemId: "p", max: 10,
  people: [{ ref: { w: "anna" }, label: "Anna Fixture (X-1)", kind: "woman" }, { ref: { m: 1 }, label: "M1", kind: "man" }, { ref: { m: 2 }, label: "M2", kind: "man" }],
  ports: [
    port("Hand", "BOTH", "RIGHT", ["touch"], [{ actionId: "insert", sizes: ["1 finger", "2 fingers"] }, { actionId: "spread", sizes: [] }]),
    port("Penis", "MAN", "BOTTOM", ["lick"], [{ actionId: "insert", sizes: [] }]),
    port("Pussy", "WOMAN", "LEFT", ["insert", "show", "lick"]),
    port("Anus", "WOMAN", "LEFT", ["insert", "show"]),
    port("Mouth", "WOMAN", "LEFT", ["insert"], [{ actionId: "lick", sizes: [] }]),
    port("Buttocks", "WOMAN", "LEFT", ["spread"]),
  ],
  actions: [
    action("insert", "INSERT"), action("spread", "CONTACT"), action("lick", "CONTACT"),
    action("show", "SHOW", [{ id: "g-outer", name: "Outer labia", hint: null, siteIds: ["Pussy"], stepIds: [], options: [{ id: "o-wide", name: "wide open", points: 0, hint: null }] }]),
  ],
  names: [
    { id: "n1", name: "Vaginal sex", aliases: [], actionId: "insert", fromSiteIds: ["Penis"], sizes: [], object: "none", toSiteIds: ["Pussy"], leads: null, otherPerson: null, depth: null, gradeStepIds: [] },
  ],
  poses: [], photoTags: [], objects: [],
  grades: [{ strand: "Showing herself", rule: "SHOW", steps: [{ id: "D7", code: "D7", name: "Open" }] }, { strand: "Openings", rule: "INSERT", steps: [{ id: "O1", code: "O1", name: "Penetrating" }] }],
  moods: [{ id: "md", name: "playful" }], abuseSteps: [{ id: "c0", code: "C0", name: "Control", strand: "Abuse" }], publicGrades: [], draft: null, templates: [],
  marks: [{ id: "mk", name: "orgasm", description: null }],
  inherited: { sceneNumber: 1, publicName: null, publicFrom: null, moods: {}, sits: [], marks: {} },
  presentationDefaults: [],
} as unknown as EditorData;

const s = (x: Partial<SentenceDraft> & Pick<SentenceDraft, "to" | "toSiteId" | "actionId">): SentenceDraft => ({
  from: null, fromSiteId: null, objectId: null, size: null, fluid: null, leads: null, depth: null, manners: [], result: null, gradeStepId: null, extraOptionIds: [], ...x,
});
const W = { w: "anna" };

describe("the node view's model", () => {
  it("draws the user's example: M1 has vaginal sex with W1, she inserts a finger into her anus", () => {
    const draft: DescriptionDraft = {
      ...emptyDraft(),
      sentences: [
        s({ from: { m: 1 }, fromSiteId: "Penis", to: W, toSiteId: "Pussy", actionId: "insert", gradeStepId: "O1", depth: "significant" }),
        s({ from: W, fromSiteId: "Hand", to: W, toSiteId: "Anus", actionId: "insert", size: "1 finger" }),
      ],
    };
    const g = toGraph(data, draft, null);
    const anna = g.persons.find((p) => p.key === "w:anna")!;
    const m1 = g.persons.find((p) => p.key === "m:1")!;
    expect(anna.ports.map((p) => [p.name, p.side])).toEqual([["Hand", "RIGHT"], ["Pussy", "LEFT"], ["Anus", "LEFT"]]);
    expect(m1.ports.map((p) => [p.name, p.side])).toEqual([["Penis", "BOTTOM"]]);
    const [sex, finger] = g.verbs;
    expect(sex).toMatchObject({ verb: "insert", name: "Vaginal sex", from: { person: "m:1", port: "Penis" }, to: { person: "w:anna", port: "Pussy" }, self: false, mods: ["O1"], toMods: ["significant"] });
    // the port modifier at the giving port, the loop around her own block
    expect(finger).toMatchObject({ self: true, fromMods: ["1 finger"], to: { person: "w:anna", port: "Anus" } });
  });

  it("puts what she shows inside her block as a state, with its modifiers — not as a line", () => {
    const draft: DescriptionDraft = { ...emptyDraft(), sentences: [s({ from: W, to: W, toSiteId: "Pussy", actionId: "show", gradeStepId: "D7", extraOptionIds: ["o-wide"] })] };
    const g = toGraph(data, draft, null);
    const anna = g.persons.find((p) => p.key === "w:anna")!;
    expect(g.verbs).toHaveLength(0);
    expect(anna.rows).toEqual([{ kind: "shown", index: 0, port: "Pussy", grade: "D7", mods: ["wide open"], changed: false }]);
    expect(anna.ports[0]).toMatchObject({ name: "Pussy", shown: "D7 Open" });
  });

  it("carries her flags and badges in the header and the derived acts as her status line", () => {
    const draft: DescriptionDraft = {
      ...emptyDraft(),
      persons: [{ ref: W, aroused: true, visibleSigns: false, moodId: "md", abuseStepId: "c0", markIds: ["mk"] }],
      focus: { w: "anna", siteId: "Anus" },
    };
    const derived: DerivedView = { acts: [{ strand: "Openings", step: "O2", women: [{ w: "anna", role: "self", value: 6.3, parts: [] }], men: [] }], notes: [] };
    const anna = toGraph(data, draft, derived).persons.find((p) => p.key === "w:anna")!;
    expect(anna.flags).toEqual(["aroused"]);
    expect(anna.badges).toEqual([{ kind: "mood", text: "playful" }, { kind: "abuse", text: "C0" }, { kind: "mark", text: "orgasm" }]);
    expect(anna.status).toEqual([{ strand: "Openings", step: "O2", value: 6.3 }]);
    expect(anna.ports.find((p) => p.name === "Anus")?.focus).toBe(true);
  });

  it("collapses a block between people to one masked node; a block of hers stays a row in her block", () => {
    const draft: DescriptionDraft = {
      ...emptyDraft(),
      blocks: [{ key: "spit", name: "Spitroast", templateId: "t1" }, { key: "pose", name: "Ass spread pose", templateId: null }],
      sentences: [
        s({ from: { m: 1 }, fromSiteId: "Penis", to: W, toSiteId: "Mouth", actionId: "insert", block: "spit" }),
        s({ from: { m: 2 }, fromSiteId: "Penis", to: W, toSiteId: "Pussy", actionId: "insert", block: "spit", gradeStepId: "O1" }),
        s({ from: W, fromSiteId: "Hand", to: W, toSiteId: "Buttocks", actionId: "spread", block: "pose" }),
      ],
    };
    const g = toGraph(data, draft, null);
    expect(g.templates).toEqual([{ key: "spit", name: "Spitroast", templateId: "t1", indexes: [0, 1], params: ["O1"],
      inputs: [{ person: "m:1", port: "Penis" }, { person: "m:2", port: "Penis" }], outputs: [{ person: "w:anna", port: "Mouth" }, { person: "w:anna", port: "Pussy" }] }]);
    expect(g.verbs.filter((v) => v.template === "spit")).toHaveLength(2);
    expect(g.persons.find((p) => p.key === "w:anna")!.rows).toEqual([{ kind: "block", key: "pose", name: "Ass spread pose", templateId: null, indexes: [2] }]);
  });

  it("gives someone unseen a block of its own", () => {
    const g = toGraph(data, { ...emptyDraft(), sentences: [s({ from: { someone: true }, fromSiteId: "Hand", to: W, toSiteId: "Buttocks", actionId: "spread" })] }, null);
    expect(g.persons.map((p) => p.key)).toEqual(["w:anna", "m:1", "m:2", "someone"]);
    expect(g.verbs[0]).toMatchObject({ from: { person: "someone", port: "Hand" }, self: false });
  });

  it("lights up only the ports that can take something from the dragged port, with the verbs between the two", () => {
    expect([...connectable(data, "Penis", W)]).toEqual([["Pussy", ["insert"]], ["Anus", ["insert"]], ["Mouth", ["insert"]]]);
    expect([...connectable(data, "Hand", W)]).toEqual([["Pussy", ["insert"]], ["Anus", ["insert"]], ["Mouth", ["insert"]], ["Buttocks", ["spread"]]]);
    expect([...connectable(data, "Mouth", { m: 1 })]).toEqual([["Penis", ["lick"]]]);
  });
});

describe("the node view's layout", () => {
  it("puts men left, masked blocks between, women in the middle, someone at the edge — no overlap", () => {
    const draft: DescriptionDraft = {
      ...emptyDraft(),
      blocks: [{ key: "spit", name: "Spitroast", templateId: null }],
      sentences: [
        s({ from: { m: 1 }, fromSiteId: "Penis", to: W, toSiteId: "Mouth", actionId: "insert", block: "spit" }),
        s({ from: { m: 2 }, fromSiteId: "Penis", to: W, toSiteId: "Pussy", actionId: "insert", block: "spit" }),
        s({ from: { someone: true }, fromSiteId: "Hand", to: W, toSiteId: "Buttocks", actionId: "spread" }),
      ],
    };
    const pos = layoutGraph(toGraph(data, draft, null));
    const x = (k: string) => pos.get(k)!.x;
    expect(x("m:1")).toBe(x("m:2"));
    expect(x("m:1")).toBeLessThan(x("t:spit"));
    expect(x("t:spit")).toBeLessThan(x("w:anna"));
    expect(x("w:anna")).toBeLessThan(x("someone"));
    const m1 = pos.get("m:1")!, m2 = pos.get("m:2")!;
    expect(m1.y + m1.h).toBeLessThanOrEqual(m2.y);
  });
  it("is the same for the same description", () => {
    const draft: DescriptionDraft = { ...emptyDraft(), sentences: [s({ from: { m: 1 }, fromSiteId: "Penis", to: W, toSiteId: "Pussy", actionId: "insert" })] };
    expect([...layoutGraph(toGraph(data, draft, null))]).toEqual([...layoutGraph(toGraph(data, draft, null))]);
  });
});

describe("editing on the canvas", () => {
  it("dragging from a receiving port lights up the ports that can give it something", () => {
    expect([...giversTo(data, "Pussy", { m: 1 })]).toEqual([["Hand", ["insert"]], ["Penis", ["insert"]]]);
    expect([...giversTo(data, "Buttocks", W)]).toEqual([["Hand", ["spread"]]]);
  });
  it("a connection becomes a sentence from the giving end", () => {
    expect(sentenceOf({ person: "m:1", port: "Penis" }, { person: "w:anna", port: "Pussy" }, "insert"))
      .toMatchObject({ from: { m: 1 }, fromSiteId: "Penis", to: { w: "anna" }, toSiteId: "Pussy", actionId: "insert" });
    expect(sentenceOf({ person: "someone", port: "Hand" }, { person: "w:anna", port: "Buttocks" }, "spread").from).toEqual({ someone: true });
  });
  it("pins extra ports on a block in catalogue order", () => {
    const g = withPorts(data, toGraph(data, emptyDraft(), null), new Map([["w:anna", new Set(["Anus", "Hand"])]]));
    expect(g.persons.find((p) => p.key === "w:anna")!.ports.map((p) => p.name)).toEqual(["Hand", "Anus"]);
  });
});

describe("inside a masked block (S6d)", () => {
  it("shows only its sentences, drawn open, and the people they touch", () => {
    const draft: DescriptionDraft = {
      ...emptyDraft(),
      blocks: [{ key: "spit", name: "Spitroast", templateId: "t1" }],
      sentences: [
        s({ from: { m: 1 }, fromSiteId: "Penis", to: W, toSiteId: "Mouth", actionId: "insert", block: "spit" }),
        s({ from: W, to: W, toSiteId: "Anus", actionId: "show", gradeStepId: "D7" }),
        s({ from: { m: 2 }, fromSiteId: "Penis", to: W, toSiteId: "Pussy", actionId: "insert", block: "spit" }),
      ],
    };
    const g = toGraph(data, draft, null, new Set(), { inside: "spit" });
    expect(g.templates).toEqual([]);
    expect(g.verbs.map((v) => [v.index, v.template])).toEqual([[0, null], [2, null]]);
    expect(g.persons.map((p) => p.key)).toEqual(["w:anna", "m:1", "m:2"]);
    // what she shows outside the block stays outside
    expect(g.persons.find((p) => p.key === "w:anna")!.rows).toEqual([]);
  });
});
