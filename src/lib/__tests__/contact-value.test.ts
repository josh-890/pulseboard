import { describe, expect, it } from "vitest";
import { contactValue, DEFAULT_CONNECTION_BONUS, parseConnectionBonus, type ContactCatalog, type ContactLike } from "@/lib/contact-value";
import { DEFAULT_OBJECT_SCALE, objectLoad } from "@/lib/intensity-objects";
import type { Opening } from "@/lib/intensity-spheres";

// The contact model's value (2026-12-09), against a catalogue shaped like the draft (Kontakt-Tabelle).
const objects: Record<string, { name: string; diameterCm: number; form: number; texture: number; weird: number }> = {
  penis: { name: "Penis", diameterCm: 3.8, form: 2, texture: 1, weird: 0 },
  strapon: { name: "Strap-on dildo", diameterCm: 4, form: 2, texture: 1, weird: 0 },
  fingers: { name: "2 fingers", diameterCm: 3.2, form: 2, texture: 1, weird: 0 },
};
const cat: ContactCatalog = {
  sites: new Map([
    ["mouth", { name: "Mouth", opening: "MOUTH" as Opening }], ["pussy", { name: "Pussy", opening: "PUSSY" as Opening }], ["anus", { name: "Anus", opening: "ANUS" as Opening }],
    ["nipples", { name: "Nipples", opening: null }], ["clit", { name: "Clitoris", opening: null }], ["hisanus", { name: "His anus", opening: "ANUS" as Opening }],
  ]),
  actions: new Map([["insert", { name: "insert", fills: true }], ["clamp", { name: "clamp", fills: false }], ["lick", { name: "lick", fills: false }], ["touch", { name: "touch", fills: false }]]),
  siteActions: new Map([
    ["mouth|insert", { points: 0, pointsGiver: null }], ["pussy|insert", { points: 0, pointsGiver: null }], ["anus|insert", { points: 1, pointsGiver: 0.5 }],
    ["nipples|clamp", { points: -1, pointsGiver: -0.5 }], ["clit|lick", { points: 0.5, pointsGiver: 0 }], ["hisanus|lick", { points: 0, pointsGiver: 1 }],
  ]),
  extraOptions: new Map([
    ["heavy", { name: "heavy", points: 1, pointsGiver: null }], ["deep", { name: "deep", points: 0.5, pointsGiver: null }],
    ["throat", { name: "throat, he leads", points: 2, pointsGiver: null }], ["condom", { name: "condom", points: -0.5, pointsGiver: null }],
  ]),
  objectLoad: (id, opening) => { const l = objectLoad(objects[id]!, opening, DEFAULT_OBJECT_SCALE); return { points: l.points, label: `${objects[id]!.name} ${l.label}` }; },
  objectName: (id) => objects[id]!.name,
  bonus: DEFAULT_CONNECTION_BONUS,
};
const W1 = { woman: "w1" }, W2 = { woman: "w2" }, M1 = { man: 1 }, M2 = { man: 2 }, M3 = { man: 3 };
const c = (actor: ContactLike["actor"], target: ContactLike["target"], siteId: string, actionId: string, objectId?: string, extraOptionIds: string[] = []): ContactLike =>
  ({ actor, target, siteId, actionId, objectId: objectId ?? null, extraOptionIds });
const v = (cs: ContactLike[], w = "w1", inTurn: number | null = null) => contactValue(cs, w, cat, inTurn);

describe("contact value", () => {
  it("the penis as an object gives today's penetration values: pussy +0, anus +1 +0.5", () => {
    expect(v([c(M1, W1, "pussy", "insert", "penis")]).points).toBe(0);
    expect(v([c(M1, W1, "anus", "insert", "penis")]).points).toBe(1.5);
  });

  it("DP keeps today's 2.5 on top of the base: anus 1.5 + two openings OR several — the higher, never both", () => {
    const r = v([c(M1, W1, "pussy", "insert", "penis"), c(M2, W1, "anus", "insert", "penis")]);
    expect(r.points).toBe(2.5);
    expect(r.parts.some((p) => p.startsWith("2 openings at once +1"))).toBe(true);
  });

  it("airtight: three openings +2 beats several (3) +1.5", () => {
    const r = v([c(M1, W1, "pussy", "insert", "penis"), c(M2, W1, "anus", "insert", "penis"), c(M3, W1, "mouth", "insert", "penis")]);
    // pussy 0 + anus 1.5 + mouth (penis load in the mouth) + 2
    expect(r.parts.some((p) => p.startsWith("3 openings at once +2"))).toBe(true);
  });

  it("the strongest contact per site; a second partner in the same opening +2, an own object +0.5", () => {
    const dap = v([c(M1, W1, "anus", "insert", "penis"), c(M2, W1, "anus", "insert", "penis")]);
    expect(dap.parts.some((p) => p.startsWith("same opening (Anus) +2"))).toBe(true);
    expect(dap.points).toBe(1.5 + 2 + 1); // one anus counted, same opening, several (2)
    const own = v([c(W1, W1, "pussy", "insert", "fingers"), c(W1, W1, "pussy", "insert", "fingers")]);
    expect(own.points).toBe(0.5);
  });

  it("an escalation is an extra of the contact: clamps · heavy on her nipples", () => {
    expect(v([c(W1, W1, "nipples", "clamp", undefined, ["heavy"])]).points).toBe(0); // −1 + 1
  });

  it("extras of an insert: depth, the throat, a condom", () => {
    expect(v([c(M1, W1, "anus", "insert", "penis", ["deep", "condom"])]).points).toBe(1.5);
    expect(v([c(M1, W1, "mouth", "insert", "penis", ["throat"])]).points).toBeGreaterThanOrEqual(2);
  });

  it("a strap-on: she receives the load, the woman with it gives by the giver's points", () => {
    const cs = [c(W2, W1, "anus", "insert", "strapon")];
    expect(v(cs, "w1").points).toBe(1.5);
    expect(v(cs, "w2").points).toBe(0.3); // anus · insert · giver 0.5, half with the strap-on (2026-12-13), none of the loads
  });

  it("what she does to a man counts by the giver's points: rimming him +1", () => {
    expect(v([c(W1, M1, "hisanus", "lick")]).points).toBe(1);
  });

  it("in turn counts on the several ladder (2026-12-16: men waiting their turn); a site the action is not possible at counts nothing", () => {
    expect(v([c(M1, W1, "pussy", "insert", "penis")], "w1", 4).points).toBe(1.5);
    expect(v([c(M1, W1, "pussy", "insert", "penis")], "w1", 6).points).toBe(2);
    expect(v([c(M1, W1, "nipples", "insert", "penis")]).points).toBe(0);
  });

  it("reads the bonus table, falling back to the defaults", () => {
    expect(parseConnectionBonus('{"sameOpeningPartner":3}').sameOpeningPartner).toBe(3);
    expect(parseConnectionBonus("nonsense")).toEqual(DEFAULT_CONNECTION_BONUS);
  });

  it("with an object between, the doer's site points count half (2026-12-13) — a toy, a strap-on", () => {
    // anus · insert: for the doer 0.5 here — by hand full, by a strap-on half
    expect(v([c(W1, W2, "anus", "insert")]).points).toBe(0.5);
    const strap = v([c(W1, W2, "anus", "insert", "strapon")]);
    expect(strap.points).toBe(0.3); // 0.25, rounded to tenths
    expect(strap.parts.some((p) => p.endsWith("(with an object: half)"))).toBe(true);
    expect(v([c(W1, M1, "hisanus", "lick")]).points).toBe(1); // no object: full
    // a body part (fingers, a fist) is no object between: full
    const body = contactValue([c(W1, W2, "anus", "insert", "fingers")], "w1", { ...cat, objectIsBody: (id) => id === "fingers" });
    expect(body.points).toBe(0.5);
  });
});
