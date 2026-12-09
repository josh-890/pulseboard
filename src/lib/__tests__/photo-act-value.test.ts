import { beforeAll, describe, expect, it } from "vitest";
import { getSpheresCatalog, type SpheresCatalog, type SpheresStrand } from "@/lib/services/intensity-spheres-catalog-service";
import { counterRoleOf, photoActValue, type ValueAct } from "@/lib/photo-act-value";
import type { Opening, PhotoActRoleName } from "@/lib/intensity-spheres";

// The value of a photo act (ADR-0036 round 6, S2) against the seeded catalogue (read-only, dev DB): every value
// decided in the grilling, from Showing to DAP.
let cat: SpheresCatalog;
beforeAll(async () => {
  cat = await getSpheresCatalog();
});

const S = (name: string): SpheresStrand => cat.strands.find((s) => s.name === name)!;
const opt = (strand: string, mod: string, name: string) => S(strand).modifiers.find((m) => m.name === mod)!.options.find((o) => o.name === name)!.id;
const fill = (name: string) => cat.fillings.find((f) => f.name === name)!.id;
const ctx = () => ({ cap: 9.5, fillingPoints: (id: string) => cat.fillings.find((f) => f.id === id)!.loadPoints });

function value(
  strand: string,
  o: {
    step?: string; role?: PhotoActRoleName; men?: number[]; options?: string[]; personOptions?: string[]; place?: string;
    fills?: [Opening, number | string][]; exposure?: number; details?: number; counter?: number; deep?: boolean;
    abuse?: { value: number; dehumanising: boolean }; signs?: number; extras?: number;
  } = {},
) {
  const s = S(strand);
  const act: ValueAct = {
    stepId: o.step ? s.steps.find((x) => x.code === o.step)!.id : null,
    men: o.men ?? [],
    optionIds: o.options ?? [],
    fills: (o.fills ?? []).map(([opening, f]) => ({ opening, manPosition: typeof f === "number" ? f : null, fillingId: typeof f === "string" ? fill(f) : null })),
    exposure: o.exposure ?? null,
    details: o.details ?? null,
    abuse: o.abuse ?? null,
    mouthDeep: o.deep ?? false,
  };
  const role = o.role ?? "SELF";
  // the fills path (before the sentences): independent of a strand switched to sentences in the catalogue
  return photoActValue({ ...s, usesContacts: false }, act, {
    role,
    placeStepId: o.place ? s.steps.find((x) => x.code === o.place)!.id : null,
    optionIds: o.personOptions,
    counterRole: o.counter ?? (role === "SELF" ? 0 : (o.men?.length ?? 0) || 1),
    signPoints: o.signs,
    extraPoints: o.extras,
  }, ctx()).value;
}

describe("Display", () => {
  it("rates showing herself", () => {
    expect(value("Showing herself", { step: "D4" })).toBe(2);
    expect(value("Showing herself", { step: "D4", options: [opt("Showing herself", "Region", "Anus")] })).toBe(2.5); // the anus graded: showing +0.5 (2026-12-07)
    expect(value("Showing herself", { step: "D4", exposure: 3, details: 5 })).toBe(3.5); // Maximal · XL
    expect(value("Showing herself", { step: "D2", options: [opt("Showing herself", "Seductive", "Seductive")] })).toBe(1);
    expect(value("Showing herself", { step: "D4", options: [opt("Showing herself", "Seductive", "Seductive")] })).toBe(2); // only D1–D3
    expect(value("Showing herself", { step: "D9" })).toBe(6);
  });
  it("rates a partner opening her, both sides", () => {
    expect(value("Showing herself", { step: "D7", role: "RECEIVES" })).toBe(5);
    expect(value("Showing herself", { step: "D7", role: "GIVES" })).toBe(4);
    expect(value("Showing herself", { step: "D7", role: "GIVES", options: [opt("Showing herself", "Region", "Anus")] })).toBe(4.5); // the giver's half
  });
});

describe("Use", () => {
  it("rates openings and the giver's lower side", () => {
    expect(value("Openings", { step: "O1" })).toBe(3.5);
    expect(value("Openings", { step: "O1", options: [opt("Openings", "Region", "Anus"), opt("Openings", "2nd opening", "light")] })).toBe(5); // anus +1 (graded)
    // the means is an object now (intensity-objects.test); a load toggle shows the giver's side
    expect(value("Openings", { step: "O1", role: "RECEIVES", options: [opt("Openings", "Several objects", "Several objects")] })).toBe(5);
    expect(value("Openings", { step: "O1", role: "GIVES", options: [opt("Openings", "Several objects", "Several objects")] })).toBe(4.5); // a load is not the giver's
    expect(value("Openings", { step: "O2" })).toBe(6);
    expect(value("Openings", { step: "O1", options: [opt("Openings", "Mood", "Experimenting")] })).toBe(4.5);
    expect(value("Openings", { step: "O2", options: [opt("Openings", "Mood", "Experimenting")] })).toBe(7);
  });
  it("rates a facefuck, and Throat only with the mouth", () => {
    const mouth = opt("Openings", "Region", "Mouth"), throat = opt("Openings", "Throat", "Throat");
    expect(value("Openings", { step: "O1", role: "RECEIVES", men: [1], options: [mouth, throat] })).toBe(7);
    expect(value("Openings", { step: "O1", role: "RECEIVES", men: [1], options: [throat] })).toBe(5); // no mouth, no throat
    expect(value("Openings", { step: "O1", role: "RECEIVES", men: [1], options: [mouth, throat], abuse: { value: 8, dehumanising: false } })).toBe(8);
  });
  it("rates on the body with fine regions", () => {
    expect(value("On the body", { step: "A2", role: "RECEIVES" })).toBe(5);
    expect(value("On the body", { step: "A2", role: "GIVES" })).toBe(4);
    expect(value("On the body", { step: "A1", options: [opt("On the body", "Region", "Clitoris")] })).toBe(3.5);
    expect(value("On the body", { step: "A1", options: [opt("On the body", "Region", "Nipples")] })).toBe(2);
  });
  it("rates body functions", () => {
    expect(value("Body function", { step: "K1" })).toBe(5.5);
    expect(value("Body function", { step: "K1", options: [opt("Body function", "From", "Anus")] })).toBe(7);
    expect(value("Body function", { step: "K2", role: "RECEIVES" })).toBe(6);
    expect(value("Body function", { step: "K2", role: "GIVES" })).toBe(6);
    expect(value("Body function", { step: "K4", role: "RECEIVES", options: [opt("Body function", "Means", "Fecal")] })).toBe(7.5); // ATM
    expect(value("Body function", { step: "K3", role: "RECEIVES", men: [1, 2, 3], counter: 3, options: [opt("Body function", "Means", "Cum")] })).toBe(8); // bukkake
  });
});

describe("Sexual", () => {
  it("rates stimulation", () => {
    expect(value("Stimulation", { step: "St4" })).toBe(3.5);
    expect(value("Stimulation", { step: "St4", role: "RECEIVES", counter: 1 })).toBe(5);
    expect(value("Stimulation", { step: "St4", role: "RECEIVES", men: [1, 2], counter: 2 })).toBe(6);
    expect(value("Stimulation", { step: "St3", role: "RECEIVES", men: [1] })).toBe(4.5);
    expect(value("Stimulation", { step: "St2", role: "BOTH", counter: 1 })).toBe(3);
    expect(value("Stimulation", { step: "St4", options: [opt("Stimulation", "Region", "Nipples")] })).toBe(3);
    expect(value("Stimulation", { step: "St4", role: "RECEIVES", personOptions: [opt("Stimulation", "Climax", "Orgasm")] })).toBe(5.5);
    expect(value("Stimulation", { step: "St4", role: "GIVES", personOptions: [opt("Stimulation", "Climax", "Orgasm")] })).toBe(5); // her climax, not the giver's
  });
  it("rates oral", () => {
    const genital = opt("Oral", "Target", "Genital"), anus = opt("Oral", "Target", "Anus"), deep = opt("Oral", "Deep", "Deep");
    expect(value("Oral", { step: "Or", role: "GIVES", men: [1], options: [genital] })).toBe(5.5); // blowjob
    expect(value("Oral", { step: "Or", role: "RECEIVES", men: [1], options: [genital] })).toBe(5); // cunnilingus by him
    expect(value("Oral", { step: "Or", role: "GIVES", men: [1], options: [anus] })).toBe(6.5); // rimming him
    expect(value("Oral", { step: "Or", role: "GIVES", men: [1], options: [genital, deep] })).toBe(6.5); // deepthroat
    expect(value("Oral", { step: "Or", role: "GIVES", men: [1, 2], counter: 2, options: [genital] })).toBe(6.5); // double blowjob
    expect(value("Oral", { step: "Or", role: "BOTH", men: [1], options: [genital] })).toBe(5.5); // 69
    expect(value("Oral", { step: "Or", role: "GIVES", counter: 1, options: [genital] })).toBe(5.5); // cunnilingus to a woman
  });
  it("rates every multi-penetration", () => {
    const pe = (fills: [Opening, number | string][], o: { deep?: boolean; options?: string[] } = {}) =>
      value("Penetration", { role: "RECEIVES", men: [...new Set(fills.flatMap(([, f]) => (typeof f === "number" ? [f] : [])))], fills, ...o });
    expect(pe([["PUSSY", 1]])).toBe(5.5);
    expect(pe([["PUSSY", 1]], { options: [opt("Penetration", "Condom", "Condom")] })).toBe(5);
    expect(pe([["ANUS", 1]])).toBe(7);
    expect(pe([["PUSSY", 1], ["ANUS", "Toy"]])).toBe(7.5);
    expect(pe([["PUSSY", 1], ["ANUS", "Large toy"]])).toBe(8);
    expect(pe([["PUSSY", 1], ["ANUS", "Fist"]])).toBe(9);
    expect(pe([["PUSSY", 1], ["MOUTH", 2]])).toBe(6.5); // spitroast
    expect(pe([["ANUS", 1], ["MOUTH", 2]], { deep: true })).toBe(8.5);
    expect(pe([["PUSSY", 1], ["ANUS", 2]])).toBe(8); // DP
    expect(pe([["PUSSY", 1], ["ANUS", 2], ["MOUTH", 3]])).toBe(8.5); // airtight
    expect(pe([["ANUS", 1], ["MOUTH", 2], ["PUSSY", "Toy"]], { deep: true })).toBe(9);
    expect(pe([["PUSSY", 1], ["PUSSY", 2]])).toBe(8.5); // DVP
    expect(pe([["ANUS", 1], ["ANUS", 2]])).toBe(9.5); // DAP
    expect(pe([["MOUTH", 1]])).toBe(0); // no man below: not a penetration
  });
  it("rates finish places", () => {
    expect(value("Finish", { step: "F2", role: "RECEIVES", men: [1] })).toBe(6);
    expect(value("Finish", { step: "F2", role: "RECEIVES", men: [1, 2], counter: 2 })).toBe(7);
    expect(value("Finish", { step: "F2", role: "RECEIVES", men: [1], place: "F3" })).toBe(6.5); // her own place
    expect(value("Finish", { step: "F5", role: "RECEIVES", men: [1] })).toBe(7);
  });
});

describe("around the act", () => {
  it("adds signs and extras, caps, and lets the abuse frame set the value", () => {
    expect(value("Showing herself", { step: "D4", signs: 0.5, extras: 1 })).toBe(3.5);
    expect(value("Penetration", { role: "RECEIVES", men: [1, 2], fills: [["ANUS", 1], ["ANUS", 2]], extras: 2 })).toBe(9.5); // capped
    expect(value("Stimulation", { step: "St3", role: "RECEIVES", counter: 1, abuse: { value: 9, dehumanising: true } })).toBe(9.5);
  });
  it("counts the counter role", () => {
    expect(counterRoleOf("GIVES", 1, ["GIVES"])).toBe(1); // shared blowjob: Bel beside her is no counterpart
    expect(counterRoleOf("RECEIVES", 2, [])).toBe(2);
    expect(counterRoleOf("RECEIVES", 1, ["GIVES"])).toBe(2);
    expect(counterRoleOf("SELF", 2, [])).toBe(0);
  });
});
