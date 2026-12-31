import { describe, expect, it } from "vitest";
import { areaOutline, groupsInAreaOrder, startsArea, WITHOUT_AREA, type AreaInput } from "@/lib/tag-areas";

const areas: AreaInput[] = [
  { id: "wf", name: "Workflow & judgment", sections: [{ id: "s1", name: "Workflow", inComposer: false, groupIds: ["workflow"] }] },
  {
    id: "cl",
    name: "Clothing",
    sections: [
      { id: "s2", name: "Garments", inComposer: true, groupIds: ["tops", "swim", "ghost"] },
      { id: "s3", name: "Outfit (set)", inComposer: false, groupIds: ["swim", "outfit"] },
      { id: "s4", name: "Empty", inComposer: true, groupIds: [] },
    ],
  },
];
const g = (id: string) => ({ id, name: id });
const groups = ["outfit", "torso", "swim", "workflow", "tops"].map(g);

describe("tag areas", () => {
  it("outlines areas in order, a group once, the rest under Without area", () => {
    const o = areaOutline(areas, groups);
    expect(o.map((a) => a.name)).toEqual(["Workflow & judgment", "Clothing", WITHOUT_AREA]);
    expect(o[1]!.sections.map((s) => [s.name, s.groups.map((x) => x.id)])).toEqual([
      ["Garments", ["tops", "swim"]],
      ["Outfit (set)", ["outfit"]],
      ["Empty", []],
    ]);
    expect(o[2]!.sections[0]!.groups.map((x) => x.id)).toEqual(["torso"]);
  });

  it("no Without area when every group has a home", () => {
    expect(areaOutline(areas, ["tops", "workflow"].map(g)).map((a) => a.name)).toEqual(["Workflow & judgment", "Clothing"]);
  });

  it("flat list with area names and heading starts", () => {
    const list = groupsInAreaOrder(areas, groups);
    expect(list.map((x) => `${x.area}:${x.id}`)).toEqual(["Workflow & judgment:workflow", "Clothing:tops", "Clothing:swim", "Clothing:outfit", `${WITHOUT_AREA}:torso`]);
    expect(list.map((_, i) => startsArea(list, i))).toEqual([true, true, false, false, true]);
  });
});
