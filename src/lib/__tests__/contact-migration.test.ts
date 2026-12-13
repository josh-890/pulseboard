import { describe, expect, it } from "vitest";
import { translateAct, type OldAct } from "@/lib/contact-migration";

// The translation of old acts into sentences (contact model, slice 3).
const allowed = (site: string, action: string) => !(site === "Nipples" && action === "insert") && !(site === "Anus" && action === "pull");
const act = (p: Partial<OldAct>): OldAct => ({ strand: "Openings", stepCode: "O1", women: [{ ref: "W1", role: "SELF" }], men: [], options: [], object: null, fills: [], mouthDeep: false, ...p });

describe("translating old acts into sentences", () => {
  it("Openings: Region + object + depth + expelling; Region and Depth are replaced", () => {
    const t = translateAct(act({ options: [["Region", "Anus"], ["Depth", "deep"], ["Expelling", "Expelling"], ["Mood", "Playfull"]], object: "Plug M" }), allowed);
    expect(t.contacts).toEqual([
      { actor: "W1", target: "W1", site: "Anus", action: "insert", with: "Plug M", extras: ["Depth:deep"] },
      { actor: "W1", target: "W1", site: "Anus", action: "expel", with: null, extras: [] },
    ]);
    expect(t.replaced.map(([m]) => m)).toEqual(["Region", "Depth", "Expelling"]); // Mood stays
  });

  it("decided 2026-12-09: no object → 1 finger; Delta stands for pussy and anus; one object goes where it weighs most", () => {
    expect(translateAct(act({ options: [["Region", "Anus"]] }), allowed).contacts[0]).toMatchObject({ with: "1 finger" });
    const d = translateAct(act({ strand: "Showing herself", stepCode: "D4", options: [["Region", "Pussy"], ["Region", "Anus"], ["Region", "Delta"]] }), allowed);
    expect(d.contacts.map((c) => c.site)).toEqual(["Delta"]);
    const two = translateAct(act({ options: [["Region", "Pussy"], ["Region", "Anus"]], object: "Toy M" }), allowed, (o, site) => (site === "Anus" ? 0.5 : 0));
    expect(two.contacts.map((c) => `${c.site} ${c.with}`)).toEqual(["Pussy 1 finger", "Anus Toy M"]);
    const stim = translateAct(act({ strand: "Stimulation", stepCode: "St4", options: [["Region", "Pussy"], ["Region", "Anus"]], object: "Toy M" }), allowed, (o, site) => (site === "Anus" ? 0.5 : 0));
    expect(stim.contacts.map((c) => `${c.site} ${c.action}`)).toEqual(["Pussy touch", "Anus insert"]);
  });

  it("Openings: a facefuck — a man in her mouth with the throat", () => {
    const t = translateAct(act({ women: [{ ref: "W1", role: "RECEIVES" }], men: ["M1"], options: [["Region", "Mouth"], ["Throat", "Throat"]] }), allowed);
    expect(t.contacts).toEqual([{ actor: "M1", target: "W1", site: "Mouth", action: "insert", with: "Penis", extras: ["Depth · mouth:deep", "Lead · mouth:he leads"] }]);
  });

  it("Penetration: fills by man, strap-on and object; condom and rough once; in turn", () => {
    const t = translateAct(act({
      strand: "Penetration", stepCode: null, women: [{ ref: "W1", role: "RECEIVES" }, { ref: "W2", role: "GIVES" }], men: ["M1"],
      options: [["Condom", "Condom"], ["Rough", "Rough"], ["In turn", "In turn"]],
      fills: [{ opening: "PUSSY", man: "M1", woman: null, object: null }, { opening: "ANUS", man: null, woman: "W2", object: "Strap-on dildo" }],
    }), allowed);
    expect(t.contacts).toEqual([
      { actor: "M1", target: "W1", site: "Pussy", action: "insert", with: "Penis", extras: ["Condom:condom", "Pace:rough"] },
      { actor: "W2", target: "W1", site: "Anus", action: "insert", with: "Strap-on dildo", extras: [] },
    ]);
    expect(t.inTurn).toBe(3);
  });

  it("Oral: a blowjob is his penis in her mouth (deep); rimming him; cunnilingus to her", () => {
    const bj = translateAct(act({ strand: "Oral", stepCode: "Or", women: [{ ref: "W1", role: "GIVES" }], men: ["M1"], options: [["Target", "Genital"], ["Deep", "Deep"]] }), allowed);
    expect(bj.contacts).toEqual([{ actor: "M1", target: "W1", site: "Mouth", action: "insert", with: "Penis", extras: ["Depth · mouth:deep"] }]);
    const rim = translateAct(act({ strand: "Oral", stepCode: "Or", women: [{ ref: "W1", role: "GIVES" }], men: ["M1"], options: [["Target", "Anus"]] }), allowed);
    expect(rim.contacts[0]).toMatchObject({ actor: "W1", target: "M1", site: "His anus", action: "lick" });
    const cun = translateAct(act({ strand: "Oral", stepCode: "Or", women: [{ ref: "W1", role: "RECEIVES" }], men: ["M1"], options: [["Target", "Genital"]] }), allowed);
    expect(cun.contacts[0]).toMatchObject({ actor: "M1", target: "W1", site: "Pussy", action: "lick" });
  });

  it("On the body: the step decides the action, a pump the tool; what the site does not take becomes touch", () => {
    const t = translateAct(act({ strand: "On the body", stepCode: "A2", options: [["Region", "Nipples"], ["Region", "Anus"]] }), allowed);
    expect(t.contacts.map((c) => `${c.site} ${c.action}`)).toEqual(["Nipples pull", "Anus touch"]);
    const p = translateAct(act({ strand: "On the body", stepCode: "A3", options: [["Region", "Clitoris"], ["Means", "Pump"]] }), allowed);
    expect(p.contacts[0]).toMatchObject({ site: "Clitoris", action: "pump", with: "clit pump" });
  });

  it("Showing herself: each Region shown; two women both", () => {
    const t = translateAct(act({ strand: "Showing herself", stepCode: "D4", women: [{ ref: "W1", role: "SELF" }, { ref: "W2", role: "SELF" }], options: [["Region", "Anus"]] }), allowed);
    expect(t.contacts.map((c) => `${c.target} ${c.site} ${c.action}`)).toEqual(["W1 Anus show", "W2 Anus show"]);
  });
  it("a sentence from both sides counts once (cunnilingus between two women, 69)", () => {
    const t = translateAct(act({ strand: "Oral", stepCode: "Or", women: [{ ref: "W1", role: "RECEIVES" }, { ref: "W2", role: "GIVES" }], options: [["Target", "Genital"]] }), allowed);
    expect(t.contacts).toEqual([{ actor: "W2", target: "W1", site: "Pussy", action: "lick", with: "tongue", extras: [] }]);
  });

  it("Stimulation: a handjob is her hand on his penis", () => {
    const t = translateAct(act({ strand: "Stimulation", stepCode: "St4", women: [{ ref: "W1", role: "GIVES" }], men: ["M1"], options: [] }), allowed);
    expect(t.contacts).toEqual([{ actor: "W1", target: "M1", site: "Penis", action: "touch", with: "hand", extras: [] }]);
  });
});
