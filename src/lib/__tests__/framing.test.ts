import { describe, expect, it } from "vitest";
import { framingSubject, suggestDetails, suggestFraming, type FramingTag } from "@/lib/framing";

// Framing ↔ Details (2026-12-13): the photo's shot suggests the Details size, the Details size the shot.
const T = (name: string, detailsSize: number): FramingTag => ({ id: name, name, detailsSize });
const tags = [T("wide-shot", 0), T("full-body", 1), T("cowboy-shot", 2), T("thigh-shot", 2), T("upper-body", 3), T("hip-shot", 3), T("lower-body", 3),
  T("portrait", 4), T("bust-shot", 4), T("pelvis-shot", 4), T("close-up", 5), T("detail", 5), T("macro", 6)];
const tag = (n: string) => tags.find((t) => t.name === n)!;

describe("the subject", () => {
  it("from her sentences' sites", () => {
    expect(framingSubject(["Pussy"])).toBe("pelvis");
    expect(framingSubject(["Pussy", "Anus"])).toBe("pelvis");
    expect(framingSubject(["Anus"])).toBe("anus");
    expect(framingSubject(["Breasts", "Nipples"])).toBe("breasts");
    expect(framingSubject(["Breasts", "Pussy"])).toBeNull();
    expect(framingSubject([])).toBeNull();
  });
});

describe("framing → Details", () => {
  it("the shot's size, one more for breasts, one less for the anus", () => {
    expect(suggestDetails(tag("pelvis-shot"), "pelvis")).toEqual({ kind: "size", details: 4, base: 4, shift: 0 });
    expect(suggestDetails(tag("bust-shot"), "breasts")).toEqual({ kind: "size", details: 5, base: 4, shift: 1 });
    expect(suggestDetails(tag("pelvis-shot"), "anus")).toEqual({ kind: "size", details: 3, base: 4, shift: -1 });
    expect(suggestDetails(tag("macro"), "breasts")).toMatchObject({ details: 6 });
  });
  it("a subject outside the shot's focus gives no size; no tag gives none", () => {
    expect(suggestDetails(tag("upper-body"), "pelvis")).toEqual({ kind: "outside", focus: "upper" });
    expect(suggestDetails(tag("portrait"), "breasts")).toEqual({ kind: "outside", focus: "head" });
    expect(suggestDetails(null, "pelvis")).toEqual({ kind: "none" });
  });
});

describe("Details → framing", () => {
  it("the shots of that zoom whose focus holds the subject, those first", () => {
    expect(suggestFraming(tags, 4, "pelvis").map((t) => t.name)).toEqual(["pelvis-shot"]);
    expect(suggestFraming(tags, 5, "breasts").map((t) => t.name)).toEqual(["bust-shot"]);
    expect(suggestFraming(tags, 3, "anus").map((t) => t.name)).toEqual(["pelvis-shot"]);
    expect(suggestFraming(tags, 5, "pelvis").map((t) => t.name)).toEqual(["detail"]);
    expect(suggestFraming(tags, 3, null).map((t) => t.name)).toEqual(["upper-body", "hip-shot", "lower-body"]);
  });
});
