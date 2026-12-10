import { beforeAll, describe, expect, it } from "vitest";
import { getSpheresCatalog, type SpheresCatalog } from "@/lib/services/intensity-spheres-catalog-service";
import { applyPreset, presetFitGrid, presetSample, sampleState, stateKey, suggestLimits, toPresetPayload } from "@/components/intensity/rating-card/rating-card-model";

// Presets recorded in the card (S4c): every seeded preset, set on its sample people, records back as itself; the
// limits proposed from the people; the fit grid.
let cat: SpheresCatalog;
beforeAll(async () => {
  cat = await getSpheresCatalog();
});

const sorted = (x: [string, unknown][]) => [...x].map((y) => JSON.stringify(y)).sort();

describe("preset recording", () => {
  it("records every seeded preset back as itself", () => {
    const seeded = cat.presets.filter((p) => !/^(e2e|spe|pav)/.test(p.name));
    expect(seeded.length).toBeGreaterThan(20);
    for (const pr of seeded) {
      const s = applyPreset(cat, sampleState(cat, presetSample(pr.limits, pr.payload), pr.strandId), pr);
      const out = toPresetPayload(cat, s);
      // an Openings strand has no step (the seed names Pe; the card ignores it)
      const openings = cat.strands.find((x) => x.id === pr.strandId)!.kind === "OPENINGS";
      expect({ name: pr.name, strand: out.strandId, step: out.stepId }).toEqual({ name: pr.name, strand: pr.strandId, step: openings ? null : pr.stepId });
      expect({ name: pr.name, fills: sorted(out.payload.fills) }).toEqual({ name: pr.name, fills: sorted(pr.payload.fills) });
      // the recorded preset sets the same card as the seeded one
      const again = applyPreset(cat, sampleState(cat, presetSample(pr.limits, out.payload), pr.strandId), { ...pr, ...out });
      expect({ name: pr.name, state: stateKey(again) }).toEqual({ name: pr.name, state: stateKey(s) });
    }
  });

  it("records the object of an act and of a filling, and sets it again (2026-12-07)", () => {
    const obj = { id: "obj-dildo", name: "Test dildo", aliases: [], kind: "TOY" as const, groupId: null, diameterCm: 4, lengthCm: null, form: 2, texture: 2, weird: 0, openings: ["PUSSY", "ANUS", "MOUTH"] as ("PUSSY" | "ANUS" | "MOUTH")[], isGeneric: false, hint: null, sortOrder: 0, uses: 0, picture: null };
    const c: SpheresCatalog = { ...cat, objects: [obj], strands: cat.strands.map((x) => (x.name === "Openings" ? { ...x, objectPicker: true } : x)) };
    const openings = c.strands.find((x) => x.name === "Openings")!;
    const s = { ...sampleState(c, { women: 1, men: 0 }, openings.id), objectId: obj.id };
    const out = toPresetPayload(c, s);
    expect(out.payload.object).toBe("Test dildo");
    const back = applyPreset(c, sampleState(c, { women: 1, men: 0 }, openings.id), { ...cat.presets[0]!, ...out });
    expect(back.objectId).toBe(obj.id);

    const pen = c.strands.find((x) => x.name === "Penetration")!;
    const p = sampleState(c, { women: 1, men: 1 }, pen.id);
    const withFill = { ...p, fills: [...p.fills, { opening: "ANUS" as const, manPosition: null, fillingId: null, objectId: obj.id }] };
    const rec = toPresetPayload(c, withFill);
    expect(rec.payload.fills).toContainEqual(["ANUS", "Test dildo"]);
    const again = applyPreset(c, sampleState(c, { women: 1, men: 1 }, pen.id), { ...cat.presets[0]!, ...rec });
    expect(again.fills.find((f) => f.opening === "ANUS")?.objectId).toBe(obj.id);
  });

  it("proposes limits from the people and shows where the preset fits", () => {
    const pen = cat.strands.find((s) => s.name === "Penetration")!;
    const dp = cat.presets.find((p) => p.name === "DP")!;
    const s = applyPreset(cat, sampleState(cat, { women: 1, men: 2 }, pen.id), dp);
    const limits = suggestLimits(s);
    expect(limits).toMatchObject({ minMen: 2, exactWomen: 1 });
    const grid = presetFitGrid(pen, limits);
    expect(grid[0]).toEqual([false, false, true, true]); // one woman: from two men
    expect(grid[1]).toEqual([false, false, false, false]); // exactly one woman
  });

  it("keeps every setting of the card: several options, Exposure × Details, the abuse frame, her own options", () => {
    const display = cat.strands.find((x) => x.name === "Showing herself")!;
    const region = display.modifiers.find((m) => m.name === "Region")!;
    const ids = (names: string[]) => region.options.filter((o) => names.includes(o.name)).map((o) => o.id);
    const physical = cat.strands.find((x) => x.name === "Physical")!;
    let s = sampleState(cat, { women: 1, men: 0 }, display.id, display.steps.find((x) => x.code === "D7")!.id);
    s = { ...s, options: ids(["Pussy", "Anus"]), exposure: 2, details: 5, abuseOn: true, abuseStepId: physical.steps[0]!.id };
    const rec = toPresetPayload(cat, s);
    expect(rec.payload).toMatchObject({ options: [["Region", "Pussy"], ["Region", "Anus"]], exposure: 2, details: 5, abuse: { strand: "Physical", step: physical.steps[0]!.code } });
    // applied to a card that was somewhere else
    const elsewhere = { ...sampleState(cat, { women: 1, men: 0 }, display.id), exposure: 0, details: 1 };
    const applied = applyPreset(cat, elsewhere, { id: "x", name: "x", aliases: [], description: null, limits: { minMen: null, minWomen: null, exactWomen: null, minOthers: null, maxOthers: null }, ...rec });
    expect(stateKey(applied)).toBe(stateKey(s));

    // Climax is hers, not the act's
    const stim = cat.strands.find((x) => x.name === "Stimulation")!;
    const orgasm = stim.modifiers.find((m) => m.name === "Climax")!.options.find((o) => o.name === "Orgasm")!;
    let t = sampleState(cat, { women: 1, men: 0 }, stim.id, stim.steps.find((x) => x.code === "St4")!.id);
    t = { ...t, personOptions: { [t.women[0]!]: [orgasm.id] } };
    const recT = toPresetPayload(cat, t);
    expect(recT.payload.personOptions).toEqual([[["Climax", "Orgasm"]]]);
    const back = applyPreset(cat, sampleState(cat, { women: 1, men: 0 }, stim.id), { id: "y", name: "y", aliases: [], description: null, limits: { minMen: null, minWomen: null, exactWomen: null, minOthers: null, maxOthers: null }, ...recT });
    expect(back.personOptions).toEqual({ [t.women[0]!]: [orgasm.id] });
  });
});
