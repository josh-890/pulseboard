import { describe, expect, it } from "vitest";
import { abuseFrameValue } from "@/lib/photo-act-value";

// The abuse frame per role (2026-12-13): the one who does it is lifted to the frame step's gives value.
describe("abuse frame value", () => {
  const b1 = { valueSelf: null, valueReceives: 8, valueGives: 4 };
  it("lifts the receiver to receives, the doer to gives, herself to self", () => {
    expect(abuseFrameValue(b1, "RECEIVES")).toBe(8);
    expect(abuseFrameValue(b1, "BOTH")).toBe(8);
    expect(abuseFrameValue(b1, "GIVES")).toBe(4);
    expect(abuseFrameValue({ ...b1, valueSelf: 6 }, "SELF")).toBe(6);
  });
  it("a frame step without a gives value lifts the doer as before (to receives)", () => {
    expect(abuseFrameValue({ ...b1, valueGives: null }, "GIVES")).toBe(8);
  });
});
