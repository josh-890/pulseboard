import { describe, expect, it } from "vitest";
import { blindIssues, blindLetters, blindVerdict, moveInOrder, placeAfter, placeBefore, shuffleOrder, toggleTie } from "@/lib/intensity-blind";

describe("blind order", () => {
  it("shuffles into singles and letters them by place", () => {
    const order = shuffleOrder(["a", "b", "c"], () => 0);
    expect(order).toEqual([["b"], ["c"], ["a"]]);
    expect(blindLetters(order)).toEqual({ b: "A", c: "B", a: "C" });
  });

  it("moves a single past the neighbouring group; not past the ends", () => {
    expect(moveInOrder([["a"], ["b", "c"], ["d"]], "a", 1)).toEqual([["b", "c"], ["a"], ["d"]]);
    expect(moveInOrder([["a"], ["b"]], "a", -1)).toEqual([["a"], ["b"]]);
  });

  it("a tied key steps out of its tie beside it", () => {
    expect(moveInOrder([["a"], ["b", "c"], ["d"]], "c", -1)).toEqual([["a"], ["c"], ["b"], ["d"]]);
    expect(moveInOrder([["a"], ["b", "c"], ["d"]], "b", 1)).toEqual([["a"], ["c"], ["b"], ["d"]]);
  });

  it("= joins the left neighbour, again unties; the first has no left", () => {
    const tied = toggleTie([["a"], ["b"], ["c"]], "c");
    expect(tied).toEqual([["a"], ["b", "c"]]);
    expect(toggleTie(tied, "c")).toEqual([["a"], ["b"], ["c"]]);
    expect(toggleTie([["a"], ["b"]], "a")).toEqual([["a"], ["b"]]);
  });

  it("drag puts it alone before the target's group", () => {
    expect(placeBefore([["a"], ["b", "c"], ["d"]], "d", "c")).toEqual([["a"], ["d"], ["b", "c"]]);
    expect(placeBefore([["a"], ["b"]], "a", "a")).toEqual([["a"], ["b"]]);
    expect(placeAfter([["a"], ["b", "c"], ["d"]], "a", "d")).toEqual([["b", "c"], ["d"], ["a"]]);
  });
});

describe("blindVerdict", () => {
  const level: Record<string, number> = { v: 1.5, s: 2, e: 2.5, sa: 2.5 };
  const of = (k: string) => level[k]!;

  it("agrees when your order is the ladder's, ties included", () => {
    expect(blindVerdict([["v"], ["s"], ["e", "sa"]], of)).toEqual([]);
  });

  it("names inverted, split and joined pairs", () => {
    const m = blindVerdict([["s"], ["v", "e"], ["sa"]], of);
    expect(m).toEqual([
      { a: "s", b: "v", kind: "inverted" },
      { a: "v", b: "e", kind: "joined" },
      { a: "e", b: "sa", kind: "split" },
    ]);
  });

  it("puts each mismatch in words on both columns, by letter", () => {
    const issues = blindIssues([{ a: "s", b: "v", kind: "inverted" }, { a: "e", b: "sa", kind: "split" }], { s: "A", v: "B", e: "C", sa: "D" });
    expect(issues).toEqual({
      s: ["the ladder puts it above B"],
      v: ["the ladder puts it below A"],
      e: ["the ladder holds it equal to D"],
      sa: ["the ladder holds it equal to C"],
    });
  });
});
