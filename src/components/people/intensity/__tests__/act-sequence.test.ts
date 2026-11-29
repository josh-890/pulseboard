import { describe, expect, it } from "vitest";
import { actEntries, ladder, type ActEntry } from "../act-sequence";
import type { PersonIntensityData } from "../types";

const photo = (id: string, actletIds: string[] = []) => ({ id, thumbUrl: `/${id}.jpg`, focalX: null, focalY: null, sessionId: "s", actletIds });
const act = (id: string, level: number, photos: string[], scenarioId = "solo"): ActEntry => ({
  id,
  name: id,
  description: null,
  level,
  scenarioId,
  scenarioName: scenarioId,
  photos: photos.map((id) => photo(id)),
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

describe("actEntries with actlets (2026-11-29)", () => {
  const data = {
    summary: { reached: { flaunt: { count: 1, best: 2.5, first: null } } },
    scenarios: [
      {
        id: "solo",
        name: "Solo",
        acts: [
          { id: "flaunt", name: "Flaunting", description: null, level: 2.5, actlets: [{ id: "close", name: "Close-up", points: 0 }, { id: "wide", name: "Wide", points: 1 }] },
        ],
      },
    ],
    evidence: { flaunt: [photo("p1"), photo("p2", ["close"]), photo("p3", ["close", "wide"]), photo("p4", ["close"])] },
  } as unknown as PersonIntensityData;

  it("splits an act's photos by the actlets shown together — each combination an entry at its level", () => {
    const entries = actEntries(data);
    expect(entries.map((e) => [e.name, e.level, e.photos.map((p) => p.id)])).toEqual([
      ["Flaunting · Close-up + Wide", 3.5, ["p3"]],
      // Same level: more photos first, as for any acts
      ["Flaunting · Close-up", 2.5, ["p2", "p4"]],
      ["Flaunting", 2.5, ["p1"]],
    ]);
  });

  it("leaves the act alone out when every photo of it carries actlets", () => {
    const onlyMarked = { ...data, evidence: { flaunt: [photo("p2", ["close"])] } } as unknown as PersonIntensityData;
    expect(actEntries(onlyMarked).map((e) => e.name)).toEqual(["Flaunting · Close-up"]);
  });
});
