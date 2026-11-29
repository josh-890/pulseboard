import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import {
  createIntensitySign,
  createIntensitySignGroup,
  deleteIntensitySign,
  getSignsToPlace,
  mergeIntensityActs,
  previewActMerge,
  updateIntensityExtra,
  updateIntensitySign,
} from "@/lib/services/intensity-catalog-service";
import {
  getPersonIntensity,
  getSessionIntensity,
  setPersonStandingExtras,
  setSignOnPhotos,
  setStandingExtraOff,
  undoSetSignOnPhotos,
} from "@/lib/services/intensity-service";

// Intensity dimensions R1 (2026-11-30): signs on photos lift every act of the
// person there; extras retired into a sign leave the session once it is placed;
// standing extras of the person are inherited by every session; an act merges
// into another losslessly. Everything here is the test's own (prefixed RUN).
const RUN = `sgn${Date.now().toString(36)}`;
const ids: Record<string, string> = {};
const media: string[] = [];

beforeAll(async () => {
  ids.person = (await prisma.person.create({ data: { icgId: `${RUN}-p`.toUpperCase(), sexAtBirth: "female" } })).id;
  ids.session = (await prisma.session.create({ data: { name: `${RUN} session` } })).id;
  ids.c = (await prisma.sessionContribution.create({ data: { sessionId: ids.session, personId: ids.person, roleDefinitionId: "crd_model" } })).id;
  ids.scenario = (await prisma.intensityScenario.create({ data: { name: `${RUN} Scene`, sortOrder: 99 } })).id;
  ids.act = (await prisma.intensityAct.create({ data: { scenarioId: ids.scenario, name: `${RUN} Showing`, level: 2 } })).id;
  ids.copy = (await prisma.intensityAct.create({ data: { scenarioId: ids.scenario, name: `${RUN} Self Showing`, level: 2 } })).id;
  for (let i = 0; i < 3; i++) {
    const m = await prisma.mediaItem.create({
      data: { sessionId: ids.session, mediaType: "PHOTO", filename: `${RUN}.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1, fileRef: "x" },
    });
    media.push(m.id);
  }
  // The act on photos 0 and 1; photo 2 has no act of hers
  ids.ca = (await prisma.contributionAct.create({ data: { contributionId: ids.c, actId: ids.act } })).id;
  await prisma.contributionActMedia.createMany({ data: [media[0]!, media[1]!].map((mediaItemId) => ({ contributionActId: ids.ca!, mediaItemId })) });
  ids.extra = (await prisma.intensityExtra.create({ data: { name: `${RUN} Aroused (old)`, points: 0.5 } })).id;
  ids.taboo = (await prisma.intensityExtra.create({ data: { name: `${RUN} Cultural taboo`, points: 1 } })).id;
});

afterAll(async () => {
  await prisma.sessionContribution.deleteMany({ where: { id: ids.c } });
  await prisma.mediaItem.deleteMany({ where: { id: { in: media } } });
  await prisma.session.deleteMany({ where: { id: ids.session } });
  await prisma.person.deleteMany({ where: { id: ids.person } });
  await prisma.intensityScenario.deleteMany({ where: { id: ids.scenario } });
  await prisma.intensityExtra.deleteMany({ where: { id: { in: [ids.extra!, ids.taboo!] } } });
  await prisma.intensitySign.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.intensitySignGroup.deleteMany({ where: { name: { startsWith: RUN } } });
});

const match = async (entity: "SESSION" | "MEDIA_ITEM", text: string, within: string[]) => {
  const { resolveTagFilterParam, findTagMatchIds } = await import("@/lib/services/tag-filter-service");
  const filter = (await resolveTagFilterParam(text, entity))!;
  return (await findTagMatchIds(entity, filter.resolved, within)).sort();
};

describe("signs", () => {
  it("lift every act of the person on the photo — the same in SQL and in TS; a photo without her act takes none", async () => {
    const aroused = await createIntensitySign(`${RUN} Aroused`, 0.5, null);
    ids.aroused = aroused.id;
    const undo = await setSignOnPhotos([ids.person!], aroused.id, [media[0]!, media[2]!], true);
    // Photo 2 has no act of hers: not marked
    expect(undo.added.map((x) => x.mediaItemId)).toEqual([media[0]]);
    expect(await match("MEDIA_ITEM", "intensity:2.5", media)).toEqual([media[0]]);
    expect(await match("MEDIA_ITEM", "intensity:2", media)).toEqual([media[1]]);
    expect(await match("SESSION", "intensity:2.5", [ids.session!])).toEqual([ids.session]);
    expect((await getPersonIntensity(ids.person!)).peak?.value).toBe(2.5);
    const session = (await getSessionIntensity(ids.session!)).find((c) => c.id === ids.c)!;
    expect(session.signs).toEqual({ [media[0]!]: [aroused.id] });
  });

  it("one of a group per person and photo — another of the group is replaced; Undo puts it back", async () => {
    const group = await createIntensitySignGroup(`${RUN} Bondage`);
    const tied = await createIntensitySign(`${RUN} Tied`, 1, group.id);
    const restrained = await createIntensitySign(`${RUN} Restrained`, 1.5, group.id);
    await setSignOnPhotos([ids.person!], tied.id, [media[1]!], true);
    const undo = await setSignOnPhotos([ids.person!], restrained.id, [media[1]!], true);
    expect(undo.removed.map((x) => x.signId)).toEqual([tied.id]);
    const on = async () => (await prisma.contributionMediaSign.findMany({ where: { mediaItemId: media[1]! }, select: { signId: true } })).map((x) => x.signId);
    expect(await on()).toEqual([restrained.id]);
    await undoSetSignOnPhotos(undo);
    expect(await on()).toEqual([tied.id]);
    // Moving a sign into a group that a photo already holds another of is refused
    const loose = await createIntensitySign(`${RUN} Loose`, 0.5, null);
    await setSignOnPhotos([ids.person!], loose.id, [media[1]!], true);
    await expect(updateIntensitySign(loose.id, { groupId: group.id })).rejects.toThrow("another sign of that group");
    await expect(deleteIntensitySign(loose.id)).rejects.toThrow("Marked on 1 photo");
    await setSignOnPhotos([ids.person!], loose.id, [media[1]!], false);
    await deleteIntensitySign(loose.id);
    await prisma.contributionMediaSign.deleteMany({ where: { mediaItemId: media[1]! } });
  });

  it("an extra retired into a sign counts where set and is on the work list — placing the sign takes it off the session", async () => {
    await prisma.contributionExtra.create({ data: { contributionId: ids.c!, extraId: ids.extra! } });
    await updateIntensityExtra(ids.extra!, { placeAsSignId: ids.aroused! });
    expect((await getSignsToPlace()).filter((r) => r.contributionId === ids.c).map((r) => [r.extra, r.sign])).toEqual([
      [`${RUN} Aroused (old)`, `${RUN} Aroused`],
    ]);
    // Still counts as a session extra: 2 + 0.5 on photo 1, and photo 0 has the sign too: 2 + 0.5 + 0.5
    expect((await getPersonIntensity(ids.person!)).peak?.value).toBe(3);
    const undo = await setSignOnPhotos([ids.person!], ids.aroused!, [media[1]!], true);
    expect(undo.extras).toEqual([{ contributionId: ids.c, extraId: ids.extra }]);
    expect(await prisma.contributionExtra.count({ where: { contributionId: ids.c!, extraId: ids.extra! } })).toBe(0);
    expect((await getSignsToPlace()).some((r) => r.contributionId === ids.c)).toBe(false);
    await undoSetSignOnPhotos(undo);
    expect(await prisma.contributionExtra.count({ where: { contributionId: ids.c!, extraId: ids.extra! } })).toBe(1);
    await prisma.contributionExtra.deleteMany({ where: { contributionId: ids.c! } });
  });
});

describe("standing extras", () => {
  it("stand for the person in every session, in SQL and in TS — a session can switch one off", async () => {
    await setPersonStandingExtras(ids.person!, [ids.taboo!]);
    // Best occurrence: photo 0, 2 + 0.5 sign, + 1 taboo
    expect((await getPersonIntensity(ids.person!)).peak?.value).toBe(3.5);
    expect(await match("SESSION", "intensity:3.5", [ids.session!])).toEqual([ids.session]);
    const c = (await getSessionIntensity(ids.session!)).find((x) => x.id === ids.c)!;
    expect(c.standing).toEqual([{ extraId: ids.taboo, off: false }]);
    expect(c.extraIds).toEqual([]);
    await setStandingExtraOff(ids.c!, ids.taboo!, true);
    expect((await getPersonIntensity(ids.person!)).peak?.value).toBe(2.5);
    expect(await match("SESSION", "intensity:2.5", [ids.session!])).toEqual([ids.session]);
    await setStandingExtraOff(ids.c!, ids.taboo!, false);
    await setPersonStandingExtras(ids.person!, []);
  });

  it("only free extras can stand — not Max, not grouped", async () => {
    const max = await prisma.intensityExtra.findFirst({ where: { isMax: true }, select: { id: true } });
    if (max) await expect(setPersonStandingExtras(ids.person!, [max.id])).rejects.toThrow("without a group");
  });
});

describe("merging acts", () => {
  it("moves ticks, photos and anchors into the target; the old act goes", async () => {
    const ca = await prisma.contributionAct.create({ data: { contributionId: ids.c!, actId: ids.copy!, notes: "from the copy" } });
    await prisma.contributionActMedia.createMany({
      data: [
        { contributionActId: ca.id, mediaItemId: media[1]!, isAnchor: false },
        { contributionActId: ca.id, mediaItemId: media[2]!, isAnchor: true },
      ],
    });
    const preview = await previewActMerge(ids.copy!, ids.act!);
    expect([preview.ticks, preview.photos, preview.joins]).toEqual([1, 2, 1]);
    await mergeIntensityActs(ids.copy!, ids.act!);
    expect(await prisma.intensityAct.count({ where: { id: ids.copy! } })).toBe(0);
    const evidence = await prisma.contributionActMedia.findMany({ where: { contributionActId: ids.ca! }, select: { mediaItemId: true, isAnchor: true } });
    expect(evidence.map((e) => [e.mediaItemId, e.isAnchor]).sort()).toEqual(
      [
        [media[0], false],
        [media[1], false],
        [media[2], true],
      ].sort(),
    );
    await expect(mergeIntensityActs(ids.act!, ids.act!)).rejects.toThrow("itself");
  });
});
