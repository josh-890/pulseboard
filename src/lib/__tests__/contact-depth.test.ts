import { describe, expect, it } from "vitest";
import { contactCatalogOf, contactValue, DEFAULT_CONNECTION_BONUS } from "@/lib/contact-value";

// Depth grades (2026-12-15): a sentence's depth counts the site's points for that grade.
const cat = contactCatalogOf(
  {
    sites: [{ id: "mouth", name: "Mouth", opening: "MOUTH", depthReach: ["barely inside", "significant", "maxed out"], depthPoints: [0, 0, 1] }],
    actions: [{ id: "insert", name: "insert", fills: true, extraGroups: [] }],
    siteActions: [{ siteId: "mouth", actionId: "insert", points: 0, pointsGiver: null }],
    bonus: DEFAULT_CONNECTION_BONUS,
  },
  () => ({ points: 0, label: "" }),
  () => "object",
);
const c = (depth: string | null) => ({ actor: { man: 1 }, target: { woman: "w1" }, siteId: "mouth", actionId: "insert", extraOptionIds: [], depth });

describe("depth grades", () => {
  it("count the site's points for the grade, nothing without one", () => {
    expect(contactValue([c("maxed out")], "w1", cat)).toMatchObject({ points: 1, parts: [expect.stringContaining("maxed out +1")] });
    expect(contactValue([c("significant")], "w1", cat).points).toBe(0);
    expect(contactValue([c(null)], "w1", cat).points).toBe(0);
  });
});
