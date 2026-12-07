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
});
