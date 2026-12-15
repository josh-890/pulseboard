import { describe, expect, it } from "vitest";
import type { EditorData } from "@/lib/services/description-editor-service";
import { actionsFor, canonical, meansPortsOf, nameOf, parseSentence, portsOf, targetsFor, withPerson, emptyDraft } from "../description-model";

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
    { id: "n1", name: "Blowjob", aliases: [], actionId: "insert", fromSiteIds: ["Penis"], sizes: [], object: "none", toSiteIds: ["Mouth"], leads: "TARGET", otherPerson: null, depth: null },
    { id: "n0", name: "Deepthroat", aliases: [], actionId: "insert", fromSiteIds: ["Penis"], sizes: [], object: "none", toSiteIds: ["Mouth"], leads: "TARGET", otherPerson: null, depth: "maxed out" },
    { id: "n2", name: "Fingering", aliases: [], actionId: "insert", fromSiteIds: ["Hand"], sizes: ["1 finger", "2 fingers"], object: "none", toSiteIds: ["Anus"], leads: null, otherPerson: null, depth: null },
  ],
  objects: [], grades: [], moods: [], abuseSteps: [], publicGrades: [], draft: null,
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
});
