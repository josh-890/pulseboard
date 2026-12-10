import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { createPhotoActs, updatePhotoActs, type PhotoActInput } from "@/lib/services/photo-act-service";

// The same act on several photos changed together (2026-12-10): every act rewritten, the values written again; and
// back again (Undo). A strand of its own on the DEV database, fixtures removed afterwards.
const RUN = `pau${Date.now().toString(36)}`;
const ids: Record<string, string> = {};

beforeAll(async () => {
  ids.strand = (await prisma.intensityStrand.create({ data: { sphere: "DISPLAY", name: `${RUN} show`, kind: "STEPS", sortOrder: 999 } })).id;
  ids.low = (await prisma.intensityStep.create({ data: { strandId: ids.strand, code: "T1", name: `${RUN} T1`, sortOrder: 0, valueSelf: 2 } })).id;
  ids.high = (await prisma.intensityStep.create({ data: { strandId: ids.strand, code: "T2", name: `${RUN} T2`, sortOrder: 1, valueSelf: 3.5 } })).id;
  ids.ada = (await prisma.person.create({ data: { icgId: `${RUN}-ADA`.toUpperCase(), sexAtBirth: "female" } })).id;
  ids.session = (await prisma.session.create({ data: { name: `${RUN} s` } })).id;
  ids.cAda = (await prisma.sessionContribution.create({ data: { sessionId: ids.session, personId: ids.ada, roleDefinitionId: "crd_model" } })).id;
});

afterAll(async () => {
  await prisma.photoAct.deleteMany({ where: { sessionId: ids.session } });
  await prisma.intensityStrand.deleteMany({ where: { id: ids.strand } });
  await prisma.sessionContribution.deleteMany({ where: { sessionId: ids.session } });
  await prisma.session.deleteMany({ where: { id: ids.session } });
  await prisma.person.deleteMany({ where: { id: ids.ada } });
});

const input = (stepId: string): PhotoActInput => ({
  sessionId: ids.session!, mediaItemId: null, strandId: ids.strand!, stepId, men: [], optionIds: [],
  participants: [{ contributionId: ids.cAda!, role: "SELF" }],
});

describe("changing the same act on several photos", () => {
  it("rewrites every act and writes the values again — and back (Undo)", async () => {
    const made = await createPhotoActs([input(ids.low!), input(ids.low!), input(ids.low!)]);
    expect(made.map((a) => a.participants[0]!.value)).toEqual([2, 2, 2]);

    const changed = await updatePhotoActs(made.map((a) => ({ id: a.id, input: input(ids.high!) })));
    expect(changed).toHaveLength(3);
    expect(new Set(changed.map((a) => a.stepId))).toEqual(new Set([ids.high]));
    expect(changed.map((a) => a.participants[0]!.value)).toEqual([3.5, 3.5, 3.5]);
    expect(await prisma.photoAct.count({ where: { sessionId: ids.session } })).toBe(3); // changed, none added

    const back = await updatePhotoActs(made.map((a) => ({ id: a.id, input: input(ids.low!) })));
    expect(back.map((a) => a.participants[0]!.value)).toEqual([2, 2, 2]);
  });

  it("changes nothing when one of them fails — one transaction", async () => {
    const [a] = await createPhotoActs([input(ids.low!)]);
    await expect(updatePhotoActs([{ id: a!.id, input: input(ids.high!) }, { id: "no-such-act", input: input(ids.high!) }])).rejects.toThrow();
    expect((await prisma.photoAct.findUniqueOrThrow({ where: { id: a!.id } })).stepId).toBe(ids.low);
  });
});
