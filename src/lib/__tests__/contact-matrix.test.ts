import { describe, expect, it } from "vitest";
import { contactValue, matrixCell, parseSiteActionMatrix, type ContactCatalog } from "@/lib/contact-value";

// Two extra groups of an action combined as a matrix at a port (2026-12-16): outer × inner labia at show · Pussy.
const m = { rows: ["closed", "yawning"], cols: ["hidden", "separated"], cells: [[0, null], [0.2, 0.5]] };
const cat: ContactCatalog = {
  sites: new Map([["pussy", { name: "Pussy", opening: "PUSSY" }]]),
  actions: new Map([["show", { name: "show", fills: false }]]),
  siteActions: new Map([["pussy|show", { points: 0, pointsGiver: null, matrix: parseSiteActionMatrix(m) }]]),
  extraOptions: new Map(["closed", "yawning", "hidden", "separated"].map((id) => [id, { name: id, points: 0, pointsGiver: null }])),
  objectLoad: () => ({ points: 0, label: "" }), objectName: () => "", bonus: { sameOpeningPartner: 0, sameOpeningObject: 0, openings: [], several: [], inTurn: 0 },
};
const show = (opts: string[]) => ({ actor: { woman: "w1" }, target: { woman: "w1" }, siteId: "pussy", actionId: "show", objectId: null, instrument: null, extraOptionIds: opts });

describe("the site-action matrix", () => {
  it("reads a stored matrix and rejects a malformed one", () => {
    expect(parseSiteActionMatrix(m)).toEqual(m);
    expect(parseSiteActionMatrix({ rows: ["a"], cols: ["b"], cells: [[1, 2]] })).toBeNull();
  });
  it("one option of each group picks the cell; a missing one or a blank cell adds nothing", () => {
    expect(matrixCell(parseSiteActionMatrix(m), ["yawning", "separated"])).toEqual({ row: "yawning", col: "separated", points: 0.5 });
    expect(matrixCell(parseSiteActionMatrix(m), ["yawning"])).toBeNull();
    expect(matrixCell(parseSiteActionMatrix(m), ["closed", "separated"])).toBeNull();
  });
  it("counts on her show sentence", () => {
    const r = contactValue([show(["yawning", "separated"])], "w1", cat);
    expect(r.points).toBe(0.5);
    expect(r.parts[0]).toContain("yawning × separated +0.5");
  });
});
