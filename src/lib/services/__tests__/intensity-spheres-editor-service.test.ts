import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { createPhotoAct } from "@/lib/services/photo-act-service";
import {
  createFilling,
  createStep,
  createStrand,
  deleteFilling,
  deleteStep,
  deleteStrand,
  getStepUsage,
  moveStep,
  createModifier,
  createOption,
  updateModifier,
  updateOption,
  deleteOption,
  deleteModifier,
  getOptionUsage,
  updateFilling,
  updateStep,
} from "@/lib/services/intensity-spheres-editor-service";

// The catalogue editor (S4a) on its own strand: a value change recomputes and names the impact, the steps keep a
// dense order and a modifier's range follows them, a step in use moves its acts before it goes, a filling's rename
// rewrites the presets, a strand in use stays.
const RUN = `spe${Date.now().toString(36)}`;
const ids: Record<string, string> = {};

beforeAll(async () => {
  ids.strand = (await createStrand({ sphere: "DISPLAY", name: `${RUN} strand`, kind: "STEPS" })).id;
  for (const [code, v] of [["X1", 1], ["X2", 2], ["X3", 3]] as const) {
    ids[code] = (await createStep(ids.strand, { code, name: `${RUN} ${code}` })).id;
    await prisma.intensityStep.update({ where: { id: ids[code] }, data: { valueSelf: v } });
  }
  ids.mod = (await prisma.intensityModifier.create({ data: { strandId: ids.strand!, name: `${RUN} mod`, fromStep: 1, toStep: 2 } })).id;
  ids.ada = (await prisma.person.create({ data: { icgId: `${RUN}-ADA`.toUpperCase(), sexAtBirth: "female" } })).id;
  ids.session = (await prisma.session.create({ data: { name: `${RUN} s` } })).id;
  ids.c = (await prisma.sessionContribution.create({ data: { sessionId: ids.session!, personId: ids.ada!, roleDefinitionId: "crd_model" } })).id;
  await createPhotoAct({ sessionId: ids.session!, mediaItemId: null, strandId: ids.strand!, stepId: ids.X2!, participants: [{ contributionId: ids.c!, role: "SELF" }], men: [], optionIds: [] });
});

afterAll(async () => {
  await prisma.photoAct.deleteMany({ where: { sessionId: ids.session } });
  await prisma.intensityPreset.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.intensityStrand.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.intensityFilling.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.sessionContribution.deleteMany({ where: { sessionId: ids.session } });
  await prisma.session.deleteMany({ where: { id: ids.session } });
  await prisma.person.deleteMany({ where: { id: ids.ada } });
});

const value = async () => (await prisma.photoActParticipant.findFirstOrThrow({ where: { contributionId: ids.c } })).value;
const order = async () => (await prisma.intensityStep.findMany({ where: { strandId: ids.strand }, orderBy: { sortOrder: "asc" }, select: { code: true, sortOrder: true } }));

describe("spheres catalogue editor", () => {
  it("recomputes a value change and names its impact", async () => {
    expect(await value()).toBe(2);
    const { impact } = await updateStep(ids.X2!, { valueSelf: 2.5 });
    expect(await value()).toBe(2.5);
    expect(impact.moves).toContainEqual({ from: 2, to: 2.5, count: 1 });
  });

  it("keeps a dense order and carries a modifier's range along", async () => {
    await moveStep(ids.X1!, 2); // X2 X3 X1 — the range X2..X3 is now 0..1
    expect((await order()).map((s) => `${s.code}${s.sortOrder}`)).toEqual(["X20", "X31", "X12"]);
    expect(await prisma.intensityModifier.findUniqueOrThrow({ where: { id: ids.mod }, select: { fromStep: true, toStep: true } })).toEqual({ fromStep: 0, toStep: 1 });
  });

  it("deletes a step in use only by moving its acts", async () => {
    expect(await getStepUsage(ids.X2!)).toEqual({ acts: 1, presets: 0 });
    await expect(deleteStep(ids.X2!, null)).rejects.toThrow(/choose where they go/);
    const { impact } = await deleteStep(ids.X2!, ids.X3!);
    expect(await value()).toBe(3);
    expect(impact.moves).toContainEqual({ from: 2.5, to: 3, count: 1 });
    expect((await order()).map((s) => `${s.code}${s.sortOrder}`)).toEqual(["X30", "X11"]);
    expect(await prisma.intensityModifier.findUniqueOrThrow({ where: { id: ids.mod }, select: { fromStep: true, toStep: true } })).toEqual({ fromStep: 0, toStep: 0 });
  });

  it("rewrites the presets when a filling is renamed or deleted", async () => {
    await createFilling({ name: `${RUN} plug`, loadPoints: 0.5 });
    await createFilling({ name: `${RUN} toy`, loadPoints: 1 });
    const [plug, toy] = await Promise.all([`${RUN} plug`, `${RUN} toy`].map((name) => prisma.intensityFilling.findUniqueOrThrow({ where: { name } })));
    await prisma.intensityPreset.create({ data: { name: `${RUN} preset`, strandId: ids.strand!, payload: { options: [], roles: [], fills: [["ANUS", `${RUN} plug`]], mouthDeep: false } } });
    await updateFilling(plug!.id, { name: `${RUN} butt plug` });
    const payload = async () => (await prisma.intensityPreset.findUniqueOrThrow({ where: { name: `${RUN} preset` } })).payload;
    expect(await payload()).toMatchObject({ fills: [["ANUS", `${RUN} butt plug`]] });
    await expect(deleteFilling(plug!.id, null)).rejects.toThrow(/choose where they go/);
    await deleteFilling(plug!.id, toy!.id);
    expect(await payload()).toMatchObject({ fills: [["ANUS", `${RUN} toy`]] });
  });

  it("keeps a strand while acts use it", async () => {
    await expect(deleteStrand(ids.strand!)).rejects.toThrow(/1 acts use this strand/);
  });
});

describe("spheres catalogue editor — modifiers (S4b)", () => {
  const sub: Record<string, string> = {};
  beforeAll(async () => {
    // a second strand with a modifier of the same name: its presets must stay as they are
    sub.other = (await createStrand({ sphere: "USE", name: `${RUN} other`, kind: "STEPS" })).id;
    sub.mod = (await createModifier(ids.strand!, { name: "Grip", kind: "MULTI" })).id;
    sub.otherMod = (await createModifier(sub.other!, { name: "Grip", kind: "MULTI" })).id;
    sub.a = (await createOption(sub.mod!, { name: "Soft", points: 0 })).id;
    sub.b = (await createOption(sub.mod!, { name: "Hard", points: 1 })).id;
    await createOption(sub.otherMod!, { name: "Soft", points: 0 });
    await prisma.intensityPreset.create({ data: { name: `${RUN} mine`, strandId: ids.strand!, payload: { options: [["Grip", "Soft"]], roles: [], fills: [], mouthDeep: false } } });
    await prisma.intensityPreset.create({ data: { name: `${RUN} theirs`, strandId: sub.other!, payload: { options: [["Grip", "Soft"]], roles: [], fills: [], mouthDeep: false } } });
    const act = await prisma.photoAct.findFirstOrThrow({ where: { sessionId: ids.session } });
    sub.act = act.id;
    await prisma.photoActOption.createMany({ data: [{ photoActId: act.id, optionId: sub.a! }, { photoActId: act.id, optionId: sub.b! }] });
  });
  const payload = async (name: string) => (await prisma.intensityPreset.findUniqueOrThrow({ where: { name: `${RUN} ${name}` } })).payload;

  it("renames a modifier and an option in its own strand's presets only", async () => {
    await updateModifier(sub.mod!, { name: "Hold" });
    await updateOption(sub.a!, { name: "Gentle" });
    expect(await payload("mine")).toMatchObject({ options: [["Hold", "Gentle"]] });
    expect(await payload("theirs")).toMatchObject({ options: [["Grip", "Soft"]] });
  });

  it("keeps “several” while an act carries two of its options", async () => {
    await expect(updateModifier(sub.mod!, { kind: "ONE" })).rejects.toThrow(/1 acts carry several/);
  });

  it("recomputes an option's points and moves its acts when it is deleted", async () => {
    const { impact } = await updateOption(sub.b!, { points: 1.5 });
    expect(impact.changed).toBe(1);
    expect(await getOptionUsage(sub.a!)).toEqual({ acts: 1, presets: 1 });
    await deleteOption(sub.a!, sub.b!); // the act already has Hard: Gentle just goes
    expect((await prisma.photoActOption.findMany({ where: { photoActId: sub.act } })).map((o) => o.optionId)).toEqual([sub.b]);
    expect(await payload("mine")).toMatchObject({ options: [["Hold", "Hard"]] });
  });

  it("deletes a modifier: acts and presets lose it", async () => {
    await deleteModifier(sub.mod!);
    expect(await prisma.photoActOption.count({ where: { photoActId: sub.act } })).toBe(0);
    expect(await payload("mine")).toMatchObject({ options: [] });
  });
});
