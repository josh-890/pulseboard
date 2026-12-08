import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { parseSpheresFile, planSpheresImport, type SpheresFile } from "@/lib/intensity-spheres-transfer";
import { applySpheresImport, exportSpheres, previewSpheresImport } from "@/lib/services/intensity-spheres-transfer-service";
import { createStep, createStrand } from "@/lib/services/intensity-spheres-editor-service";

// Export / import of the spheres catalogue (S4d): the export reads back as itself (no change, idempotent apply);
// a changed file updates and adds by name, keeps what the file does not name, carries ranges by step code; a stale
// preview and a broken file are refused.
const RUN = `spt${Date.now().toString(36)}`;
const NAME = `${RUN} strand`;
let strandId = "";

beforeAll(async () => {
  strandId = (await createStrand({ sphere: "USE", name: NAME, kind: "STEPS" })).id;
  for (const code of ["T1", "T2"]) await createStep(strandId, { code, name: `${RUN} ${code}` });
  await prisma.intensityStep.updateMany({ where: { strandId, code: "T1" }, data: { valueSelf: 1 } });
});
afterAll(async () => {
  await prisma.intensityPreset.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.intensityStrand.deleteMany({ where: { name: { startsWith: RUN } } });
});

const mine = (f: SpheresFile) => f.strands.find((s) => s.name === NAME)!;

describe("spheres transfer", () => {
  it("reads its own export back without a change", async () => {
    const file = JSON.parse(JSON.stringify(await exportSpheres()));
    const preview = await previewSpheresImport(file);
    expect(preview.changes).toEqual([]);
    expect(preview.problems).toEqual([]);
    expect(preview.unchanged).toBeGreaterThan(100);
  });

  it("applies a changed file by names and keeps what it does not name", async () => {
    const file: SpheresFile = JSON.parse(JSON.stringify(await exportSpheres()));
    const s = mine(file);
    s.steps[0]!.valueSelf = 1.5; // T1 1 → 1.5
    s.steps = [{ ...s.steps[0]!, code: "T0", name: `${RUN} T0`, valueSelf: 0.5 }, ...s.steps]; // a new first step
    s.steps = s.steps.filter((x) => x.code !== "T2"); // T2 not named: it stays, after the file's steps
    s.modifiers.push({ name: "Hold", hint: null, kind: "ONE", load: false, giverOnly: false, perPerson: false, required: false, isTbd: false,
      steps: ["T1"], when: [], options: [{ name: "Firm", hint: null, points: 1, pointsReceiver: null, pointsGiver: null, pointsGiverMan: null, needsMen: false, isDefault: false }] });
    s.presets.push({ name: `${RUN} grip`, aliases: ["g"], step: "T1", payload: { options: [["Hold", "Firm"]], roles: [], fills: [], mouthDeep: false },
      limits: { minMen: null, minWomen: null, exactWomen: null, minOthers: null, maxOthers: null } });
    const preview = await previewSpheresImport(file);
    expect(preview.changes.map((c) => `${c.kind} ${c.what}`)).toEqual(expect.arrayContaining([
      `add step T0 ${RUN} T0`, `change step T1 ${RUN} T1`, "add modifier Hold", `add preset ${RUN} grip`,
    ]));
    expect(preview.changes.find((c) => c.what === `step T1 ${RUN} T1`)!.details).toEqual(["valueSelf 1 → 1.5"]);

    await applySpheresImport(file, preview.fingerprint);
    const steps = await prisma.intensityStep.findMany({ where: { strandId }, orderBy: { sortOrder: "asc" }, select: { code: true, sortOrder: true, valueSelf: true } });
    expect(steps).toEqual([{ code: "T0", sortOrder: 0, valueSelf: 0.5 }, { code: "T1", sortOrder: 1, valueSelf: 1.5 }, { code: "T2", sortOrder: 2, valueSelf: null }]);
    const hold = await prisma.intensityModifier.findFirstOrThrow({ where: { strandId, name: "Hold" } });
    const t1 = await prisma.intensityStep.findFirstOrThrow({ where: { strandId, code: "T1" } });
    expect(hold.stepIds).toEqual([t1.id]); // T1 by code
    const preset = await prisma.intensityPreset.findUniqueOrThrow({ where: { name: `${RUN} grip` }, include: { step: true } });
    expect(preset.step?.code).toBe("T1");

    // applied twice: nothing more to do
    const again = await previewSpheresImport(file);
    expect(again.changes).toEqual([]);
  });

  it("keeps a modifier of its own the file does not name — with its options, without a range (2026-12-08)", async () => {
    const local = await prisma.intensityModifier.create({
      data: { strandId, name: `${RUN} local`, kind: "TOGGLE", sortOrder: 0, options: { create: [{ name: `${RUN} local`, points: 1 }] } },
    });
    const file: SpheresFile = JSON.parse(JSON.stringify(await exportSpheres()));
    const s = mine(file);
    s.modifiers = s.modifiers.filter((m) => m.name !== local.name);
    s.steps[0]!.name = `${RUN} renamed`;
    const preview = await previewSpheresImport(file);
    await applySpheresImport(file, preview.fingerprint);
    const kept = await prisma.intensityModifier.findUniqueOrThrow({ where: { id: local.id }, include: { options: true } });
    expect(kept.options.map((o) => o.name)).toEqual([`${RUN} local`]);
    expect(kept.sortOrder).toBe(s.modifiers.length); // after the file's modifiers
  });

  it("refuses a stale preview and a broken file", async () => {
    const file = JSON.parse(JSON.stringify(await exportSpheres()));
    await expect(applySpheresImport(file, "stale")).rejects.toThrow(/changed since the preview/);
    expect(() => parseSpheresFile({ kind: "something else" })).toThrow(/not a spheres catalogue export/);
    const bad = JSON.parse(JSON.stringify(file));
    mine(bad).modifiers.push({ ...mine(bad).modifiers[0]!, name: "Broken", steps: ["ZZ"] });
    expect(() => parseSpheresFile(bad)).toThrow(/step ZZ is not in the strand/);
  });

  it("reads an older file's range and requires into steps and conditions (2026-12-08)", async () => {
    const file = JSON.parse(JSON.stringify(await exportSpheres()));
    const s = mine(file);
    const mods = s.modifiers as unknown[]; // an older file: no steps / when
    mods.push({ name: "Grip", hint: null, kind: "TOGGLE", load: false, giverOnly: false, perPerson: false, required: false, isTbd: false,
      options: [{ name: "Grip", hint: null, points: 0.5, pointsReceiver: null, pointsGiver: null, pointsGiverMan: null, needsMen: false, isDefault: false }] });
    mods.push({ name: "Old", hint: null, kind: "TOGGLE", load: false, giverOnly: false, perPerson: false, required: false, isTbd: false,
      fromStep: "T0", toStep: "T1", requires: ["Grip", "Grip"],
      options: [{ name: "Old", hint: null, points: 1, pointsReceiver: null, pointsGiver: null, pointsGiverMan: null, needsMen: false, isDefault: false }] });
    const parsed = parseSpheresFile(file);
    const old = mine(parsed).modifiers.find((m) => m.name === "Old")!;
    expect(old.steps).toEqual(["T0", "T1"]);
    expect(old.when).toEqual([{ option: "Grip", of: ["Grip"] }]);
  });

  it("plans a preset moving between strands as a change", () => {
    const base = { kind: "pulseboard.intensity-spheres" as const, version: 1, boundaries: [], fillings: [] };
    const strand = (name: string, presets: string[]) => ({ sphere: "USE" as const, name, hint: null, kind: "STEPS" as const, matrix: null, exposureAnchors: null,
      limits: { minWomen: null, maxWomen: null, minMen: null, minOthers: null }, steps: [], modifiers: [],
      presets: presets.map((p) => ({ name: p, aliases: [], step: null, payload: { options: [], roles: [], fills: [], mouthDeep: false }, limits: { minMen: null, minWomen: null, exactWomen: null, minOthers: null, maxOthers: null } })) });
    const plan = planSpheresImport({ ...base, strands: [strand("A", ["P"]), strand("B", [])] }, { ...base, strands: [strand("A", []), strand("B", ["P"])] });
    expect(plan.changes).toEqual([{ kind: "change", area: "Use · B", what: "preset P", details: ["moves from Use · A"] }]);
  });
});
