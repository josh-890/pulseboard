import { describe, expect, it } from "vitest";
import { hasUnshownParents, impliedBy, unshownParents, withExtraParent, type RelTag } from "@/lib/tag-relations";

const t = (id: string, groupId: string, parentId: string | null = null, extraParentIds: string[] = []): RelTag => ({ id, groupId, parentId, extraParentIds });
const swimsuit = t("swimsuit", "swim");
const bikini = t("bikini", "swim", "swimsuit");
const bottoms = t("bikini-bottoms", "outfit", "bikini");
const lift = t("clothes-lift", "lift");
const bikiniLift = t("bikini-lift", "lift", "clothes-lift", ["bikini"]);
const all = [swimsuit, bikini, bottoms, lift, bikiniLift];
const byId = new Map(all.map((x) => [x.id, x]));

describe("tag relations", () => {
  it("the tree shows a same-group parent; another group's parent and further parents are listed", () => {
    expect(unshownParents(bikini, byId)).toEqual([]);
    expect(unshownParents(bottoms, byId)).toEqual(["bikini"]);
    expect(unshownParents(bikiniLift, byId)).toEqual(["bikini"]);
    expect(hasUnshownParents(swimsuit, byId)).toBe(false);
    expect(hasUnshownParents(bikiniLift, byId)).toBe(true);
  });

  it("implied by: every tag right under it, any group, own or further parent", () => {
    expect(impliedBy("bikini", all).map((x) => x.id)).toEqual(["bikini-bottoms", "bikini-lift"]);
    expect(impliedBy("swimsuit", all).map((x) => x.id)).toEqual(["bikini"]);
  });

  it("adding a further parent skips duplicates, the own parent and itself", () => {
    expect(withExtraParent(bikiniLift, "swimsuit")).toEqual(["bikini", "swimsuit"]);
    expect(withExtraParent(bikiniLift, "bikini")).toEqual(["bikini"]);
    expect(withExtraParent(bikiniLift, "clothes-lift")).toEqual(["bikini"]);
    expect(withExtraParent(bikiniLift, "bikini-lift")).toEqual(["bikini"]);
  });
});
