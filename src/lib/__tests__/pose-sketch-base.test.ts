import { describe, expect, it } from "vitest";
import { suggestBaseFrom } from "@/lib/composer";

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
