import { describe, expect, it } from "vitest";
import { ladder, type ActEntry } from "../act-sequence";

const photo = (id: string) => ({ id, thumbUrl: `/${id}.jpg`, focalX: null, focalY: null, sessionId: "s" });
const act = (id: string, level: number, photos: string[], scenarioId = "solo"): ActEntry => ({
  id,
  name: id,
  description: null,
  level,
  scenarioId,
  scenarioName: scenarioId,
  photos: photos.map(photo),
  reached: undefined,
});

describe("ladder", () => {
  // Entries arrive as actEntries orders them: highest first, then more photos
  const entries = [act("prolapse", 8.5, ["p1", "p2"]), act("fisting", 8.5, ["p2", "p3"]), act("gaping", 8.5, []), act("opening", 5, ["p3", "p4"]), act("tease", 2, ["p5"])];
  const scale = [{ value: 8.5, title: "Integrity", description: null }];

  it("bands by level, highest first, with ghost acts kept and the scale title", () => {
    const bands = ladder(entries, scale, []);
    expect(bands.map((b) => b.level)).toEqual([8.5, 5, 2]);
    expect(bands[0]!.acts.map((a) => a.entry.id)).toEqual(["prolapse", "fisting", "gaping"]);
    expect(bands[0]!.title).toBe("Integrity");
    expect(bands[1]!.title).toBeNull();
  });

  it("places each photo once, under its highest act", () => {
    const bands = ladder(entries, scale, []);
    const owned = (id: string) => bands.flatMap((b) => b.acts).find((a) => a.entry.id === id)!.owned.map((p) => p.id);
    expect(owned("prolapse")).toEqual(["p1", "p2"]);
    expect(owned("fisting")).toEqual(["p3"]);
    expect(owned("opening")).toEqual(["p4"]);
    expect(bands.map((b) => b.photos)).toEqual([3, 1, 1]);
  });

  it("heads each zone's highest band with its boundary and drops boundaries with nothing in their zone", () => {
    const boundaries = [
      { value: 3, title: "Nude", description: null },
      { value: 4, title: "Empty zone", description: null },
      { value: 5, title: "Sexual", description: null },
      { value: 8.5, title: "Integrity", description: null },
      { value: 10, title: "Above all", description: null },
    ];
    const bands = ladder(entries, scale, boundaries);
    expect(bands.map((b) => b.boundaryAbove?.title ?? null)).toEqual(["Integrity", "Sexual", null]);
  });
});
