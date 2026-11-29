import { describe, expect, it } from "vitest";
import { compareHref, entriesMoved, familyOf, levelWallEntries, levelWallRows, neighboursOf, parseCompareKeys, rowOf, type WallAct } from "@/lib/intensity-level-wall";
import type { AtlasLink } from "@/lib/intensity-atlas";

const acts: WallAct[] = [
  { id: "pose", name: "Pose", level: 3, scenarioId: "solo", actlets: [{ id: "arch", name: "Arched", points: 0.5 }, { id: "give", name: "giving", points: 1 }] },
  { id: "kiss", name: "Kiss", level: 4, scenarioId: "gg", actlets: [] },
  { id: "toy", name: "Toy", level: 6, scenarioId: "solo", actlets: [] },
];
const link = (actId: string, mediaItemId: string, actletIds: string[] = [], isAnchor = false): AtlasLink & { actId: string } => ({
  actId,
  contributionActId: `ca-${actId}`,
  mediaItemId,
  personId: "p",
  actletIds,
  isAnchor,
});

describe("levelWallEntries", () => {
  const links = [
    link("pose", "m1"),
    link("pose", "m2"),
    link("pose", "m3"),
    link("pose", "m4"),
    link("pose", "m5", ["arch"]),
    link("pose", "m6", ["arch"], true),
    link("pose", "m7", ["give", "arch"]),
    link("kiss", "m8"),
  ];

  it("one entry per band rated, at its level, with the step the actlets add (in the act's order)", () => {
    const entries = levelWallEntries(acts, links, false);
    expect(entries.map((e) => [e.key, e.level, e.step, e.actlets.map((a) => a.name)])).toEqual([
      ["pose:", 3, 0, []],
      ["pose:arch", 3.5, 0.5, ["Arched"]],
      ["pose:arch+give", 4.5, 1.5, ["Arched", "giving"]],
      ["kiss:", 4, 0, []],
    ]);
  });

  it("shows the anchors; without any, the three latest as samples", () => {
    const entries = levelWallEntries(acts, links, false);
    expect(entries[0]!.shown).toEqual([
      { mediaItemId: "m1", sample: true },
      { mediaItemId: "m2", sample: true },
      { mediaItemId: "m3", sample: true },
    ]);
    expect(entries[0]!.photos).toBe(4);
    expect(entries[1]!.shown).toEqual([{ mediaItemId: "m6", sample: false }]);
  });

  it("adds the acts with no photo as gaps only when asked", () => {
    expect(levelWallEntries(acts, links, false).some((e) => e.gap)).toBe(false);
    const gaps = levelWallEntries(acts, links, true).filter((e) => e.gap);
    expect(gaps.map((e) => [e.key, e.level, e.photos])).toEqual([["toy:", 6, 0]]);
  });

  it("counts what a change moves: an act's level its family, an actlet's points the entries holding it", () => {
    const entries = levelWallEntries(acts, links, true);
    expect(entriesMoved(entries, { actId: "pose" })).toBe(3);
    expect(entriesMoved(entries, { actletId: "arch" })).toBe(2);
    expect(entriesMoved(entries, { actletId: "give" })).toBe(1);
  });
});

describe("levelWallRows", () => {
  it("every half step from the lowest to the highest, empty ones too", () => {
    expect(levelWallRows([{ level: 3 }, { level: 4.5 }, { level: 3.5 }])).toEqual([3, 3.5, 4, 4.5]);
    expect(levelWallRows([])).toEqual([]);
  });
});

describe("compare presets", () => {
  const links = [
    link("pose", "m1"),
    link("pose", "m5", ["arch"]),
    link("pose", "m7", ["give", "arch"]),
    link("kiss", "m8"),
    link("toy", "m9"),
  ];
  const acts2: WallAct[] = [...acts, { id: "lick", name: "Lick", level: 3.5, scenarioId: "gg", actlets: [] }];
  const entries = levelWallEntries(acts2, [...links, link("lick", "m10")], true);

  it("the family: the act alone and its combinations, by level", () => {
    expect(familyOf(entries, "pose:arch").map((e) => e.key)).toEqual(["pose:", "pose:arch", "pose:arch+give"]);
  });

  it("the row: the same level in every scenario", () => {
    expect(rowOf(entries, "pose:arch").map((e) => e.key)).toEqual(["lick:", "pose:arch"]);
  });

  it("the neighbours: the nearest level below and above in the scenario", () => {
    expect(neighboursOf(entries, "pose:arch").map((e) => e.key)).toEqual(["pose:", "pose:arch", "pose:arch+give"]);
    expect(neighboursOf(entries, "toy:").map((e) => e.key)).toEqual(["pose:arch+give", "toy:"]);
    expect(neighboursOf(entries, "kiss:").map((e) => e.key)).toEqual(["lick:", "kiss:"]);
  });

  it("a compare link round-trips, distinct, combo keys in order", () => {
    expect(compareHref(["pose:", "pose:arch+give"])).toBe("/atlas/intensity/compare?e=pose:,pose:arch+give");
    expect(parseCompareKeys("pose:,pose:give+arch,pose:arch give,bad,:x").map((k) => k.key)).toEqual(["pose:", "pose:arch+give"]);
  });
});
