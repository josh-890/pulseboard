import { describe, expect, it } from "vitest";
import { parseTagQuery, predicateLabel, renameInTagQuery, serializeTagQuery } from "@/lib/tag-query";

const parse = (s: string) => parseTagQuery(s).query;

describe("parseTagQuery", () => {
  it("reads bare names and group:tag terms as AND clauses", () => {
    expect(parse("beach outfit:bikini")).toEqual({
      all: [
        { any: [{ group: null, tag: "beach", exact: false, source: "any" }] },
        { any: [{ group: "outfit", tag: "bikini", exact: false, source: "any" }] },
      ],
      none: [],
      predicates: [],
    });
  });

  it("reads a comma list as one OR clause", () => {
    expect(parse("location:beach,pool").all).toEqual([
      {
        any: [
          { group: "location", tag: "beach", exact: false, source: "any" },
          { group: "location", tag: "pool", exact: false, source: "any" },
        ],
      },
    ]);
  });

  it("joins every ~token into one OR clause, appended last", () => {
    const q = parse("~pool framing:portrait ~outfit:bikini");
    expect(q.all).toHaveLength(2);
    expect(q.all[1].any.map((t) => t.tag)).toEqual(["pool", "bikini"]);
  });

  it("reads exclusion, exact, level and wildcard", () => {
    const q = parse("-setting:studio @session:=mood-light:night outfit:*");
    expect(q.none).toEqual([{ group: "setting", tag: "studio", exact: false, source: "any" }]);
    expect(q.all[0].any[0]).toEqual({ group: "mood-light", tag: "night", exact: true, source: "session" });
    expect(q.all[1].any[0]).toEqual({ group: "outfit", tag: "*", exact: false, source: "any" });
  });

  it("keeps quoted names together and lower-cases", () => {
    expect(parse('"Golden Hour" mood-light:"Low key"').all.map((c) => c.any[0])).toEqual([
      { group: null, tag: "golden hour", exact: false, source: "any" },
      { group: "mood-light", tag: "low key", exact: false, source: "any" },
    ]);
  });

  it("separates predicates from tags", () => {
    const q = parse("is:fav rating>=4 beach");
    expect(q.predicates).toEqual([
      { key: "is", op: ":", value: "fav" },
      { key: "rating", op: ">=", value: "4" },
    ]);
    expect(q.all).toHaveLength(1);
  });

  it("reads act: with a scenario, quoted for spaces, and writes it back the same", () => {
    const q = parse('act:"G-G/Kiss on the lips"');
    expect(q.predicates).toEqual([{ key: "act", op: ":", value: "G-G/Kiss on the lips" }]);
    expect(serializeTagQuery(q)).toBe('act:"G-G/Kiss on the lips"');
  });

  it("reads intensity overall and within a scenario, writes it back, and labels the chip", () => {
    const q = parse('intensity>=6.5 intensity:G-G>=5 intensity:"Special one<3"');
    expect(q.predicates).toEqual([
      { key: "intensity", op: ">=", value: "6.5" },
      { key: "intensity", op: ":", value: "G-G>=5" },
      { key: "intensity", op: ":", value: "Special one<3" },
    ]);
    expect(serializeTagQuery(q)).toBe('intensity>=6.5 intensity:G-G>=5 intensity:"Special one<3"');
    expect(q.predicates.map(predicateLabel)).toEqual(["Intensity ≥ 6.5", "G-G intensity ≥ 5", "Special one intensity < 3"]);
  });

  it("reports what it cannot read instead of guessing", () => {
    const { query, errors } = parseTagQuery("@shelf:beach outfit:");
    expect(query.all).toEqual([]);
    expect(errors).toHaveLength(2);
  });
});

describe("serializeTagQuery", () => {
  const roundTrips = [
    "beach",
    "location:beach,pool",
    "outfit:* -setting:studio",
    "@session:=mood-light:night",
    "@all:setting:outdoor -@all:mood:night",
    '"golden hour"',
    "framing:portrait ~pool ~outfit:bikini",
    "beach is:fav rating>=4",
  ];
  for (const s of roundTrips) {
    it(`round-trips ${s}`, () => {
      expect(serializeTagQuery(parse(s))).toBe(s);
    });
  }

  it("is stable: parse(serialize(q)) equals q", () => {
    const q = parse('location:beach,pool -outfit:=swimwear @image:framing:close-up ~night ~"golden hour"');
    expect(parse(serializeTagQuery(q))).toEqual(q);
  });
});

describe("renameInTagQuery", () => {
  const act = (from: string, to: string, nameStaysTaken = false) =>
    ({ kind: "act", scenario: "Solo", from, to, nameStaysTaken }) as const;

  it("rewrites an act by its name or scenario/name, quoting as needed, and leaves the rest as typed", () => {
    expect(renameInTagQuery("beach  act:Wettness rating>=4", act("Wettness", "Wetness"))).toBe("beach act:Wetness rating>=4");
    expect(renameInTagQuery('act:"solo/pussy close up"', act("Pussy Close Up", "Close up, pussy"))).toBe(
      'act:"solo/Close up, pussy"',
    );
    expect(renameInTagQuery("act:G-G/Wettness", act("Wettness", "Wetness"))).toBe("act:G-G/Wettness"); // another scenario's
    expect(parseTagQuery('act:"solo/Close up, pussy"').query.predicates[0]?.value).toBe("solo/Close up, pussy");
  });

  it("keeps a bare name another act still carries", () => {
    expect(renameInTagQuery("act:Wettness", act("Wettness", "Wetness", true))).toBe("act:Wettness");
    expect(renameInTagQuery("act:Solo/Wettness", act("Wettness", "Wetness", true))).toBe("act:Solo/Wetness");
  });

  it("rewrites a scenario in act: and intensity: tokens, not in tags or overall intensity", () => {
    const r = { kind: "scenario", from: "Solo", to: "Alone" } as const;
    expect(renameInTagQuery("solo act:solo/Toys intensity:Solo>=5 intensity>=3", r)).toBe(
      "solo act:Alone/Toys intensity:Alone>=5 intensity>=3",
    );
    expect(renameInTagQuery("intensity:Solo>=5", { kind: "scenario", from: "Solo", to: "Solo alone" })).toBe(
      'intensity:"Solo alone>=5"',
    );
    expect(parseTagQuery('intensity:"Solo alone>=5"').query.predicates).toEqual([
      { key: "intensity", op: ":", value: "Solo alone>=5" },
    ]);
  });

  it("returns the text untouched when nothing names it", () => {
    expect(renameInTagQuery("  beach  act:Other ", act("Wettness", "Wetness"))).toBe("  beach  act:Other ");
  });
});
