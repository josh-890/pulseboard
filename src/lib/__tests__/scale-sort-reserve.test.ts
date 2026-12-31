import { describe, expect, it } from "vitest";
import { nextAfter, reserveOf, reserveOrder, type ReservePhoto } from "@/lib/scale-sort-reserve";

const p = (id: string, o: Partial<ReservePhoto> = {}): ReservePhoto => ({ id, chosen: false, value: undefined, woman: "Ann (A1)", sessionId: "s1", sessionName: "Beach", ...o });

describe("sort workspace reserve", () => {
  it("begun first, then untouched grouped by woman · set; sorted ones leave", () => {
    const r = reserveOf([
      p("u1", { woman: "Zoe (Z9)", sessionId: "s9", sessionName: "Garden" }),
      p("b1", { chosen: true }),
      p("u2"),
      p("s1", { chosen: true, value: 3 }),
      p("u3", { sessionId: null, sessionName: null }),
    ]);
    expect(r.begun).toEqual(["b1"]);
    expect(r.groups.map((g) => [g.label, g.ids])).toEqual([
      ["Ann (A1)", ["u3"]],
      ["Ann (A1) · Beach", ["u2"]],
      ["Zoe (Z9) · Garden", ["u1"]],
    ]);
    expect(r.untouched).toBe(3);
  });

  it("includeSorted keeps sorted photos in their group", () => {
    const r = reserveOf([p("u2"), p("s1", { chosen: true, value: 3 })], true);
    expect(r.groups[0]!.ids).toEqual(["u2", "s1"]);
    expect(r.untouched).toBe(1);
  });

  it("walk leaves collapsed groups out; next after a photo", () => {
    const r = reserveOf([p("b1", { chosen: true }), p("u1"), p("u2", { woman: "Zoe (Z9)" })]);
    const key = r.groups.find((g) => g.label.startsWith("Ann"))!.key;
    expect(reserveOrder(r)).toEqual(["b1", "u1", "u2"]);
    expect(reserveOrder(r, new Set([key]))).toEqual(["b1", "u2"]);
    expect(nextAfter(["a", "b", "c"], "b")).toBe("c");
    expect(nextAfter(["a", "b", "c"], "c")).toBe("b");
    expect(nextAfter(["a"], "a")).toBeNull();
    expect(nextAfter(["a"], "x")).toBe("a");
  });
});
