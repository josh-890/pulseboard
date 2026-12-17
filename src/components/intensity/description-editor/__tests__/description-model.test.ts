import { describe, expect, it } from "vitest";
import type { EditorData } from "@/lib/services/description-editor-service";
import { actionsFor, applyTemplate, blockHome, canonical, changedSentences, dissolveBlock, editState, extrasFor, groupAsBlock, removedCount, meansPortsOf, nameOf, parseSentence, personalOf, portsOf, poseOf, targetsFor, viewOf, withPerson, emptyDraft } from "../description-model";

// The description editor's rules (S4a, 2026-12-14): each step of the chain offers only what the previous allows; the
// search completes a whole sentence from words.
const port = (id: string, owner: "WOMAN" | "MAN" | "BOTH", takes: string[], means: { actionId: string; sizes: string[] }[] = []) =>
  ({ id, name: id, owner, area: "x", closeness: "NONE" as const, depthReach: [], fluids: [], takes, means });
const data = {
  sessionId: "s", mediaItemId: "p", max: 10,
  people: [{ ref: { w: "anna" }, label: "Anna Fixture (X-1)", kind: "woman" }, { ref: { m: 1 }, label: "M1", kind: "man" }],
  ports: [
    port("Hand", "BOTH", ["touch"], [{ actionId: "insert", sizes: ["1 finger", "2 fingers", "fist"] }, { actionId: "touch", sizes: [] }]),
    port("Penis", "MAN", ["lick"], [{ actionId: "insert", sizes: [] }]),
    port("Anus", "WOMAN", ["insert", "touch", "show"]),
    port("Mouth", "WOMAN", ["insert", "kiss"], [{ actionId: "kiss", sizes: [] }]),
  ],
  actions: [
    ...["insert", "touch", "kiss", "show", "lick"].map((id) => ({ id, name: id, rule: id === "show" ? "SHOW" : id === "insert" ? "INSERT" : "CONTACT", family: null, manners: [], extras: [], inverseOfId: null, inverseAtSiteIds: [], inverseDepth: null })),
    { id: "suck", name: "suck", rule: "CONTACT", family: null, manners: [], extras: [], inverseOfId: "insert", inverseAtSiteIds: ["Penis"], inverseDepth: null },
    { id: "deepthroat", name: "deepthroat", rule: null, family: null, manners: [], extras: [], inverseOfId: "insert", inverseAtSiteIds: ["Penis"], inverseDepth: "maxed out" },
  ],
  names: [
    { id: "n1", name: "Blowjob", aliases: [], actionId: "insert", fromSiteIds: ["Penis"], sizes: [], object: "none", toSiteIds: ["Mouth"], leads: "TARGET", otherPerson: null, depth: null, gradeStepIds: [] },
    { id: "n0", name: "Deepthroat", aliases: [], actionId: "insert", fromSiteIds: ["Penis"], sizes: [], object: "none", toSiteIds: ["Mouth"], leads: "TARGET", otherPerson: null, depth: "maxed out", gradeStepIds: [] },
    { id: "n2", name: "Fingering", aliases: [], actionId: "insert", fromSiteIds: ["Hand"], sizes: ["1 finger", "2 fingers"], object: "none", toSiteIds: ["Anus"], leads: null, otherPerson: null, depth: null, gradeStepIds: [] },
    { id: "n3", name: "Showing anus", aliases: [], actionId: "show", fromSiteIds: [], sizes: [], object: null, toSiteIds: ["Anus"], leads: null, otherPerson: false, depth: null, gradeStepIds: ["D4"] },
    { id: "n4", name: "Presenting anus", aliases: [], actionId: "show", fromSiteIds: [], sizes: [], object: null, toSiteIds: ["Anus"], leads: null, otherPerson: false, depth: null, gradeStepIds: ["D5"] },
  ],
  poses: [
    { id: "p1", name: "Kneeling", aliases: [], tags: [{ id: "kneeling", group: "Posture" }] },
    { id: "p2", name: "Kneeling bent over", aliases: [], tags: [{ id: "kneeling", group: "Posture" }, { id: "bent-over", group: "Posture detail" }] },
    { id: "p3", name: "Frog squat", aliases: [], tags: [{ id: "squatting", group: "Posture" }, { id: "frog-legs", group: "Leg position" }, { id: "spread-legs", group: "Leg position" }] },
  ],
  photoTags: [
    { id: "kneeling", name: "kneeling", group: "Posture", women: null },
    { id: "bent-over", name: "bent-over", group: "Posture detail", women: ["anna"] },
    { id: "from-behind", name: "from-behind", group: "Facing", women: null },
  ],
  objects: [], grades: [], moods: [], abuseSteps: [], publicGrades: [], draft: null, templates: [], marks: [],
  inherited: { sceneNumber: 1, publicName: null, moods: {}, sits: [] },
} as unknown as EditorData;

describe("the description editor's rules", () => {
  it("offers a woman her ports and the shared ones, a man his", () => {
    expect(portsOf(data, { w: "anna" }).map((p) => p.id)).toEqual(["Hand", "Anus", "Mouth"]);
    expect(meansPortsOf(data, { m: 1 }).map((p) => p.id)).toEqual(["Hand", "Penis"]);
  });
  it("offers the verbs the means port can do, and the ports that take the verb", () => {
    expect(actionsFor(data, "Penis").map((a) => a.id)).toEqual(["insert"]);
    expect(targetsFor(data, { w: "anna" }, "insert").map((p) => p.id)).toEqual(["Anus", "Mouth"]);
  });
  it("reads words into a whole sentence: the people in order, means, verb, target, size", () => {
    const r = parseSentence(data, "m1 fingers insert anna anus");
    expect(r.sentence).toMatchObject({ from: { m: 1 }, fromSiteId: "Hand", size: "2 fingers", to: { w: "anna" }, toSiteId: "Anus", actionId: "insert" });
    expect(parseSentence(data, "m1 penis anna mouth").sentence).toMatchObject({ fromSiteId: "Penis", actionId: "insert", toSiteId: "Mouth" });
    expect(parseSentence(data, "anna show anus").sentence).toMatchObject({ from: { w: "anna" }, fromSiteId: null, to: { w: "anna" }, toSiteId: "Anus" });
    expect(parseSentence(data, "m1 insert").missing).toContain("where");
  });
  it("drops a person whose interpretations are all back to default", () => {
    const d = withPerson(emptyDraft(), { ref: { w: "anna" }, aroused: true, visibleSigns: false, moodId: null, abuseStepId: null });
    expect(d.persons).toHaveLength(1);
    expect(withPerson(d, { ref: { w: "anna" }, aroused: false, visibleSigns: false, moodId: null, abuseStepId: null }).persons).toHaveLength(0);
  });

  it("stores a sentence told from the other side in its canonical form, the side that acted leading", () => {
    const told = { from: { w: "anna" }, fromSiteId: "Mouth", objectId: null, size: null, fluid: null, to: { m: 1 }, toSiteId: "Penis", actionId: "suck", leads: null, depth: null, manners: [], result: null, gradeStepId: null, extraOptionIds: [] };
    expect(canonical(data, told as never)).toMatchObject({ from: { m: 1 }, fromSiteId: "Penis", to: { w: "anna" }, toSiteId: "Mouth", actionId: "insert", leads: "TARGET" });
    expect(canonical(data, { ...told, actionId: "deepthroat" } as never)).toMatchObject({ actionId: "insert", depth: "maxed out" });
    expect(canonical(data, { ...told, toSiteId: "Anus" } as never).actionId).toBe("suck"); // not at that port: stays
  });
  it("names a sentence by its most specific pattern", () => {
    const bj = { from: { m: 1 }, fromSiteId: "Penis", objectId: null, size: null, fluid: null, to: { w: "anna" }, toSiteId: "Mouth", actionId: "insert", leads: "TARGET", depth: null, manners: [], result: null, gradeStepId: null, extraOptionIds: [] };
    expect(nameOf(data, bj as never)?.name).toBe("Blowjob");
    expect(nameOf(data, { ...bj, depth: "maxed out" } as never)?.name).toBe("Deepthroat");
    expect(nameOf(data, { ...bj, leads: "SOURCE" } as never)).toBeNull();
    expect(nameOf(data, { ...bj, fromSiteId: "Hand", size: "fist", toSiteId: "Anus", leads: null } as never)).toBeNull();
  });
  it("names a showing by its grade, herself only", () => {
    const show = { from: { w: "anna" }, fromSiteId: null, objectId: null, size: null, fluid: null, to: { w: "anna" }, toSiteId: "Anus", actionId: "show", leads: null, depth: null, manners: [], result: null, gradeStepId: "D5", extraOptionIds: [] };
    expect(nameOf(data, show as never)?.name).toBe("Presenting anus");
    expect(nameOf(data, { ...show, gradeStepId: "D4" } as never)?.name).toBe("Showing anus");
    expect(nameOf(data, { ...show, gradeStepId: null } as never)).toBeNull();
    expect(nameOf(data, { ...show, from: { m: 1 } } as never)).toBeNull();
  });
  it("reads her pose from the photo's tags: one of within a group, all groups, the most groups win", () => {
    expect(poseOf(data, "anna")?.name).toBe("Kneeling bent over");
    expect(poseOf(data, "other")?.name).toBe("Kneeling"); // bent-over is marked on Anna only
    expect(viewOf(data, "anna")).toEqual(["from-behind"]);
    const squat = { ...data, photoTags: [{ id: "squatting", name: "squatting", group: "Posture", women: null }, { id: "spread-legs", name: "spread-legs", group: "Leg position", women: null }] } as EditorData;
    expect(poseOf(squat, "anna")?.name).toBe("Frog squat");
    expect(poseOf({ ...squat, photoTags: squat.photoTags.slice(0, 1) } as EditorData, "anna")).toBeNull();
  });
  it("inserts a template: placeholders bound in order, too few people refused", () => {
    const sx = { from: { m: 1 }, fromSiteId: "Penis", objectId: null, size: null, fluid: null, to: { w: "W1" }, toSiteId: "Mouth", actionId: "suck", leads: null, depth: null, manners: [], result: null, gradeStepId: null, extraOptionIds: [] };
    const draft = { ...emptyDraft(), sentences: [sx], persons: [{ ref: { w: "W1" }, aroused: true, visibleSigns: false, moodId: null, abuseStepId: null }] };
    const t = { id: "t", name: "Test", aliases: [], description: null, draft, women: ["W1"], men: 1, tagIds: ["lingerie"], tagNames: ["lingerie"] };
    const r = applyTemplate(data, emptyDraft(), t as never);
    expect("draft" in r && r.draft.sentences[0]).toMatchObject({ from: { m: 1 }, to: { w: "anna" } });
    expect("draft" in r && r.draft.persons[0]).toMatchObject({ ref: { w: "anna" }, aroused: true });
    expect("draft" in r && r.draft.addTagIds).toEqual(["lingerie"]);
    expect(applyTemplate(data, emptyDraft(), { ...t, men: 2 } as never)).toEqual({ missing: "Test needs 2 men — the photo has 1" });
  });
});


// The person as a subsystem and blocks (2026-12-16)
describe("scopes and blocks", () => {
  const base = { fromSiteId: null, objectId: null, size: null, fluid: null, leads: null, depth: null, manners: [], result: null, gradeStepId: null, extraOptionIds: [] };
  const spread = { ...base, from: { w: "anna" }, fromSiteId: "Hand", to: { w: "anna" }, toSiteId: "Anus", actionId: "touch" };
  const shows = { ...base, from: { w: "anna" }, to: { w: "anna" }, toSiteId: "Anus", actionId: "show" };
  const tied = { ...base, from: { someone: true as const }, to: { w: "anna" }, toSiteId: "Anus", actionId: "touch" };
  const licks = { ...base, from: { m: 1 }, fromSiteId: "Penis", to: { w: "anna" }, toSiteId: "Mouth", actionId: "insert" };
  it("a sentence stays with her when it comes from herself, nobody or someone unseen; else it connects two people", () => {
    expect([spread, shows, tied].map(personalOf)).toEqual(["anna", "anna", "anna"]);
    expect(personalOf(licks)).toBeNull();
  });
  it("a block lives in her card when all its sentences stay with her, else between people", () => {
    const d = groupAsBlock({ ...emptyDraft(), sentences: [spread, shows, licks] }, [0, 1], "Ass spread pose");
    const key = d.blocks![0]!.key;
    expect(blockHome(d, key)).toBe("anna");
    const mixed = { ...d, sentences: d.sentences.map((s, i) => (i === 2 ? { ...s, block: key } : s)) };
    expect(blockHome(mixed, key)).toBeNull();
  });
  it("dissolving keeps the sentences, removing drops them with the block", () => {
    const d = groupAsBlock({ ...emptyDraft(), sentences: [spread, shows, licks] }, [0, 1], "Ass spread pose");
    const key = d.blocks![0]!.key;
    expect(dissolveBlock(d, key)).toMatchObject({ blocks: [], sentences: [{ block: null }, { block: null }, {}] });
    expect(dissolveBlock(d, key, true).sentences).toHaveLength(1);
  });
  it("a template of several sentences comes in as one block named after it", () => {
    const t = { id: "t", name: "Ass spread pose", aliases: [], description: null, draft: { ...emptyDraft(), sentences: [{ ...spread, from: { w: "W1" }, to: { w: "W1" } }, { ...shows, from: { w: "W1" }, to: { w: "W1" } }] }, women: ["W1"], men: 0, tagIds: [], tagNames: [] };
    const r = applyTemplate(data, emptyDraft(), t as never);
    if (!("draft" in r)) throw new Error("missing");
    expect(r.draft.blocks).toHaveLength(1);
    expect(r.draft.blocks![0]!.name).toBe("Ass spread pose");
    expect(r.draft.sentences.every((s) => s.block === r.draft.blocks![0]!.key)).toBe(true);
  });
});

// Labia in three axes (2026-12-16): the inner labia's own state is hidden — and cleared — while their position is hidden
describe("a group hidden by another's choice", () => {
  const show = data.actions.find((a) => a.id === "show")!;
  const groups = [
    { id: "gp", name: "Inner labia position", hint: null, siteIds: [], stepIds: [], options: [{ id: "hidden", name: "hidden", points: 0, hint: null }, { id: "gap", name: "in the gap", points: 0, hint: null }] },
    { id: "gi", name: "Inner labia", hint: null, siteIds: [], stepIds: [], options: [{ id: "sep", name: "separated", points: 0.1, hint: null }] },
  ];
  const d = { ...data, actions: data.actions.map((a) => (a.id === "show" ? { ...show, extras: groups } : a)) } as never as typeof data;
  const s = { from: { w: "anna" }, fromSiteId: null, objectId: null, size: null, fluid: null, to: { w: "anna" }, toSiteId: "Anus", actionId: "show", leads: null, depth: null, manners: [], result: null, gradeStepId: null, extraOptionIds: ["gap", "sep"] };
  it("offers the inner labia while their position is not hidden", () => {
    expect(extrasFor(d, s).map((g) => g.name)).toEqual(["Inner labia position", "Inner labia"]);
  });
  it("hides them, and clears their choice, at a hidden position", () => {
    const h = canonical(d, { ...s, extraOptionIds: ["hidden", "sep"] });
    expect(h.extraOptionIds).toEqual(["hidden"]);
    expect(extrasFor(d, h).map((g) => g.name)).toEqual(["Inner labia position"]);
  });
});

// The editor's states (2026-12-16): suggested · unsaved · saved, and what changed per sentence
describe("edit state and changes", () => {
  const base = { from: { w: "anna" }, fromSiteId: null, objectId: null, size: null, fluid: null, to: { w: "anna" }, toSiteId: "Anus", actionId: "show", leads: null, depth: null, manners: [], result: null, gradeStepId: "D4", extraOptionIds: [] };
  it("tells the four states apart", () => {
    expect(editState({ dirty: true, described: false, fromSuggestion: true, untouched: true })).toBe("suggested");
    expect(editState({ dirty: true, described: false, fromSuggestion: true, untouched: false })).toBe("unsaved");
    expect(editState({ dirty: false, described: true, fromSuggestion: false, untouched: true })).toBe("saved");
    expect(editState({ dirty: false, described: false, fromSuggestion: false, untouched: true })).toBe("empty");
  });
  it("marks new and changed sentences and counts the removed ones", () => {
    const saved = { ...emptyDraft(), sentences: [base, { ...base, toSiteId: "Mouth" }] };
    const draft = { ...emptyDraft(), sentences: [base, { ...base, gradeStepId: "D5" }] };
    expect([...changedSentences(draft, saved)]).toEqual([1]);
    expect(removedCount(draft, saved)).toBe(1);
    expect(changedSentences(saved, saved).size).toBe(0);
  });
});

describe("a group of men in the search line (2026-12-16)", () => {
  it("reads men 5 / men×5 / 5 men as one group", () => {
    for (const q of ["men 5 penis anna mouth", "men×5 penis anna mouth", "5 men penis anna mouth"]) {
      expect(parseSentence(data, q).sentence).toMatchObject({ from: { men: 5 }, fromSiteId: "Penis", to: { w: "anna" }, toSiteId: "Mouth" });
    }
  });
});
