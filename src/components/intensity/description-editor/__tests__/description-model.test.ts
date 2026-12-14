import { describe, expect, it } from "vitest";
import type { EditorData } from "@/lib/services/description-editor-service";
import { actionsFor, meansPortsOf, parseSentence, portsOf, targetsFor, withPerson, emptyDraft } from "../description-model";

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
  actions: ["insert", "touch", "kiss", "show", "lick"].map((id) => ({ id, name: id, rule: id === "show" ? "SHOW" : id === "insert" ? "INSERT" : "CONTACT", family: null, manners: [], extras: [] })),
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
});
