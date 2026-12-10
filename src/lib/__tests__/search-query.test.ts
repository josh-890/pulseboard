import { describe, expect, it } from "vitest";
import { conditionsOf, describeSearch, matchesSearch, parseSearch, searchWhere, textMatches, usesSyntax } from "@/lib/search-query";

// The search syntax (2026-12-10): plain words as today; mar* / ^mar, *ez, =exact, !not, "phrases", field:…
const people = [{ key: "name", label: "Name" }, { key: "alias", label: "Alias" }, { key: "id", label: "ICG-ID" }];

describe("parsing a query", () => {
  it("plain words stay 'contains' and use no syntax", () => {
    const t = parseSearch("anna lop");
    expect(t.map((x) => [x.kind, x.text])).toEqual([["contains", "anna"], ["contains", "lop"]]);
    expect(usesSyntax(t)).toBe(false);
  });
  it("reads the signs: begins, ends, exact, not, and ^ like a star", () => {
    expect(parseSearch("mar* *ez =anna !lop ^mi").map((x) => [x.kind, x.negate, x.text])).toEqual([
      ["prefix", false, "mar"], ["suffix", false, "ez"], ["exact", false, "anna"], ["contains", true, "lop"], ["prefix", false, "mi"],
    ]);
    expect(parseSearch("*ann*")[0]).toMatchObject({ kind: "contains", text: "ann" });
    expect(parseSearch("!mar*")[0]).toMatchObject({ kind: "prefix", negate: true });
    expect(parseSearch("-lop")[0]).toMatchObject({ kind: "contains", negate: true, text: "lop" });
    expect(parseSearch("jean-luc")[0]).toMatchObject({ negate: false, text: "jean-luc" });
  });
  it("phrases in quotes keep their spaces; =\"…\" is an exact phrase", () => {
    expect(parseSearch('"anna maria" x')[0]).toMatchObject({ kind: "contains", text: "anna maria" });
    expect(parseSearch('="anna maria lopez"')[0]).toMatchObject({ kind: "exact", text: "anna maria lopez" });
  });
  it("a known field key limits a term; an unknown one stays text", () => {
    expect(parseSearch("name:mar* foo:bar", people)).toEqual([
      { field: "name", kind: "prefix", negate: false, text: "mar" },
      { field: null, kind: "contains", negate: false, text: "foo:bar" },
    ]);
    expect(parseSearch("NAME:=Anna", people)[0]).toMatchObject({ field: "name", kind: "exact", text: "Anna" });
  });
  it("lone signs are no terms", () => {
    expect(parseSearch("* ! = ^")).toEqual([]);
  });
});

describe("matching in the browser", () => {
  it("begins / ends with a word — any word of the text", () => {
    const t = (q: string) => textMatches("Anna Maria Lopez", parseSearch(q)[0]!);
    expect(t("mar*")).toBe(true);
    expect(t("ari*")).toBe(false); // inside a word, not its start
    expect(t("*ez")).toBe(true);
    expect(t("*ria")).toBe(true);
    expect(t("*ri")).toBe(false);
    expect(t("ari")).toBe(true); // contains, as today
    expect(textMatches("Jean-Luc", parseSearch("luc*")[0]!)).toBe(true); // a hyphen starts a word
    expect(textMatches("Zoë Ávila", parseSearch("ávi*")[0]!)).toBe(true); // letters beyond ASCII
  });
  it("exact is the whole text, case aside", () => {
    expect(textMatches(" Anna ", parseSearch("=anna")[0]!)).toBe(true);
    expect(textMatches("Anna Maria", parseSearch("=anna")[0]!)).toBe(false);
  });
  it("all terms must match; a field term looks only there; a negated one excludes", () => {
    const person = { name: "Anna Maria", alias: ["Mia Lopez", "Annie"], id: "AL-001" };
    expect(matchesSearch(person, parseSearch("lop*", people))).toBe(true); // an alias
    expect(matchesSearch(person, parseSearch("name:lop*", people))).toBe(false); // only the name
    expect(matchesSearch(person, parseSearch("alias:=annie", people))).toBe(true);
    expect(matchesSearch(person, parseSearch("ann* !lop", people))).toBe(false);
    expect(matchesSearch(person, parseSearch("id:al-*", people))).toBe(true);
  });
});

describe("the database condition", () => {
  it("a word start is approximated: starts with, or after a space or a hyphen", () => {
    expect(conditionsOf(parseSearch("mar*")[0]!).map((c) => c.startsWith ?? c.contains)).toEqual(["mar", " mar", "-mar"]);
  });
  it("AND over terms, OR over fields, NOT for a negated term; a field term only its field", () => {
    const w = searchWhere<Record<string, unknown>>(parseSearch("name:=anna !lop", people), {
      name: (c) => ({ name: c }), alias: (c) => ({ aliases: { some: { name: c } } }), id: (c) => ({ icgId: c }),
    });
    expect(w).toEqual({
      AND: [
        { OR: [{ name: { equals: "anna", mode: "insensitive" } }] },
        { NOT: { OR: [{ name: { contains: "lop", mode: "insensitive" } }, { aliases: { some: { name: { contains: "lop", mode: "insensitive" } } } }, { icgId: { contains: "lop", mode: "insensitive" } }] } },
      ],
    });
    expect(searchWhere([], { name: (c) => ({ name: c }) })).toEqual({});
  });
  it("describes how it read the query", () => {
    expect(describeSearch(parseSearch("name:mar* !lop", people), people)).toEqual(["only Name · a word begins with: mar", "not: contains: lop"]);
  });
});
