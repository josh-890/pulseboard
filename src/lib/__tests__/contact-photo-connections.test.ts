import { describe, expect, it } from "vitest";
import { contactCatalogOf, contactValue, DEFAULT_CONNECTION_BONUS, fillsHerOpening, photoConnections } from "@/lib/contact-value";

// The opening rule per person (2026-12-15): on a described photo, openings / partners at once count for her across all
// the photo's acts, once — on her strongest opening act; the other acts leave them out.
const cat = contactCatalogOf(
  {
    sites: [{ id: "pussy", name: "Pussy", opening: "PUSSY" }, { id: "mouth", name: "Mouth", opening: "MOUTH" }],
    actions: [{ id: "insert", name: "insert", fills: true, extraGroups: [] }],
    siteActions: [{ siteId: "pussy", actionId: "insert", points: 0, pointsGiver: null }, { siteId: "mouth", actionId: "insert", points: 0, pointsGiver: null }],
    bonus: DEFAULT_CONNECTION_BONUS,
  },
  () => ({ points: 0, label: "" }),
  () => "object",
);
const pussy = { actor: { man: 1 }, target: { woman: "w1" }, siteId: "pussy", actionId: "insert", extraOptionIds: [] };
const mouth = { actor: { man: 2 }, target: { woman: "w1" }, siteId: "mouth", actionId: "insert", extraOptionIds: [] };

describe("openings at once per person across the photo", () => {
  it("counts her openings and partners over all the photo's sentences", () => {
    expect(photoConnections([pussy, mouth], "w1", cat)).toEqual({ openings: 2, partners: 2 });
    expect(photoConnections([pussy, mouth], "w2", cat)).toEqual({ openings: 0, partners: 0 });
    expect(fillsHerOpening([pussy], "w1", cat)).toBe(true);
  });
  it("adds them on the act given them, leaves them out where told", () => {
    expect(contactValue([pussy], "w1", cat, null, { connections: { openings: 2, partners: 2 } }).points).toBe(1);
    expect(contactValue([pussy, mouth], "w1", cat, null, { connections: "none" }).points).toBe(0);
    expect(contactValue([pussy, mouth], "w1", cat).points).toBe(1); // an old act: within the act, as before
  });
});
