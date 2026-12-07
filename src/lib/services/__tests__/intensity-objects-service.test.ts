import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { createPhotoAct, updatePhotoAct } from "@/lib/services/photo-act-service";
import { createModifier, createStep, createStrand, updateStrand } from "@/lib/services/intensity-spheres-editor-service";
import { createObject, deleteObject, getObjectUsage, updateObject } from "@/lib/services/intensity-objects-service";

// The object catalogue (2026-12-07) on its own strand and objects: an act carries an object whose load counts by
// the region; changing the object's diameter moves the value; a delete moves its acts and presets first.
const RUN = `obj${Date.now().toString(36)}`;
const ids: Record<string, string> = {};

beforeAll(async () => {
  ids.strand = (await createStrand({ sphere: "USE", name: `${RUN} strand`, kind: "STEPS" })).id;
  ids.step = (await createStep(ids.strand, { code: "Y1", name: `${RUN} Y1` })).id;
  await prisma.intensityStep.update({ where: { id: ids.step }, data: { valueSelf: 3 } });
  await createModifier(ids.strand, { name: "Region", kind: "MULTI" });
  const region = await prisma.intensityModifier.findFirstOrThrow({ where: { strandId: ids.strand, name: "Region" }, include: { options: true } });
  await prisma.intensityModifierOption.deleteMany({ where: { modifierId: region.id } });
  ids.pussy = (await prisma.intensityModifierOption.create({ data: { modifierId: region.id, name: "Pussy", points: 0 } })).id;
  ids.anus = (await prisma.intensityModifierOption.create({ data: { modifierId: region.id, name: "Anus", points: 1 } })).id;
  await updateStrand(ids.strand, { objectPicker: true });
  ids.dildo = (await createObject({ name: `${RUN} dildo`, kind: "TOY", groupId: null, diameterCm: 4.0, form: 2, texture: 2, weird: 0 })).id;
  ids.other = (await createObject({ name: `${RUN} other`, kind: "TOY", groupId: null, diameterCm: 2.0, form: 1, texture: 1, weird: 0 })).id;
  ids.ada = (await prisma.person.create({ data: { icgId: `${RUN}-ADA`.toUpperCase(), sexAtBirth: "female" } })).id;
  ids.session = (await prisma.session.create({ data: { name: `${RUN} s` } })).id;
  ids.c = (await prisma.sessionContribution.create({ data: { sessionId: ids.session!, personId: ids.ada!, roleDefinitionId: "crd_model" } })).id;
  ids.act = (await createPhotoAct({
    sessionId: ids.session!, mediaItemId: null, strandId: ids.strand!, stepId: ids.step!, objectId: ids.dildo!,
    participants: [{ contributionId: ids.c!, role: "SELF" }], men: [], optionIds: [ids.anus!],
  })).id;
  await prisma.intensityPreset.create({ data: { name: `${RUN} preset`, strandId: ids.strand!, payload: { options: [], roles: [], fills: [], mouthDeep: false, object: `${RUN} dildo` } } });
});

afterAll(async () => {
  await prisma.photoAct.deleteMany({ where: { sessionId: ids.session } });
  await prisma.intensityPreset.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.intensityStrand.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.intensityObject.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.sessionContribution.deleteMany({ where: { sessionId: ids.session } });
  await prisma.session.deleteMany({ where: { id: ids.session } });
  await prisma.person.deleteMany({ where: { id: ids.ada } });
});

const value = async () => (await prisma.photoActParticipant.findFirstOrThrow({ where: { contributionId: ids.c } })).value;

describe("objects", () => {
  it("counts the object by the region chosen", async () => {
    // step 3 + anus 1 + 4 cm anal (BI 5.6 High +1)
    expect(await value()).toBe(5);
    await updatePhotoAct(ids.act!, {
      sessionId: ids.session!, mediaItemId: null, strandId: ids.strand!, stepId: ids.step!, objectId: ids.dildo!,
      participants: [{ contributionId: ids.c!, role: "SELF" }], men: [], optionIds: [ids.pussy!],
    });
    expect(await value()).toBe(3.5); // vaginal BI 4.6 Medium +0.5
  });

  it("refuses an object on a strand that takes none", async () => {
    const plain = (await createStrand({ sphere: "USE", name: `${RUN} plain`, kind: "STEPS" })).id;
    const st = (await createStep(plain, { code: "Z1", name: `${RUN} Z1` })).id;
    await prisma.intensityStep.update({ where: { id: st }, data: { valueSelf: 1 } });
    await expect(createPhotoAct({
      sessionId: ids.session!, mediaItemId: null, strandId: plain, stepId: st, objectId: ids.dildo!,
      participants: [{ contributionId: ids.c!, role: "SELF" }], men: [], optionIds: [],
    })).rejects.toThrow(/takes no object/);
  });

  it("moves the values when the object's diameter changes", async () => {
    const r = await updateObject(ids.dildo!, { diameterCm: 7.5 });
    expect(await value()).toBe(5); // vaginal D 10 → BI 10 Extreme +2
    expect(r?.impact.moves).toContainEqual({ from: 3.5, to: 5, count: 1 });
  });

  it("renames the object in the presets", async () => {
    await updateObject(ids.dildo!, { name: `${RUN} big dildo` });
    const p = await prisma.intensityPreset.findUniqueOrThrow({ where: { name: `${RUN} preset` } });
    expect((p.payload as { object: string }).object).toBe(`${RUN} big dildo`);
  });

  it("deletes an object in use only by moving its acts and presets", async () => {
    expect(await getObjectUsage(ids.dildo!)).toEqual({ acts: 1, presets: 1 });
    await expect(deleteObject(ids.dildo!, null)).rejects.toThrow(/choose where they go/);
    await deleteObject(ids.dildo!, ids.other!);
    expect((await prisma.photoAct.findUniqueOrThrow({ where: { id: ids.act } })).objectId).toBe(ids.other);
    expect(await value()).toBe(3); // 2 cm vaginal: BI 1 → 0
    const p = await prisma.intensityPreset.findUniqueOrThrow({ where: { name: `${RUN} preset` } });
    expect((p.payload as { object: string }).object).toBe(`${RUN} other`);
  });
});
