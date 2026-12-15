import { describe, expect, it } from "vitest";
import { DEFAULT_DETAILS, detailsOf } from "../sentence-details";

// The "+" details (2026-12-15): a verb offers its family's details, with its own switches on top.
describe("the details a verb offers", () => {
  it("follows its family", () => {
    expect(detailsOf(DEFAULT_DETAILS.SHOW, [], [])).toEqual(["ways", "grade"]);
    expect(detailsOf(DEFAULT_DETAILS.INSERT, [], [])).toContain("depth");
  });
  it("switches single details on or off", () => {
    expect(detailsOf(DEFAULT_DETAILS.SHOW, ["leads"], ["grade"])).toEqual(["leads", "ways"]);
  });
  it("without a family takes the plain defaults", () => {
    expect(detailsOf(null, [], [])).toEqual(DEFAULT_DETAILS.NONE);
  });
});
