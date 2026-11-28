import { describe, expect, it } from "vitest";
import { actKey, quickActsOf } from "../photo-intensity";

const act = (id: string, level: number) => ({ id, name: id, level, scenarioName: "Solo" });
const acts = new Map([act("opening", 4), act("fisting", 6), act("tease", 1), act("gaping", 7)].map((a) => [a.id, a]));

describe("quickActsOf", () => {
  const leads = [
    { contributionId: "c1", personId: "mia" },
    { contributionId: "c2", personId: "eva" },
  ];
  const ticks = new Set([actKey("c1", "opening"), actKey("c1", "fisting"), actKey("c2", "fisting"), actKey("c2", "tease"), actKey("c9", "gaping")]);
  const linked = new Map([
    [actKey("c1", "fisting"), 3],
    [actKey("c2", "fisting"), 2],
    [actKey("c1", "opening"), 1],
  ]);

  it("lists the acts ticked for the leads in hand, highest first, with who has them and their photos", () => {
    const q = quickActsOf(leads, ticks, linked, acts, []);
    expect(q.map((x) => x.act.id)).toEqual(["fisting", "opening", "tease"]);
    expect(q[0]!.personIds).toEqual(["mia", "eva"]);
    expect(q[0]!.linkedCount).toBe(5);
    expect(q[2]!.personIds).toEqual(["eva"]);
    expect(q[2]!.linkedCount).toBe(0);
  });

  it("puts the recently used first, most recent first", () => {
    const q = quickActsOf(leads, ticks, linked, acts, ["tease", "opening"]);
    expect(q.map((x) => x.act.id)).toEqual(["tease", "opening", "fisting"]);
  });

  it("offers nothing for leads without ticks", () => {
    expect(quickActsOf([{ contributionId: "c3", personId: "x" }], ticks, linked, acts, [])).toEqual([]);
  });
});
