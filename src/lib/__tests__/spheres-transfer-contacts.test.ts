import { describe, expect, it } from "vitest";
import { parseSpheresFile, planSpheresImport, SPHERES_FILE_KIND, SPHERES_FILE_VERSION, type FileContacts, type SpheresFile } from "@/lib/intensity-spheres-transfer";
import { DEFAULT_CONNECTION_BONUS } from "@/lib/contact-value";

// The contact model's catalogue in the spheres file (slice 4, 2026-12-09): read by names, checked, planned.
const contacts = (): FileContacts => ({
  sites: [
    { name: "Pussy", owner: "WOMAN", opening: "PUSSY", area: "Openings", description: null },
    { name: "Anus", owner: "WOMAN", opening: "ANUS", area: "Openings", description: null },
  ],
  actions: [{
    name: "insert", description: null, fills: true, instruments: [],
    sites: [{ site: "Pussy", points: 0, pointsGiver: null }, { site: "Anus", points: 1, pointsGiver: 0.5 }],
    extras: [{ name: "Depth", sites: ["Pussy", "Anus"], withWhat: [], options: [{ name: "deep", points: 0.5, pointsGiver: null }] }],
  }],
  bonus: DEFAULT_CONNECTION_BONUS,
});
const file = (c: unknown): SpheresFile => ({ kind: SPHERES_FILE_KIND, version: SPHERES_FILE_VERSION, boundaries: [], fillings: [], strands: [], contacts: c as FileContacts });

describe("contacts in the spheres file", () => {
  it("reads its own shape back", () => {
    expect(parseSpheresFile(JSON.parse(JSON.stringify(file(contacts())))).contacts).toEqual(contacts());
  });

  it("refuses a site the file does not have, an extra at a site the action does not take, an extra without options", () => {
    const a = contacts(); a.actions[0]!.sites.push({ site: "Mouth", points: 0, pointsGiver: null });
    expect(() => parseSpheresFile(file(a))).toThrow(/Mouth/);
    const b = contacts(); b.actions[0]!.sites = [b.actions[0]!.sites[0]!];
    expect(() => parseSpheresFile(file(b))).toThrow(/Anus/);
    const c = contacts(); c.actions[0]!.extras[0]!.options = [];
    expect(() => parseSpheresFile(file(c))).toThrow(/needs an option/);
  });

  it("plans changed points, a new site of an action, a new option and the bonus", () => {
    const next = contacts();
    next.actions[0]!.sites[1]!.points = 1.5;
    next.sites.push({ name: "Mouth", owner: "WOMAN", opening: "MOUTH", area: "Openings", description: null });
    next.actions[0]!.sites.push({ site: "Mouth", points: 0, pointsGiver: null });
    next.actions[0]!.extras[0]!.options.push({ name: "very deep", points: 1, pointsGiver: null });
    next.bonus = { ...next.bonus, inTurn: 1 };
    const plan = planSpheresImport(file(contacts()), file(next));
    expect(plan.changes.map((c) => `${c.kind} ${c.area} ${c.what}`)).toEqual([
      "add Sites Mouth",
      "change Actions insert at Anus",
      "add Actions insert at Mouth",
      "add Actions insert · Depth · very deep",
      "change Connection bonus bonus",
    ]);
  });

  it("carries the ports, families and means of the scene-description model (S1) — and older files without them", () => {
    const c = contacts();
    c.sites[0] = { ...c.sites[0]!, closeness: "GENITAL", depthReach: ["barely inside", "deep"], fluids: ["expelled"] };
    c.families = [{ name: "Insert", description: null, rule: "INSERT" }];
    c.actions[0] = { ...c.actions[0]!, family: "Insert", manners: [], means: [{ site: "Pussy", sizes: [] }] };
    expect(parseSpheresFile(JSON.parse(JSON.stringify(file(c)))).contacts).toEqual(c);
    const old = parseSpheresFile(JSON.parse(JSON.stringify(file(contacts())))).contacts!;
    expect(old.families).toBeUndefined();
    expect(old.actions[0]!.family).toBeUndefined();
    const bad = contacts(); bad.families = []; bad.actions[0] = { ...bad.actions[0]!, family: "Nope" };
    expect(() => parseSpheresFile(file(bad))).toThrow(/Nope/);
  });
});
