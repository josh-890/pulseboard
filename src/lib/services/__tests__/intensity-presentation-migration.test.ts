import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { DISPLAY_MATRIX } from "@/lib/intensity-presentation";
import { ACT_ANCHORS, migratePresentation, neutralGrade } from "@/lib/services/intensity-presentation-migration";
import { tickValuesSql } from "@/lib/services/tag-predicates";
import { getIntensityMax } from "@/lib/services/intensity-catalog-service";

// The round-4 migration (2026-12-04) on fixtures of its own, run in a transaction
// that is always rolled back: Framing → Details, Pose → Exposure (unchecked) +
// tags, Anal → Region Anus (+ Both, Delta), the groups gone, values reported.
const RUN = `ipm${Date.now().toString(36)}`;
const ids: Record<string, string> = {};
class Rollback extends Error {}

beforeAll(async () => {
  ids.person = (await prisma.person.create({ data: { icgId: `${RUN}-p`.toUpperCase(), sexAtBirth: "female" } })).id;
  await prisma.personAlias.create({ data: { personId: ids.person, name: `${RUN} ada`, isCommon: true } });
  ids.session = (await prisma.session.create({ data: { name: `${RUN} s` } })).id;
  ids.contribution = (await prisma.sessionContribution.create({ data: { sessionId: ids.session, personId: ids.person, roleDefinitionId: "crd_model" } })).id;
  ids.scenario = (await prisma.intensityScenario.create({ data: { name: `${RUN} solo`, sortOrder: 99 } })).id;
  ids.ladder = (await prisma.intensityLadder.create({ data: { name: `${RUN} display` } })).id;
  ids.act = (await prisma.intensityAct.create({ data: { scenarioId: ids.scenario, name: "Showing", level: 2, ladderId: ids.ladder } })).id;
  const pose = (await prisma.intensityActletGroup.create({ data: { actId: ids.act, name: "Pose" } })).id;
  const framing = (await prisma.intensityActletGroup.create({ data: { actId: ids.act, name: "Framing" } })).id;
  ids.tag = (await prisma.tagDefinition.findFirstOrThrow({ select: { id: true } })).id;
  ids.extreme = (await prisma.intensityActlet.create({ data: { actId: ids.act, name: "Extreme spread", points: 0.5, groupId: pose, tags: { create: { tagDefinitionId: ids.tag } } } })).id;
  ids.macro = (await prisma.intensityActlet.create({ data: { actId: ids.act, name: "Macro", points: 1, groupId: framing } })).id;
  ids.wide = (await prisma.intensityActlet.create({ data: { actId: ids.act, name: "Wide spread", points: 0, groupId: pose } })).id;
  ids.anal = (await prisma.intensityActlet.create({ data: { actId: ids.act, name: "Anal", points: 1.5 } })).id;
  ids.photo = (
    await prisma.mediaItem.create({ data: { sessionId: ids.session, mediaType: "PHOTO", filename: `${RUN}-1.jpg`, mimeType: "image/jpeg", size: 1, originalWidth: 1, originalHeight: 1 } })
  ).id;
  ids.ca = (await prisma.contributionAct.create({ data: { contributionId: ids.contribution, actId: ids.act } })).id;
  await prisma.contributionActMedia.create({ data: { contributionActId: ids.ca, mediaItemId: ids.photo } });
  await prisma.contributionActActlet.createMany({ data: [ids.extreme, ids.macro, ids.anal, ids.wide].map((actletId) => ({ contributionActId: ids.ca!, actletId })) });
  // Extreme spread + Macro + Anal marked on the photo; Wide spread only ticked
  await prisma.contributionActMediaActlet.createMany({
    data: [ids.extreme, ids.macro, ids.anal].map((actletId) => ({ contributionActId: ids.ca!, mediaItemId: ids.photo!, actletId })),
  });
});

afterAll(async () => {
  await prisma.contributionAct.deleteMany({ where: { contributionId: ids.contribution } });
  await prisma.sessionContribution.deleteMany({ where: { id: ids.contribution } });
  await prisma.mediaItemTagPerson.deleteMany({ where: { mediaItemId: ids.photo } });
  await prisma.mediaItemTag.deleteMany({ where: { mediaItemId: ids.photo } });
  await prisma.mediaItem.deleteMany({ where: { id: ids.photo } });
  await prisma.session.deleteMany({ where: { id: ids.session } });
  await prisma.intensityScenario.deleteMany({ where: { id: ids.scenario } });
  await prisma.intensityLadder.deleteMany({ where: { id: ids.ladder } });
  await prisma.personAlias.deleteMany({ where: { personId: ids.person } });
  await prisma.person.deleteMany({ where: { id: ids.person } });
});

describe("the presentation migration (2026-12-04)", () => {
  it("carries Framing and Pose over, makes Anal the Region Anus, drops the groups and reports the values", async () => {
    const max = await getIntensityMax();
    const value = async (tx: typeof prisma) => Number((await tx.$queryRaw<{ contributionActId: string; value: number }[]>(tickValuesSql(max))).find((x) => x.contributionActId === ids.ca)!.value);
    expect(await value(prisma)).toBe(2 + 0.5 + 1 + 1.5); // 5 before
    await expect(
      prisma.$transaction(async (tx) => {
        const r = await migratePresentation(tx, { [`${RUN} display`]: { weight: 1, anchors: ["a", "b", "c", "d"], region: true, breasts: true } });
        expect(r.ladders).toEqual([`${RUN} display ×1`]);
        expect(r.acts).toEqual([`${RUN} solo · Showing`]);
        expect(r.regions).toEqual([`${RUN} solo · Showing — Breasts -1 / Pussy ±0 / Anus / Delta +1.5 (from Anal)`]);
        // Its own tag and spread-legs
        expect([r.details, r.exposure, r.tags, r.groupsDropped]).toEqual([1, 1, 2, 2]);
        expect(r.loose).toEqual([`${RUN} s · ${RUN} ada (${`${RUN}-p`.toUpperCase()}) · Showing · Wide spread`]);

        const ladder = await tx.intensityLadder.findUniqueOrThrow({ where: { id: ids.ladder } });
        expect([ladder.presentation, ladder.presentationMatrix, ladder.exposureAnchors]).toEqual([true, DISPLAY_MATRIX, ["a", "b", "c", "d"]]);
        expect((await tx.intensityAct.findUniqueOrThrow({ where: { id: ids.act } })).exposureAnchors).toEqual(ACT_ANCHORS.Showing);
        const ev = await tx.contributionActMedia.findUniqueOrThrow({ where: { contributionActId_mediaItemId: { contributionActId: ids.ca!, mediaItemId: ids.photo! } } });
        // Extreme spread +0.5 on Showing → Emphasised (M cell +0.5): value-neutral
        expect([ev.exposure, ev.details, ev.exposureChecked]).toEqual([2, 6, false]);
        const region = await tx.intensityActlet.findMany({ where: { actId: ids.act }, orderBy: { sortOrder: "asc" }, select: { name: true, points: true, group: { select: { name: true, isRegion: true } } } });
        expect(region).toEqual(
          [["Breasts", -1], ["Pussy", 0], ["Anus", 1.5], ["Delta", 1.5]].map(([name, points]) => ({ name, points, group: { name: "Region", isRegion: true } })),
        );
        // The Anal mark is the Anus mark now
        expect(await tx.contributionActMediaActlet.count({ where: { contributionActId: ids.ca, actletId: ids.anal } })).toBe(1);
        expect(await tx.mediaItemTagPerson.count({ where: { mediaItemId: ids.photo, tagDefinitionId: ids.tag, personId: ids.person } })).toBe(1);
        expect(await tx.mediaItemTagPerson.count({ where: { mediaItemId: ids.photo, tagDefinition: { slug: "spread-legs" }, personId: ids.person } })).toBe(1);
        // Showing 2 + Anus 1.5 + Emphasised · XXL 1.5 = 5 — as before (Extreme .5 + Macro 1)
        expect(await value(tx as typeof prisma)).toBe(5);
        expect(r.changes).toEqual([]);
        // A second run changes nothing more
        // A second run changes nothing more; a Both left from the first round (as on xpulse) becomes Pussy + Anus
        const pussy = (await tx.intensityActlet.findFirstOrThrow({ where: { actId: ids.act, name: "Pussy" } })).id;
        const groupId = (await tx.intensityActlet.findFirstOrThrow({ where: { actId: ids.act, name: "Pussy" } })).groupId!;
        const both = (await tx.intensityActlet.create({ data: { actId: ids.act!, name: "Both", points: 1.5, groupId } })).id;
        await tx.contributionActMediaActlet.deleteMany({ where: { contributionActId: ids.ca, actletId: ids.anal } });
        await tx.contributionActActlet.create({ data: { contributionActId: ids.ca!, actletId: both } });
        await tx.contributionActMediaActlet.create({ data: { contributionActId: ids.ca!, mediaItemId: ids.photo!, actletId: both } });
        const again = await migratePresentation(tx, { [`${RUN} display`]: { weight: 1, anchors: ["x", "x", "x", "x"], region: true, breasts: true } });
        expect([again.acts, again.groupsDropped, again.changes]).toEqual([[], 0, []]);
        expect(again.regions[0]).toContain("Both → Pussy + Anus on 1 photo(s)");
        const marked = await tx.contributionActMediaActlet.findMany({ where: { contributionActId: ids.ca }, select: { actletId: true } });
        expect(marked.map((m) => m.actletId).sort()).toEqual([ids.anal!, pussy].sort());
        expect(await tx.intensityActlet.count({ where: { actId: ids.act, name: "Both" } })).toBe(0);
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
    // Rolled back: all as before
    expect(await value(prisma)).toBe(5);
    expect(await prisma.intensityActletGroup.count({ where: { actId: ids.act } })).toBe(2);
  });
});

describe("the value-neutral Exposure grade", () => {
  it("is the grade whose M cell is nearest the old pose points", () => {
    // Showing / Exhibiting 0 / 0 / .5 · Visible .5 / 1 / 1.5 · Crotch Shot 0 / .5 / 1
    expect([0, 0, 0.5].map((p) => neutralGrade(DISPLAY_MATRIX, p))).toEqual([1, 1, 2]);
    expect([0.5, 1, 1.5].map((p) => neutralGrade(DISPLAY_MATRIX, p))).toEqual([2, 3, 3]);
    expect([0, 0.5, 1].map((p) => neutralGrade(DISPLAY_MATRIX, p))).toEqual([1, 2, 3]);
  });
});
