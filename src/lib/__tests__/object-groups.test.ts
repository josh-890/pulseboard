import { describe, expect, it } from "vitest";
import { ancestry, childrenOf, groupOptions, groupPath, heightOf, parentProblem, subtreeIds, type ObjectGroupNode } from "@/lib/object-groups";

const g = (id: string, parentId: string | null, sortOrder = 0): ObjectGroupNode => ({ id, name: id[0]!.toUpperCase() + id.slice(1), parentId, sortOrder });
// everyday › household › kitchen; everyday › food; toys; body
const groups = [g("toys", null, 1), g("everyday", null, 0), g("household", "everyday", 1), g("food", "everyday", 0), g("kitchen", "household"), g("body", null, 2)];

describe("object groups as a tree", () => {
  it("children in their order, ancestry and path", () => {
    expect(childrenOf(groups, null).map((x) => x.id)).toEqual(["everyday", "toys", "body"]);
    expect(childrenOf(groups, "everyday").map((x) => x.id)).toEqual(["food", "household"]);
    expect(ancestry(groups, "kitchen").map((x) => x.id)).toEqual(["everyday", "household", "kitchen"]);
    expect(groupPath(groups, "kitchen")).toBe("Everyday › Household › Kitchen");
    expect(groupPath(groups, null)).toBe("");
  });

  it("subtree and height", () => {
    expect(subtreeIds(groups, "everyday").sort()).toEqual(["everyday", "food", "household", "kitchen"]);
    expect(heightOf(groups, "everyday")).toBe(3);
    expect(heightOf(groups, "toys")).toBe(1);
  });

  it("three levels at most, and never under itself", () => {
    expect(parentProblem(groups, "toys", "kitchen")).toMatch(/3 levels/); // would be a 4th level
    expect(parentProblem(groups, "toys", "household")).toBeNull(); // the 3rd
    expect(parentProblem(groups, "household", "toys")).toBeNull(); // household + kitchen under toys: 3
    expect(parentProblem(groups, "everyday", "toys")).toMatch(/3 levels/); // everyday spans 3 itself
    expect(parentProblem(groups, "everyday", "kitchen")).toMatch(/itself/);
    expect(parentProblem(groups, "kitchen", null)).toBeNull();
  });

  it("options in tree order with paths", () => {
    expect(groupOptions(groups).map((o) => `${o.level}:${o.path}`)).toEqual([
      "0:Everyday", "1:Everyday › Food", "1:Everyday › Household", "2:Everyday › Household › Kitchen", "0:Toys", "0:Body",
    ]);
  });
});
