import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import {
  createIntensityActlet,
  createIntensityActletGroup,
  deleteIntensityActlet,
  getIntensityActletUsage,
  getIntensityCatalog,
  setIntensityActletTags,
  updateIntensityActlet,
} from "@/lib/services/intensity-catalog-service";

// Actlets (2026-11-29): one fact, one store — ticks and per-photo marks hang on
// the act's tick and evidence with cascade, so nothing is left behind.
// Everything here is the test's own (prefixed RUN) and removed by id afterwards.
const RUN = `acl${Date.now().toString(36)}`;
const ids: Record<string, string> = {};
const media: string[] = [];

beforeAll(async () => {
  ids.person = (await prisma.person.create({ data: { icgId: `${RUN}-p`.toUpperCase(), sexAtBirth: "female" } })).id;
  ids.session = (await prisma.session.create({ data: { name: `${RUN} session` } })).id;
  ids.c = (await prisma.sessionContribution.create({ data: { sessionId: ids.session, personId: ids.person, roleDefinitionId: "crd_model" } })).id;
  ids.scenario = (await prisma.intensityScenario.create({ data: { name: `${RUN} Scene`, sortOrder: 99 } })).id;
  ids.act = (await prisma.intensityAct.create({ data: { scenarioId: ids.scenario, name: `${RUN} Sex`, level: 5 } })).id;
  ids.other = (await prisma.intensityAct.create({ data: { scenarioId: ids.scenario, name: `${RUN} Other`, level: 2 } })).id;
  for (let i = 0; i < 2; i++) {
    const m = await prisma.mediaItem.create({
      data: { sessionId: ids.session, mediaType: "PHOTO", filename: `${RUN}.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1, fileRef: "x" },
    });
    media.push(m.id);
  }
  ids.tagGroup = (await prisma.tagGroup.create({ data: { name: `${RUN} group`, slug: `${RUN}-group` } })).id;
  ids.tag = (await prisma.tagDefinition.create({ data: { groupId: ids.tagGroup, name: `${RUN} close`, slug: `${RUN}-close` } })).id;
});

afterAll(async () => {
  await prisma.sessionContribution.deleteMany({ where: { id: ids.c } });
  await prisma.mediaItem.deleteMany({ where: { id: { in: media } } });
  await prisma.session.deleteMany({ where: { id: ids.session } });
  await prisma.person.deleteMany({ where: { id: ids.person } });
  await prisma.intensityScenario.deleteMany({ where: { id: ids.scenario } });
  await prisma.tagDefinition.deleteMany({ where: { id: ids.tag } });
  await prisma.tagGroup.deleteMany({ where: { id: ids.tagGroup } });
});

/** Ticks the act, links both photos, ticks the actlet and marks the first photo */
async function rate(actletId: string) {
  const ca = await prisma.contributionAct.create({ data: { contributionId: ids.c!, actId: ids.act! } });
  await prisma.contributionActMedia.createMany({ data: media.map((mediaItemId) => ({ contributionActId: ca.id, mediaItemId })) });
  await prisma.contributionActActlet.create({ data: { contributionActId: ca.id, actletId } });
  await prisma.contributionActMediaActlet.create({ data: { contributionActId: ca.id, mediaItemId: media[0]!, actletId } });
  return ca.id;
}

describe("actlets", () => {
  it("belong to their act: listed in the catalog with points, group and implied tags", async () => {
    const group = await createIntensityActletGroup(ids.act!, "View");
    const a = await createIntensityActlet(ids.act!, "Unusual position", 0.5);
    await updateIntensityActlet(a.id, { groupId: group.id });
    await setIntensityActletTags(a.id, [ids.tag!, ids.tag!]);
    const act = (await getIntensityCatalog()).scenarios.find((s) => s.id === ids.scenario)!.acts.find((x) => x.id === ids.act)!;
    expect(act.actlets.map((x) => [x.name, x.points, x.groupId, x.tags.length])).toEqual([["Unusual position", 0.5, group.id, 1]]);
    expect(act.actletGroups.map((g) => g.name)).toEqual(["View"]);
    ids.actlet = a.id;
  });

  it("refuse a group of another act and points off the 0.1 grid", async () => {
    const foreign = await createIntensityActletGroup(ids.other!, "Elsewhere");
    await expect(updateIntensityActlet(ids.actlet!, { groupId: foreign.id })).rejects.toThrow("another act");
    await expect(createIntensityActlet(ids.act!, "Odd", 0.35)).rejects.toThrow("steps of 0.1");
  });

  it("refuse a group that would leave a photo with two of it", async () => {
    const ca = await rate(ids.actlet!);
    const second = await createIntensityActlet(ids.act!, "Close-up", 0);
    await prisma.contributionActMediaActlet.create({ data: { contributionActId: ca, mediaItemId: media[0]!, actletId: second.id } });
    const group = (await prisma.intensityActlet.findUniqueOrThrow({ where: { id: ids.actlet! } })).groupId!;
    await expect(updateIntensityActlet(second.id, { groupId: group })).rejects.toThrow("A photo shows it together");
    await deleteIntensityActlet(second.id);
    await prisma.contributionAct.delete({ where: { id: ca } });
  });

  it("leave nothing behind: unlinking the photo takes its mark, unticking the act takes ticks and marks", async () => {
    const ca = await rate(ids.actlet!);
    expect(await getIntensityActletUsage(ids.actlet!)).toEqual({ ticks: 1, photos: 1, sessions: 1 });
    await prisma.contributionActMedia.delete({ where: { contributionActId_mediaItemId: { contributionActId: ca, mediaItemId: media[0]! } } });
    expect(await prisma.contributionActMediaActlet.count({ where: { contributionActId: ca } })).toBe(0);
    expect(await prisma.contributionActActlet.count({ where: { contributionActId: ca } })).toBe(1); // the tick stays
    await prisma.contributionAct.delete({ where: { id: ca } });
    expect(await getIntensityActletUsage(ids.actlet!)).toEqual({ ticks: 0, photos: 0, sessions: 0 });
  });

  it("deleting an actlet takes its ticks, marks and tag links — the act's tick and evidence stay", async () => {
    const ca = await rate(ids.actlet!);
    await deleteIntensityActlet(ids.actlet!);
    expect(await prisma.contributionActActlet.count({ where: { contributionActId: ca } })).toBe(0);
    expect(await prisma.contributionActMediaActlet.count({ where: { contributionActId: ca } })).toBe(0);
    expect(await prisma.intensityActletTag.count({ where: { actletId: ids.actlet! } })).toBe(0);
    expect(await prisma.contributionActMedia.count({ where: { contributionActId: ca } })).toBe(2);
    await prisma.contributionAct.delete({ where: { id: ca } });
  });

  it("lift the value the same way in SQL and in TS — a session at its best occurrence, a photo by its own marks", async () => {
    const { resolveTagFilterParam, findTagMatchIds } = await import("@/lib/services/tag-filter-service");
    const { getPersonIntensity } = await import("@/lib/services/intensity-service");
    const bonus = await createIntensityActlet(ids.act!, "Bonus", 1);
    const precise = await createIntensityActlet(ids.act!, "Precise", 0.5);
    const ca = await prisma.contributionAct.create({ data: { contributionId: ids.c!, actId: ids.act! } });
    await prisma.contributionActMedia.createMany({ data: media.map((mediaItemId) => ({ contributionActId: ca.id, mediaItemId })) });
    // Photo 1 shows both (5 + 1.5), photo 2 the act alone (5)
    await prisma.contributionActActlet.createMany({ data: [bonus.id, precise.id].map((actletId) => ({ contributionActId: ca.id, actletId })) });
    await prisma.contributionActMediaActlet.createMany({
      data: [bonus.id, precise.id].map((actletId) => ({ contributionActId: ca.id, mediaItemId: media[0]!, actletId })),
    });
    const match = async (entity: "SESSION" | "MEDIA_ITEM", text: string, within: string[]) => {
      const filter = (await resolveTagFilterParam(text, entity))!;
      return (await findTagMatchIds(entity, filter.resolved, within)).sort();
    };
    expect(await match("SESSION", "intensity:6.5", [ids.session!])).toEqual([ids.session]);
    expect(await match("MEDIA_ITEM", "intensity:6.5", media)).toEqual([media[0]]);
    expect(await match("MEDIA_ITEM", "intensity:5", media)).toEqual([media[1]]);
    expect((await getPersonIntensity(ids.person!)).peak?.value).toBe(6.5);
    await prisma.contributionAct.delete({ where: { id: ca.id } });
  });

  it("on photos: ticks and links the act, marks the photo, replaces another of its group; Undo takes back only that", async () => {
    const { applyActletToPhotos, undoApplyActletToPhotos, unmarkActletFromPhotos } = await import("@/lib/services/intensity-service");
    const group = await createIntensityActletGroup(ids.act!, "Shot");
    const near = await createIntensityActlet(ids.act!, "Near", 0, group.id);
    const far = await createIntensityActlet(ids.act!, "Far", 0, group.id);
    const first = await applyActletToPhotos([ids.person!], near.id, [media[0]!]);
    const ca = first.undo.act.createdActIds[0]!;
    expect(await prisma.contributionActMediaActlet.findMany({ where: { contributionActId: ca }, select: { actletId: true } })).toEqual([{ actletId: near.id }]);
    const second = await applyActletToPhotos([ids.person!], far.id, [media[0]!]);
    expect(second.undo.replaced).toEqual([{ contributionActId: ca, mediaItemId: media[0], actletId: near.id }]);
    expect(await prisma.contributionActMediaActlet.findMany({ where: { contributionActId: ca }, select: { actletId: true } })).toEqual([{ actletId: far.id }]);
    await undoApplyActletToPhotos(second.undo);
    expect(await prisma.contributionActMediaActlet.findMany({ where: { contributionActId: ca }, select: { actletId: true } })).toEqual([{ actletId: near.id }]);
    expect(await prisma.contributionActActlet.count({ where: { contributionActId: ca, actletId: far.id } })).toBe(0);
    await unmarkActletFromPhotos([ids.person!], near.id, [media[0]!]);
    expect(await prisma.contributionActMediaActlet.count({ where: { contributionActId: ca } })).toBe(0);
    expect(await prisma.contributionActActlet.count({ where: { contributionActId: ca, actletId: near.id } })).toBe(1);
    await undoApplyActletToPhotos(first.undo);
    expect(await prisma.contributionAct.count({ where: { id: ca } })).toBe(0);
  });

  it("merging two contributions carries actlet ticks and marks into the act that stays", async () => {
    const { mergeContributionIntensityInTx } = await import("@/lib/services/intensity-service");
    const a = await createIntensityActlet(ids.act!, "Merged", 0.5);
    // The absorbed side: another session's contribution (a merged session's), its photo moved along
    const s2 = (await prisma.session.create({ data: { name: `${RUN} absorbed` } })).id;
    const c2 = (await prisma.sessionContribution.create({ data: { sessionId: s2, personId: ids.person!, roleDefinitionId: "crd_model" } })).id;
    const keep = await prisma.contributionAct.create({ data: { contributionId: ids.c!, actId: ids.act! } });
    const gone = await prisma.contributionAct.create({ data: { contributionId: c2, actId: ids.act! } });
    await prisma.contributionActMedia.create({ data: { contributionActId: gone.id, mediaItemId: media[1]! } });
    await prisma.contributionActActlet.create({ data: { contributionActId: gone.id, actletId: a.id } });
    await prisma.contributionActMediaActlet.create({ data: { contributionActId: gone.id, mediaItemId: media[1]!, actletId: a.id } });
    await prisma.$transaction((tx) => mergeContributionIntensityInTx(tx, c2, ids.c!));
    expect(await prisma.contributionActActlet.count({ where: { contributionActId: keep.id, actletId: a.id } })).toBe(1);
    expect(await prisma.contributionActMediaActlet.count({ where: { contributionActId: keep.id, mediaItemId: media[1]!, actletId: a.id } })).toBe(1);
    await prisma.sessionContribution.delete({ where: { id: c2 } });
    await prisma.session.delete({ where: { id: s2 } });
    await prisma.contributionAct.delete({ where: { id: keep.id } });
  });

  it("are found: actlet: matches marked photos and sessions that tick it; an implied tag finds the marked photo", async () => {
    const { resolveTagFilterParam, findTagMatchIds } = await import("@/lib/services/tag-filter-service");
    const a = await createIntensityActlet(ids.act!, "Searchable", 0);
    await setIntensityActletTags(a.id, [ids.tag!]);
    const ca = await prisma.contributionAct.create({ data: { contributionId: ids.c!, actId: ids.act! } });
    await prisma.contributionActMedia.createMany({ data: media.map((mediaItemId) => ({ contributionActId: ca.id, mediaItemId })) });
    await prisma.contributionActActlet.create({ data: { contributionActId: ca.id, actletId: a.id } });
    await prisma.contributionActMediaActlet.create({ data: { contributionActId: ca.id, mediaItemId: media[1]!, actletId: a.id } });
    const match = async (entity: "SESSION" | "MEDIA_ITEM", text: string, within: string[]) => {
      const filter = (await resolveTagFilterParam(text, entity))!;
      expect(filter.problems ?? []).toEqual([]);
      return (await findTagMatchIds(entity, filter.resolved, within)).sort();
    };
    expect(await match("MEDIA_ITEM", `actlet:"${RUN} Sex/Searchable"`, media)).toEqual([media[1]]);
    expect(await match("SESSION", `actlet:Searchable`, [ids.session!])).toEqual([ids.session]);
    // The implied tag is never written to the photo — yet the photo is found by it
    expect(await prisma.mediaItemTag.count({ where: { mediaItemId: media[1]! } })).toBe(0);
    expect(await match("MEDIA_ITEM", `"${RUN} close"`, media)).toEqual([media[1]]);
    await prisma.contributionAct.delete({ where: { id: ca.id } });
    await deleteIntensityActlet(a.id);
  });

  it("an act made an actlet of another moves losslessly: ticks, photos (marked), extras — values unchanged at the keeping points", async () => {
    const { convertActToActlet, previewActToActlet } = await import("@/lib/services/intensity-catalog-service");
    const { getPersonIntensity } = await import("@/lib/services/intensity-service");
    const from = await prisma.intensityAct.create({ data: { scenarioId: ids.scenario!, name: `${RUN} Fisting`, level: 6 } });
    const extra = await prisma.intensityExtra.create({ data: { name: `${RUN} public`, points: 0.5 } });
    const ca = await prisma.contributionAct.create({ data: { contributionId: ids.c!, actId: from.id, notes: "seen" } });
    await prisma.contributionActMedia.createMany({ data: media.map((mediaItemId) => ({ contributionActId: ca.id, mediaItemId })) });
    await prisma.contributionActExtra.create({ data: { contributionActId: ca.id, extraId: extra.id, mode: "ADD" } });
    const before = (await getPersonIntensity(ids.person!)).peak?.value;

    const preview = await previewActToActlet(from.id, ids.act!);
    expect(preview).toMatchObject({ keepPoints: 1, ticks: 1, photos: 2, joins: 0 });
    await convertActToActlet(from.id, ids.act!, "Fist", preview.keepPoints);

    expect(await prisma.intensityAct.count({ where: { id: from.id } })).toBe(0);
    const target = await prisma.contributionAct.findUniqueOrThrow({
      where: { contributionId_actId: { contributionId: ids.c!, actId: ids.act! } },
      select: { id: true, notes: true, actlets: true, media: { select: { mediaItemId: true, actlets: true } }, extras: true },
    });
    expect(target.notes).toBe("seen");
    expect(target.actlets).toHaveLength(1);
    expect(target.media.map((m) => [m.mediaItemId, m.actlets.length]).sort()).toEqual(media.map((m) => [m, 1]).sort());
    expect(target.extras.map((e) => e.extraId)).toEqual([extra.id]);
    expect((await getPersonIntensity(ids.person!)).peak?.value).toBe(before);

    await expect(previewActToActlet(ids.act!, ids.act!)).rejects.toThrow("itself");
    await prisma.contributionAct.delete({ where: { id: target.id } });
    await prisma.intensityExtra.delete({ where: { id: extra.id } });
  });

  it("a giving / receiving pair folds into one act with sides — every tick and photo keeps its value, now with its side", async () => {
    const { foldPairIntoSides, previewFoldPair } = await import("@/lib/services/intensity-catalog-service");
    const { getPersonIntensity, applyActletToPhotos } = await import("@/lib/services/intensity-service");
    const rec = await prisma.intensityAct.create({ data: { scenarioId: ids.scenario!, name: `${RUN} Fist (receiving)`, level: 6 } });
    const giv = await prisma.intensityAct.create({ data: { scenarioId: ids.scenario!, name: `${RUN} Fist (giving)`, level: 5.5 } });
    // Receiving on photo 1, giving on photo 2 — same person, same session
    const r = await prisma.contributionAct.create({ data: { contributionId: ids.c!, actId: rec.id } });
    await prisma.contributionActMedia.create({ data: { contributionActId: r.id, mediaItemId: media[0]! } });
    const g = await prisma.contributionAct.create({ data: { contributionId: ids.c!, actId: giv.id } });
    await prisma.contributionActMedia.create({ data: { contributionActId: g.id, mediaItemId: media[1]! } });
    const before = (await getPersonIntensity(ids.person!)).peak?.value;

    const preview = await previewFoldPair(giv.id);
    expect(preview).toMatchObject({ base: `${RUN} Fist`, givingPoints: -0.5, joins: 1 });
    await foldPairIntoSides(giv.id);

    expect(await prisma.intensityAct.count({ where: { id: giv.id } })).toBe(0);
    const act = await prisma.intensityAct.findUniqueOrThrow({
      where: { id: rec.id },
      select: { name: true, actletGroups: { select: { isSide: true } }, actlets: { select: { id: true, name: true, points: true } } },
    });
    expect(act.name).toBe(`${RUN} Fist`);
    expect(act.actletGroups).toEqual([{ isSide: true }]);
    const side = Object.fromEntries(act.actlets.map((x) => [x.name, x]));
    expect([side.receiving?.points, side.giving?.points]).toEqual([0, -0.5]);
    const marks = await prisma.contributionActMediaActlet.findMany({ where: { contributionActId: r.id }, select: { mediaItemId: true, actletId: true } });
    expect(marks.map((m) => [m.mediaItemId, m.actletId]).sort()).toEqual(
      [
        [media[0], side.receiving!.id],
        [media[1], side.giving!.id],
      ].sort(),
    );
    expect((await getPersonIntensity(ids.person!)).peak?.value).toBe(before);

    // A side group allows both sides on one photo ("both") — marking one does not replace the other
    await applyActletToPhotos([ids.person!], side.giving!.id, [media[0]!]);
    expect(await prisma.contributionActMediaActlet.count({ where: { contributionActId: r.id, mediaItemId: media[0]! } })).toBe(2);

    await expect(previewFoldPair(ids.act!)).rejects.toThrow("not one side");
    await prisma.contributionAct.delete({ where: { id: r.id } });
  });
});
