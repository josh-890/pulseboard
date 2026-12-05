import { describe, expect, it } from "vitest";
import { poseEmphasisOf, poseVariantSlots, poseViewOf, sectionOfTag, suggestBaseFrom, type ComposerCatalog, type ComposerTag } from "@/lib/composer";

// A pose sketch's group proposed from the tags it illustrates (2026-12-05)
describe("suggestBaseFrom", () => {
  const base = ["standing", "sitting", "kneeling"];
  const parents: Record<string, string[]> = { seiza: ["kneeling", "sitting"], "arms-up": [], "on-heels": ["seiza"] };

  it("a Base posture tag is its own group", () => {
    expect(suggestBaseFrom(base, parents, ["arms-up", "kneeling"])).toBe("kneeling");
  });

  it("a tag under a Base posture proposes it, at any depth — the first parent first", () => {
    expect(suggestBaseFrom(base, parents, ["seiza"])).toBe("kneeling");
    expect(suggestBaseFrom(base, parents, ["on-heels"])).toBe("kneeling");
  });

  it("no tag leads to one: Unsorted", () => {
    expect(suggestBaseFrom(base, parents, ["arms-up"])).toBeNull();
    expect(suggestBaseFrom(base, parents, [])).toBeNull();
  });
});

// Placeholders of a base sketch's variants (2026-12-06)
describe("poseVariantSlots", () => {
  const t = (id: string, groupId: string): ComposerTag => ({ id, name: id, description: null, groupId, parentIds: [] });
  const catalog: ComposerCatalog = {
    paths: [
      {
        id: "fig",
        name: "Figure",
        tileAspect: "1:1",
        pinned: false,
        sections: [
          { id: "s-base", name: "Base posture", kind: "TILES", passable: false, groupIds: ["g-base"], view: "side" },
          { id: "s-legs", name: "Legs", kind: "TILES", passable: false, groupIds: ["g-legs"], view: "front" },
          { id: "s-torso", name: "Torso", kind: "TILES", passable: false, groupIds: ["g-torso"], view: "side" },
          { id: "s-named", name: "Named forms", kind: "TILES", passable: false, groupIds: ["g-named"], view: null },
        ],
      },
    ],
    groups: {
      "g-base": { id: "g-base", name: "Posture", isExclusive: true, tagIds: ["sitting", "standing"] },
      "g-legs": { id: "g-legs", name: "Leg position", isExclusive: false, tagIds: ["legs-apart", "standing-on-one-leg"] },
      "g-torso": { id: "g-torso", name: "Torso lean", isExclusive: false, tagIds: ["leaning-back"] },
      "g-named": { id: "g-named", name: "Named forms", isExclusive: false, tagIds: ["seiza"] },
    },
    tags: Object.fromEntries(
      [t("sitting", "g-base"), t("standing", "g-base"), t("legs-apart", "g-legs"), t("standing-on-one-leg", "g-legs"), t("leaning-back", "g-torso"), t("seiza", "g-named")].map((x) => [x.id, x]),
    ),
    stateRules: [],
    // Under sitting, standing on one leg cannot occur
    relevance: { sitting: { "TAG:standing-on-one-leg": "IMPOSSIBLE" } },
  };

  it("front: the front sections' values the Composer shows under the posture", () => {
    expect(poseVariantSlots(catalog, "sitting", "front").map((s) => [s.section.name, s.tagIds])).toEqual([["Legs", ["legs-apart"]]]);
  });

  it("side: not the Base posture section itself, and no section without a view", () => {
    expect(poseVariantSlots(catalog, "sitting", "side").map((s) => s.section.name)).toEqual(["Torso"]);
  });

  it("the narrowest view wins: value, else facet, else section", () => {
    const c: ComposerCatalog = {
      ...catalog,
      groups: { ...catalog.groups, "g-legs": { ...catalog.groups["g-legs"], view: "side" } },
      tags: { ...catalog.tags, "legs-apart": { ...catalog.tags["legs-apart"], view: "front" }, "leaning-back": { ...catalog.tags["leaning-back"], view: "none" } },
    };
    expect(poseViewOf(catalog, "legs-apart")).toBe("front");
    expect(poseViewOf(c, "legs-apart")).toBe("front");
    expect(poseViewOf(c, "standing-on-one-leg")).toBe("side");
    expect(poseViewOf(c, "leaning-back")).toBeNull();
    expect(poseViewOf(c, "seiza")).toBeNull();
    // Placeholders follow: under standing, the side view now holds the facet's other value
    expect(poseVariantSlots(c, "standing", "side").map((s) => [s.section.name, s.tagIds])).toEqual([["Legs", ["standing-on-one-leg"]]]);
    expect(poseVariantSlots(c, "standing", "front").map((s) => [s.section.name, s.tagIds])).toEqual([["Legs", ["legs-apart"]]]);
  });

  it("emphasis from the facet's name, else the section's", () => {
    const c: ComposerCatalog = { ...catalog, groups: { ...catalog.groups, "g-torso": { ...catalog.groups["g-torso"], name: "Knees" } } };
    expect(poseEmphasisOf(catalog, "leaning-back")).toEqual(["torso"]);
    expect(poseEmphasisOf(c, "leaning-back")).toEqual(["lLeg", "rLeg"]);
  });

  it("the section of a tag", () => {
    expect(sectionOfTag(catalog, "leaning-back")?.name).toBe("Torso");
    expect(sectionOfTag(catalog, "nope")).toBeNull();
  });
});
