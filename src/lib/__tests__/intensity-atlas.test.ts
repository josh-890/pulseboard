import { describe, expect, it } from "vitest";
import { atlasBands, atlasByPerson, comboKey, orderBands, type AtlasLink } from "@/lib/intensity-atlas";

const act = { name: "Pose", level: 3 };
const actlets = [
  { id: "b", name: "Arched", points: 0.5 },
  { id: "a", name: "Close", points: 0 },
  { id: "g", name: "giving", points: 1 },
];
const link = (mediaItemId: string, personId: string, actletIds: string[] = [], isAnchor = false): AtlasLink => ({
  contributionActId: `ca-${personId}`,
  mediaItemId,
  personId,
  actletIds,
  isAnchor,
});

describe("atlasBands", () => {
  it("bands by combination at the lifted level, rising — the act alone first at its level", () => {
    const bands = atlasBands(act, actlets, [link("m1", "p"), link("m2", "p", ["a"]), link("m3", "q", ["b", "a"]), link("m4", "q", ["g"])]);
    expect(bands.map((b) => [b.name, b.level, b.tiles.map((t) => t.mediaItemId)])).toEqual([
      ["Pose", 3, ["m1"]],
      ["Pose · Close", 3, ["m2"]],
      ["Pose · Close + Arched", 3.5, ["m3"]],
      ["Pose · giving", 4, ["m4"]],
    ]);
    expect(orderBands(bands, "desc").map((b) => b.name)).toEqual(["Pose · giving", "Pose · Close + Arched", "Pose", "Pose · Close"]);
  });

  it("shows a photo once per band with everyone it is evidence for; anchored if any link is", () => {
    const [band] = atlasBands(act, actlets, [link("m1", "p"), link("m1", "q", [], true)]);
    expect(band!.tiles).toHaveLength(1);
    expect(band!.tiles[0]!.personIds).toEqual(["p", "q"]);
    expect(band!.tiles[0]!.isAnchor).toBe(true);
  });

  it("puts one photo in two bands when its people show the act differently (giving / receiving)", () => {
    const bands = atlasBands(act, actlets, [link("m1", "p", ["g"]), link("m1", "q")]);
    expect(bands.map((b) => b.key)).toEqual(["", "g"]);
  });

  it("keys a mark set in a stable order", () => {
    expect(comboKey(["b", "a"])).toBe("a+b");
    expect(comboKey([])).toBe("");
  });
});

describe("atlasByPerson", () => {
  it("groups by person, by name — a photo of two shows under each", () => {
    const bands = atlasBands(act, actlets, [link("m1", "p"), link("m1", "q"), link("m2", "q", ["b"])]);
    const names: Record<string, string> = { p: "Zoe", q: "Ann" };
    const people = atlasByPerson(bands, (id) => names[id]!);
    expect(people.map((x) => [x.name, x.tiles.map((t) => `${t.mediaItemId}@${t.band.key}`)])).toEqual([
      ["Ann", ["m1@", "m2@b"]],
      ["Zoe", ["m1@"]],
    ]);
  });
});
