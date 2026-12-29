import { describe, expect, it } from "vitest";
import { editDistance, rankTags, suggestCreateGroups, tagMatches, wordTier, type RankFields } from "@/lib/tag-rank";

type T = RankFields & { id: string; groupId: string };
const tag = (id: string, name: string, group: string, extra: Partial<T> = {}): T => ({ id, name, group, groupId: group, ...extra });
const names = (hits: { tag: T }[]) => hits.map((h) => h.tag.name);
const rank = (q: string, tags: T[]) => rankTags(q, tags, (t) => t);

// the shape of the xpulse catalogue that buried "theme-scenic" (2026-12-29)
const CATALOGUE: T[] = [
  tag("1", "orgasm-denial", "Bondage & Discipline"),
  tag("2", "shibari", "Bondage & Discipline"),
  tag("3", "close-up", "Framing", { fits: true, usage: 40 }),
  tag("4", "theme-scenic", "Theme", { usage: 12 }),
  tag("5", "behind-the-scenes", "Theme", { usage: 3 }),
  tag("6", "outdoor", "Setting", { usage: 30, aliases: ["outside"] }),
  tag("7", "material-denim", "Outfit material"),
  tag("8", "outfit-red", "Outfit color", { fits: true, usage: 5 }),
  tag("9", "outfit-beige", "Outfit color", { fits: true, usage: 1 }),
  tag("10", "legs-out", "Leg position", { fits: true, usage: 50 }),
];

describe("wordTier", () => {
  it("exact · prefix · word start · contained", () => {
    expect(wordTier("outdoor", "outdoor")?.tier).toBe(0);
    expect(wordTier("outdoor", "out")?.tier).toBe(1);
    expect(wordTier("theme-scenic", "sceni")).toEqual({ tier: 2, range: [6, 11] });
    expect(wordTier("behind-the-scenes", "cen")?.tier).toBe(3);
    expect(wordTier("shibari", "sceni")).toBeNull();
  });
});

describe("rankTags", () => {
  it("'sceni' finds theme-scenic alone — not whole groups by their name", () => {
    const { hits, similar } = rank("sceni", CATALOGUE);
    expect(names(hits)).toEqual(["theme-scenic"]);
    expect(hits[0]!.ranges).toEqual([[6, 11]]);
    expect(names(similar)).not.toContain("orgasm-denial");
  });

  it("a prefix beats a word start beats a contained word; the level and usage break ties", () => {
    const { hits } = rank("out", CATALOGUE);
    // prefix: outdoor, outfit-red, outfit-beige (fits + usage first) · word start: legs-out
    expect(names(hits)).toEqual(["outfit-red", "outfit-beige", "outdoor", "legs-out"]);
  });

  it("exact first; spaces count as '-'", () => {
    expect(names(rank("theme scenic", CATALOGUE).hits)[0]).toBe("theme-scenic");
    expect(rank("theme scenic", CATALOGUE).hits[0]!.tier).toBe(0);
    expect(names(rank("scenic theme", CATALOGUE).hits)).toEqual(["theme-scenic"]);
  });

  it("an alias finds the tag and says which", () => {
    const { hits } = rank("outsi", CATALOGUE);
    expect(names(hits)).toEqual(["outdoor"]);
    expect(hits[0]!.alias).toBe("outside");
    expect(hits[0]!.aliasRanges).toEqual([[0, 5]]);
  });

  it("a typo comes as Similar only while the hits are few", () => {
    const { hits, similar } = rank("scneic", CATALOGUE);
    expect(hits).toEqual([]);
    expect(names(similar)).toEqual(["theme-scenic"]);
    // short words get no typo allowance
    expect(rank("ouf", CATALOGUE).similar).toEqual([]);
    // enough hits → no Similar
    expect(rankTags("out", CATALOGUE, (t) => t, { fuzzyBelow: 3 }).similar).toEqual([]);
  });

  it("the group only with group:, the syntax still filters", () => {
    expect(rank("theme", CATALOGUE).hits.map((h) => h.tag.name)).toEqual(["theme-scenic"]);
    expect(names(rank("group:theme", CATALOGUE).hits).sort()).toEqual(["behind-the-scenes", "theme-scenic"]);
    expect(names(rank("out !red", CATALOGUE).hits)).toEqual(["outfit-beige", "outdoor", "legs-out"]);
    expect(names(rank("=outdoor", CATALOGUE).hits)).toEqual(["outdoor"]);
  });

  it("an empty query gives nothing", () => {
    expect(rank("  ", CATALOGUE)).toEqual({ hits: [], similar: [] });
  });
});

describe("tagMatches", () => {
  it("name and alias, not the group", () => {
    expect(tagMatches("sceni", { name: "theme-scenic", group: "Theme" })).toBe(true);
    expect(tagMatches("bondage", { name: "shibari", group: "Bondage & Discipline" })).toBe(false);
    expect(tagMatches("outside", { name: "outdoor", aliases: ["outside"] })).toBe(true);
  });
});

describe("editDistance", () => {
  it("counts a swap as one", () => {
    expect(editDistance("scneic", "scenic")).toBe(1);
    expect(editDistance("abc", "abcdef")).toBe(3);
  });
});

describe("suggestCreateGroups", () => {
  const groups = ["Theme", "Setting", "Outfit color", "Outfit material", "Framing"].map((id) => ({ id }));
  const sug = (name: string, last: string | null = null) =>
    suggestCreateGroups(name, CATALOGUE, (t) => t, groups, last).map((s) => [s.group.id, s.reasons[0]]);

  it("the prefix's group first", () => {
    expect(sug("outfit-green")[0]).toEqual(["Outfit color", "prefix outfit-"]);
  });

  it("similar tags' groups, then the last used", () => {
    const s = sug("beach-scenic", "Framing");
    expect(s[0]).toEqual(["Theme", "similar: theme-scenic"]);
    expect(s.at(-1)).toEqual(["Framing", "last used"]);
  });

  it("a name like nothing gets the last used only", () => {
    expect(sug("zebra", "Setting")).toEqual([["Setting", "last used"]]);
  });
});
