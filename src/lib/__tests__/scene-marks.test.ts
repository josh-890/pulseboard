import { describe, expect, it } from "vitest";
import { resolveDescription } from "@/lib/scene-derive";

// Person marks (2026-12-15): the Szene's are inherited by its photos unless switched off there; a photo adds its own.
const frames = { sceneDescription: null, publicId: null, sessionPublicId: null, moods: {}, absent: [], played: [], marks: { w1: ["atm"] } };
const stored = (persons: unknown[]) => ({ sentences: [], persons, focus: null, exposure: null, details: null, publicId: null, sitsOff: [] });

describe("person marks", () => {
  it("inherits the Szene's marks", () => {
    const r = resolveDescription(stored([]) as never, frames as never, {} as never);
    expect(r.persons.find((p) => "w" in p.ref && p.ref.w === "w1")?.markIds).toEqual(["atm"]);
  });
  it("switches the Szene's off on a photo and adds the photo's own", () => {
    const own = { ref: { w: "w1" }, aroused: false, visibleSigns: false, moodId: null, abuseStepId: null, markIds: ["orgasm"], marksOff: ["atm"] };
    const r = resolveDescription(stored([own]) as never, frames as never, {} as never);
    expect(r.persons[0]?.markIds).toEqual(["orgasm"]);
  });
});
